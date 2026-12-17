import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Download,
  FileText,
  Lock,
  CheckCircle2,
  AlertTriangle,
  Users,
  Trash2,
  ExternalLink,
} from 'lucide-react';
import {
  PrivacyRequest,
  PrivacyRequestType,
  UserConsentRecord,
  UserSession,
} from '../../types';
import { api } from '../../services/api';
import {
  useCreateForm,
  sanitizeFriendlyErrorMessage,
  emitAppToast,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface PatientPrivacyRightsCentreProps {
  currentUser: UserSession;
  consents: UserConsentRecord[];
  privacyRequests: PrivacyRequest[];
  onRefresh: () => Promise<void>;
  onFeedback: (fb: { type: 'success' | 'error'; message: string }) => void;
}

export const PatientPrivacyRightsCentre: React.FC<PatientPrivacyRightsCentreProps> = ({
  currentUser,
  consents,
  privacyRequests,
  onRefresh,
  onFeedback,
}) => {
  const [loadingPrefs, setLoadingPrefs] = useState(true);
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Marketing & Research state
  const [smsMarketing, setSmsMarketing] = useState(false);
  const [emailMarketing, setEmailMarketing] = useState(false);
  const [whatsappMarketing, setWhatsappMarketing] = useState(false);
  const [researchOptIn, setResearchOptIn] = useState(false);
  const [researchScope, setResearchScope] = useState<'none' | 'anonymous_aggregate' | 'pseudonymised'>('none');

  // Accepted policies & touchpoints & minors
  const [acceptedPolicies, setAcceptedPolicies] = useState<any[]>([]);
  const [touchpoints, setTouchpoints] = useState<any[]>([]);
  const [minorConsents, setMinorConsents] = useState<any[]>([]);

  // Minor/Guardian form
  const [showMinorForm, setShowMinorForm] = useState(false);
  const [minorName, setMinorName] = useState('');
  const [minorDob, setMinorDob] = useState('');
  const [guardianName, setGuardianName] = useState(currentUser.name || '');
  const [guardianRel, setGuardianRel] = useState('Parent');
  const [guardianPhone, setGuardianPhone] = useState(currentUser.phone || '');
  const [guardianIdLast4, setGuardianIdLast4] = useState('');
  const [escalateReview, setEscalateReview] = useState(false);
  const [submittingMinor, setSubmittingMinor] = useState(false);

  // DSR Form
  const [dsrType, setDsrType] = useState<PrivacyRequestType>('access_data');
  const [dsrController, setDsrController] = useState<'Klinik Telehealth Limited' | 'Healthcare Provider' | 'Both Controllers'>('Klinik Telehealth Limited');
  const [dsrDetails, setDsrDetails] = useState('');
  const [isSubmittingDsr, setIsSubmittingDsr] = useState(false);

  // Export & Account Closure
  const [exportingJson, setExportingJson] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [closureReason, setClosureReason] = useState('');
  const [closureConfirmText, setClosureConfirmText] = useState('');
  const [closingAccount, setClosingAccount] = useState(false);
  const [closureResult, setClosureResult] = useState<any>(null);

  const minorFormHook = useCreateForm<'minorName' | 'minorDob' | 'guardianName' | 'guardianPhone' | 'guardianIdLast4'>();
  const dsrFormHook = useCreateForm<'dsrDetails'>();
  const closureFormHook = useCreateForm<'closureReason' | 'closureConfirmText'>();

  const loadPreferences = async () => {
    setLoadingPrefs(true);
    try {
      const prefs = await api.getPatientPrivacyPreferences();
      setSmsMarketing(Boolean(prefs.marketing?.sms));
      setEmailMarketing(Boolean(prefs.marketing?.email));
      setWhatsappMarketing(Boolean(prefs.marketing?.whatsapp));
      setResearchOptIn(Boolean(prefs.research?.opted_in));
      setResearchScope(prefs.research?.research_scope || 'none');
      setAcceptedPolicies(prefs.accepted_document_versions || []);
      setTouchpoints(prefs.touchpoints || []);
      setMinorConsents(prefs.minor_consents || []);
    } catch {
      // ignore initial error
    } finally {
      setLoadingPrefs(false);
    }
  };

  useEffect(() => {
    loadPreferences();
  }, [currentUser.id]);

  const handleSaveChannelPreferences = async () => {
    setSavingPrefs(true);
    try {
      await Promise.all([
        api.updatePatientPrivacyPreferences({
          marketing_channels: {
            sms: smsMarketing,
            email: emailMarketing,
            whatsapp: whatsappMarketing,
          },
          research_consent: researchOptIn,
          research_scope: researchOptIn ? (researchScope === 'none' ? 'anonymous_aggregate' : researchScope) : 'none',
        }),
        api.updateMyCommunicationPreferences({
          marketing_email: emailMarketing,
          marketing_sms: smsMarketing,
          marketing_whatsapp: whatsappMarketing,
          research_consent: researchOptIn,
        }).catch(() => null),
      ]);
      const msg = 'Marketing and research preferences saved and applied immediately.';
      onFeedback({ type: 'success', message: msg });
      emitAppToast(msg, 'success');
      await Promise.all([loadPreferences(), onRefresh()]);
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message) || 'Failed to update privacy preferences.';
      onFeedback({ type: 'error', message: msg });
      emitAppToast(msg, 'error');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleWithdrawAllMarketing = async () => {
    setSavingPrefs(true);
    try {
      await Promise.all([
        api.updatePatientPrivacyPreferences({
          withdraw_all_marketing: true,
          withdrawal_reason: 'Customer opted out of all promotional channels in Privacy Rights Centre',
        }),
        api.updateMyCommunicationPreferences({
          marketing_email: false,
          marketing_sms: false,
          marketing_whatsapp: false,
        }).catch(() => null),
      ]);
      setSmsMarketing(false);
      setEmailMarketing(false);
      setWhatsappMarketing(false);
      const msg = 'All optional SMS, Email, and WhatsApp marketing communications disabled immediately.';
      onFeedback({ type: 'success', message: msg });
      emitAppToast(msg, 'success');
      await Promise.all([loadPreferences(), onRefresh()]);
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message) || 'Failed to withdraw marketing consent.';
      onFeedback({ type: 'error', message: msg });
      emitAppToast(msg, 'error');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleDownloadJsonExport = async () => {
    setExportingJson(true);
    try {
      const res = await api.getPatientPersonalDataExport();
      const bundle = res.export || res.bundle || res;
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `AfyaConnect-Personal-Data-${currentUser.associated_patient_id || currentUser.id}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onFeedback({ type: 'success', message: 'Personal data bundle (JSON) downloaded.' });
      emitAppToast('Personal data bundle (JSON) downloaded.', 'success');
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message) || 'Failed to export personal data JSON.';
      onFeedback({ type: 'error', message: msg });
      emitAppToast(msg, 'error');
    } finally {
      setExportingJson(false);
    }
  };

  const handleDownloadPdfExport = async () => {
    setExportingPdf(true);
    try {
      const res = await fetch(api.getPatientPersonalDataExportPdfUrl(), {
        headers: {
          'x-user-id': currentUser.id,
          'x-user-role': currentUser.role || 'patient',
          'x-customer-id': currentUser.associated_patient_id || currentUser.id,
        },
      });
      if (!res.ok) throw new Error('Failed to generate personal data export PDF.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `AfyaConnect-Personal-Data-${currentUser.associated_patient_id || currentUser.id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onFeedback({ type: 'success', message: 'Personal data export PDF downloaded.' });
      emitAppToast('Personal data export PDF downloaded.', 'success');
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message) || 'PDF download failed.';
      onFeedback({ type: 'error', message: msg });
      emitAppToast(msg, 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleSubmitMinorConsent = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = minorFormHook.validateFields([
      { field: 'minorName', value: minorName, required: true },
      { field: 'minorDob', value: minorDob, required: true },
      { field: 'guardianName', value: guardianName, required: true },
      { field: 'guardianPhone', value: guardianPhone, required: true, type: 'phone' },
      {
        field: 'guardianIdLast4',
        value: guardianIdLast4,
        custom: (val) => {
          const clean = String(val || '').trim();
          if (clean && clean.length !== 4) {
            return 'Enter the last 4 digits of the guardian ID.';
          }
          return null;
        },
      },
    ]);
    if (!ok) return;

    setSubmittingMinor(true);
    try {
      await minorFormHook.runSubmit(async () => {
        await api.submitMinorGuardianConsent({
          minor_name: minorName.trim(),
          minor_dob: minorDob,
          guardian_name: guardianName.trim(),
          guardian_relationship: guardianRel,
          guardian_phone: guardianPhone.trim(),
          guardian_id_number_last4: guardianIdLast4.trim() || undefined,
          service_context: 'profile_privacy_centre',
          escalate_clinical_legal_review: escalateReview,
        });
        const msg = 'Minor & guardian authorisation record saved (excluded from corporate reports).';
        onFeedback({ type: 'success', message: msg });
        emitAppToast(msg, 'success');
        setShowMinorForm(false);
        setMinorName('');
        setMinorDob('');
        minorFormHook.resetFormState();
        await loadPreferences();
      });
    } finally {
      setSubmittingMinor(false);
    }
  };

  const handleSubmitDsr = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = dsrFormHook.validateFields([
      {
        field: 'dsrDetails',
        value: dsrDetails,
        required: true,
        custom: (val) =>
          String(val || '').trim().length < 5
            ? 'Please enter at least 5 characters describing your privacy request.'
            : null,
      },
    ]);
    if (!ok) return;

    setIsSubmittingDsr(true);
    try {
      await dsrFormHook.runSubmit(async () => {
        await api.submitPrivacyRequest({
          request_type: dsrType,
          details: `[Controller Scope: ${dsrController}] ${dsrDetails.trim()}`,
        });
        setDsrDetails('');
        dsrFormHook.resetFormState();
        const msg =
          'Privacy & Data Subject Rights request submitted. Klinik DPO & SuperAdmin will verify and respond within statutory timelines.';
        onFeedback({ type: 'success', message: msg });
        emitAppToast(msg, 'success');
        await onRefresh();
      });
    } finally {
      setIsSubmittingDsr(false);
    }
  };

  const handleCloseAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = closureFormHook.validateFields([
      {
        field: 'closureConfirmText',
        value: closureConfirmText,
        required: true,
        custom: (val) =>
          String(val || '').trim().toUpperCase() !== 'CLOSE ACCOUNT'
            ? 'Type CLOSE ACCOUNT exactly to confirm account closure.'
            : null,
      },
    ]);
    if (!ok) return;

    setClosingAccount(true);
    try {
      await closureFormHook.runSubmit(async () => {
        const res = await api.closeMyPatientAccount(
          closureReason.trim() || 'Patient self-service account closure'
        );
        setClosureResult(res);
        closureFormHook.resetFormState();
        emitAppToast('Your account has been closed.', 'success');
      });
    } finally {
      setClosingAccount(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* 1. Data Portability & Export Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <Download className="w-4 h-4 text-emerald-600" />
              <span>Your Personal &amp; Health Data Export (Kenya DPA s.26 &amp; s.38)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Download a portable machine-readable JSON copy or formatted PDF summary of your profile, prescriptions, consultations, consent logs, and receipts.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              disabled={exportingJson}
              onClick={handleDownloadJsonExport}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exportingJson ? 'Compiling...' : 'Export JSON'}</span>
            </button>
            <button
              type="button"
              disabled={exportingPdf}
              onClick={handleDownloadPdfExport}
              className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-300 disabled:opacity-50 text-slate-800 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{exportingPdf ? 'Generating...' : 'Export PDF'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">Platform Controller</div>
            <div className="font-bold text-slate-900 mt-0.5">Klinik Telehealth Limited</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Account, Auth, Receipts, Fraud</div>
          </div>
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">Clinical Controllers</div>
            <div className="font-bold text-slate-900 mt-0.5">Your Selected Providers</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Prescriptions, Notes, Diagnoses</div>
          </div>
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">AI Training Policy</div>
            <div className="font-bold text-slate-900 mt-0.5">No External AI Training</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Identifiable clinical notes excluded</div>
          </div>
        </div>
      </div>

      {/* 2. Granular Marketing & Research Controls */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Granular Marketing &amp; Research Consent Controls</span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Withdraw or adjust optional promotional channels anytime. Essential appointment, prescription, and safety messages remain active.
            </p>
          </div>
          <button
            type="button"
            disabled={savingPrefs}
            onClick={handleWithdrawAllMarketing}
            className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
          >
            Withdraw All Marketing
          </button>
        </div>

        {loadingPrefs ? (
          <p className="text-slate-500">Loading consent preferences...</p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { label: 'SMS Promotions', state: smsMarketing, set: setSmsMarketing, desc: 'Promotional wellness offers via SMS' },
                { label: 'Email Newsletters', state: emailMarketing, set: setEmailMarketing, desc: 'Platform announcements & offers' },
                { label: 'WhatsApp Offers', state: whatsappMarketing, set: setWhatsappMarketing, desc: 'Promotional updates via WhatsApp' },
              ].map((ch) => (
                <label
                  key={ch.label}
                  className="flex items-start gap-2.5 p-3 border border-slate-200 rounded-lg bg-slate-50 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={ch.state}
                    onChange={(e) => ch.set(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 cursor-pointer"
                  />
                  <div>
                    <div className="font-bold text-slate-900">{ch.label}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{ch.desc}</div>
                  </div>
                </label>
              ))}
            </div>

            <div className="p-4 border border-slate-200 rounded-lg space-y-2.5">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={researchOptIn}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setResearchOptIn(checked);
                    if (checked && researchScope === 'none') setResearchScope('anonymous_aggregate');
                    if (!checked) setResearchScope('none');
                  }}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 cursor-pointer"
                />
                <div>
                  <div className="font-bold text-slate-900">
                    Optional Health Research &amp; Service Analytics (Kenya DPA s.32)
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Allow inclusion of de-identified platform metrics to improve service safety. Identifiable personal/clinical data is never used for unconsented AI model training.
                  </p>
                </div>
              </label>

              {researchOptIn && (
                <div className="pl-6 flex flex-wrap gap-4 pt-1">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="profile_research_scope"
                      checked={researchScope === 'anonymous_aggregate'}
                      onChange={() => setResearchScope('anonymous_aggregate')}
                    />
                    <span className="font-medium text-slate-800">Anonymous Aggregate Only</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="profile_research_scope"
                      checked={researchScope === 'pseudonymised'}
                      onChange={() => setResearchScope('pseudonymised')}
                    />
                    <span className="font-medium text-slate-800">Pseudonymised Public Health Research</span>
                  </label>
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={savingPrefs}
                onClick={handleSaveChannelPreferences}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold rounded-lg cursor-pointer whitespace-nowrap"
              >
                {savingPrefs ? 'Saving...' : 'Save Communication & Research Settings'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 3. Accepted Policies & Contextual Touchpoints */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 text-xs">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <h3 className="font-bold text-slate-900 text-sm">
            Accepted Policies &amp; Contextual Privacy Acknowledgements
          </h3>
          <div className="flex items-center gap-3">
            <a
              href="/patient-privacy-notice"
              onClick={(e) => {
                e.preventDefault();
                window.history.pushState({}, '', '/patient-privacy-notice');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }}
              className="text-sky-700 hover:underline font-medium inline-flex items-center gap-1"
            >
              <span>Privacy Notice</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="/patient-consent-policy"
              onClick={(e) => {
                e.preventDefault();
                window.history.pushState({}, '', '/patient-consent-policy');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }}
              className="text-sky-700 hover:underline font-medium inline-flex items-center gap-1"
            >
              <span>Consent Policy</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="font-semibold text-slate-700 uppercase text-[11px]">Policy Versions Accepted</div>
            {acceptedPolicies.length === 0 ? (
              <p className="text-slate-500">Tracked in consent audit ledger below.</p>
            ) : (
              acceptedPolicies.map((p, idx) => (
                <div key={idx} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-800 capitalize">{String(p.policy_type).replace(/_/g, ' ')}</span>
                  <span className="font-mono text-[11px] text-slate-600 tabular-nums">v{p.policy_version}</span>
                </div>
              ))
            )}
          </div>

          <div className="space-y-2">
            <div className="font-semibold text-slate-700 uppercase text-[11px]">First-Time Touchpoint Notices</div>
            {touchpoints.length === 0 ? (
              <p className="text-slate-500">No contextual touchpoint notices recorded yet.</p>
            ) : (
              touchpoints.map((tp: any) => (
                <div key={tp.id} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="font-medium text-slate-800 capitalize">{String(tp.touchpoint).replace(/_/g, ' ')}</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {new Date(tp.acknowledged_at).toLocaleDateString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 4. Minor & Guardian Consents (Kenya DPA s.33) */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <Users className="w-4 h-4 text-sky-600" />
              <span>Minor (&lt; 18) &amp; Guardian Consent Records</span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Minor health profiles require parent/guardian verification and are automatically excluded from corporate reports.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowMinorForm((v) => !v)}
            className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            {showMinorForm ? 'Cancel' : '+ Record Guardian Consent'}
          </button>
        </div>

        {showMinorForm && (
          <form ref={minorFormHook.formRef} onSubmit={handleSubmitMinorConsent} noValidate className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
            <FormBannerError message={minorFormHook.fieldErrors.form} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Minor Full Name *</label>
                <input
                  name="minorName"
                  type="text"
                  value={minorName}
                  onChange={(e) => {
                    setMinorName(e.target.value);
                    minorFormHook.clearFieldError('minorName');
                  }}
                  className={getInputErrorClass(Boolean(minorFormHook.fieldErrors.minorName), 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                />
                <FormFieldError message={minorFormHook.fieldErrors.minorName} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Minor Date of Birth (&lt; 18) *</label>
                <input
                  name="minorDob"
                  type="date"
                  value={minorDob}
                  onChange={(e) => {
                    setMinorDob(e.target.value);
                    minorFormHook.clearFieldError('minorDob');
                  }}
                  className={getInputErrorClass(Boolean(minorFormHook.fieldErrors.minorDob), 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                />
                <FormFieldError message={minorFormHook.fieldErrors.minorDob} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Guardian Full Name *</label>
                <input
                  name="guardianName"
                  type="text"
                  value={guardianName}
                  onChange={(e) => {
                    setGuardianName(e.target.value);
                    minorFormHook.clearFieldError('guardianName');
                  }}
                  className={getInputErrorClass(Boolean(minorFormHook.fieldErrors.guardianName), 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                />
                <FormFieldError message={minorFormHook.fieldErrors.guardianName} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Relationship *</label>
                <select
                  value={guardianRel}
                  onChange={(e) => setGuardianRel(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                >
                  <option value="Parent">Parent</option>
                  <option value="Legal Guardian">Legal Guardian</option>
                  <option value="Court-Appointed Guardian">Court-Appointed Guardian</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Guardian Phone *</label>
                <input
                  name="guardianPhone"
                  type="tel"
                  value={guardianPhone}
                  onChange={(e) => {
                    setGuardianPhone(e.target.value);
                    minorFormHook.clearFieldError('guardianPhone');
                  }}
                  className={getInputErrorClass(Boolean(minorFormHook.fieldErrors.guardianPhone), 'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none')}
                />
                <FormFieldError message={minorFormHook.fieldErrors.guardianPhone} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Guardian ID Last 4 Digits</label>
                <input
                  name="guardianIdLast4"
                  type="text"
                  maxLength={4}
                  value={guardianIdLast4}
                  onChange={(e) => {
                    setGuardianIdLast4(e.target.value.replace(/\D/g, ''));
                    minorFormHook.clearFieldError('guardianIdLast4');
                  }}
                  className={getInputErrorClass(Boolean(minorFormHook.fieldErrors.guardianIdLast4), 'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none')}
                />
                <FormFieldError message={minorFormHook.fieldErrors.guardianIdLast4} />
              </div>
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={escalateReview}
                onChange={(e) => setEscalateReview(e.target.checked)}
              />
              <span className="text-slate-700">Escalate to Clinical &amp; Legal Safeguarding Review</span>
            </label>
            <div className="flex justify-end">
              <FormSubmitButton
                isSubmitting={minorFormHook.isSubmitting || submittingMinor}
                isSlow={minorFormHook.isSlow}
                label="Save Guardian Consent"
                loadingLabel="Saving..."
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold cursor-pointer"
              />
            </div>
          </form>
        )}

        {minorConsents.length === 0 ? (
          <p className="text-slate-500">No minor/guardian consent records associated with this account.</p>
        ) : (
          <div className="space-y-2">
            {minorConsents.map((mc: any) => (
              <div key={mc.id} className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900">
                    {mc.minor_name} <span className="font-mono text-[11px] text-slate-500">({mc.minor_reference_code})</span>
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Guardian: {mc.guardian_name} ({mc.guardian_relationship}) · Context: {mc.service_context}
                  </div>
                </div>
                <span className="font-mono text-[11px] font-semibold uppercase text-slate-800">
                  {String(mc.consent_status).replace(/_/g, ' ')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 5. Immutable Consent History Ledger */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
        <h3 className="font-bold text-slate-900 text-sm pb-3 border-b border-slate-100">
          Immutable Consent &amp; Withdrawal Audit History ({consents.length})
        </h3>
        {consents.length === 0 ? (
          <p className="text-xs text-slate-500">No consent events recorded for this account yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2">Policy / Purpose</th>
                  <th className="px-3 py-2">Version</th>
                  <th className="px-3 py-2">Source</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {consents.map((c) => (
                  <tr key={c.id}>
                    <td className="px-3 py-2">
                      <div className="font-semibold text-slate-900 capitalize">
                        {c.policy_type.replace(/_/g, ' ')}
                      </div>
                      <div className="text-[11px] text-slate-500">{c.consent_purpose}</div>
                    </td>
                    <td className="px-3 py-2 font-mono tabular-nums">v{c.policy_version}</td>
                    <td className="px-3 py-2 capitalize">{c.source}</td>
                    <td className="px-3 py-2 font-mono font-bold uppercase text-[11px]">
                      <span
                        className={
                          c.consent_status === 'granted'
                            ? 'text-emerald-700'
                            : c.consent_status === 'declined'
                            ? 'text-slate-600'
                            : 'text-amber-700'
                        }
                      >
                        {c.consent_status}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] text-slate-500 tabular-nums">
                      {new Date(c.withdrawn_at || c.accepted_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 6. Submit Data Subject Rights Request & Privacy Complaints */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
        <div>
          <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
            <Lock className="w-4 h-4 text-sky-600" />
            <span>Exercise Your Data Subject Rights (ODPC)</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Submit requests for access, correction, erasure, consent withdrawal, restriction, portability, or privacy complaints. Clinical &amp; KRA tax records remain subject to Kenyan statutory retention periods.
          </p>
        </div>

        <form
          ref={dsrFormHook.formRef}
          onSubmit={handleSubmitDsr}
          noValidate
          className="space-y-3 text-xs"
        >
          <FormBannerError message={dsrFormHook.fieldErrors.form} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Right / Request Type *</label>
              <select
                value={dsrType}
                onChange={(e) => setDsrType(e.target.value as PrivacyRequestType)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
              >
                <option value="access_data">Request Access to My Personal &amp; Health Data</option>
                <option value="correct_data">Request Correction of Inaccurate Data</option>
                <option value="delete_data">Request Data Erasure</option>
                <option value="withdraw_consent">Withdraw Non-Essential Processing Consent</option>
                <option value="restrict_processing">Request Restriction of Processing</option>
                <option value="data_portability">Request Portable Export of My Records</option>
                <option value="privacy_complaint">Lodge a Privacy / Data Protection Complaint</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Responsible Data Controller *</label>
              <select
                value={dsrController}
                onChange={(e) => setDsrController(e.target.value as any)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
              >
                <option value="Klinik Telehealth Limited">Klinik Telehealth Limited (Platform Account / Billing)</option>
                <option value="Healthcare Provider">Healthcare Provider (Clinical / Dispensing Notes)</option>
                <option value="Both Controllers">Both Controllers</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Request Details *</label>
            <textarea
              name="dsrDetails"
              rows={3}
              value={dsrDetails}
              onChange={(e) => {
                setDsrDetails(e.target.value);
                dsrFormHook.clearFieldError('dsrDetails');
              }}
              placeholder="Specify the records, corrections, or complaint details..."
              className={getInputErrorClass(Boolean(dsrFormHook.fieldErrors.dsrDetails), 'w-full px-3 py-2 border rounded-lg text-xs focus:outline-none')}
            />
            <FormFieldError message={dsrFormHook.fieldErrors.dsrDetails} />
          </div>
          <div className="flex justify-start [&>div]:items-start">
            <FormSubmitButton
              isSubmitting={dsrFormHook.isSubmitting || isSubmittingDsr}
              isSlow={dsrFormHook.isSlow}
              label="Submit Privacy Request"
              loadingLabel="Submitting..."
              className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-lg cursor-pointer"
            />
          </div>
        </form>

        {privacyRequests.length > 0 && (
          <div className="pt-4 border-t border-slate-100 space-y-2.5">
            <h4 className="text-xs font-bold text-slate-700 uppercase">My Submitted Privacy Requests</h4>
            {privacyRequests.map((req) => (
              <div key={req.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold text-slate-900">
                    {req.request_code} · {req.request_type.replace(/_/g, ' ')}
                  </span>
                  <span className="font-mono text-[11px] font-bold uppercase text-sky-800">
                    {req.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <p className="text-slate-700">{req.details}</p>
                {req.lawful_retention_basis && (
                  <div className="p-2 rounded bg-amber-50 border border-amber-200 text-[11px] text-amber-950">
                    <strong>Statutory Retention Basis:</strong> {req.lawful_retention_basis}
                  </div>
                )}
                {req.response_summary && (
                  <div className="p-2 rounded bg-white border border-slate-200 text-[11px] text-slate-700">
                    <strong>Compliance Response:</strong> {req.response_summary}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 7. Self-Service Account Closure */}
      <div className="bg-white rounded-xl border border-rose-200 p-6 space-y-3 text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-rose-900 text-sm flex items-center gap-2">
              <Trash2 className="w-4 h-4 text-rose-600" />
              <span>Close My AfyaConnect Account</span>
            </h3>
            <p className="text-slate-600 mt-1 leading-relaxed">
              Closing your account immediately terminates authentication, revokes optional consents, and anonymises account marketing identifiers. Prescriptions, consultation notes, and eTIMS tax invoices remain locked under Kenyan statutory retention laws (Pharmacy &amp; Poisons Act Cap. 244 / Health Act 2017 / KRA Tax Procedures).
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowDeleteModal(true)}
            className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            Close My Account
          </button>
        </div>
      </div>

      {/* Account Closure Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-950/80 items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            {closureResult ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <span>Account Closed &amp; Deletion Certificate Issued</span>
                </div>
                <p className="text-slate-600 leading-relaxed">
                  {closureResult.message || 'Your account has been closed. Login access is now disabled.'}
                </p>
                {closureResult.deletion_certificate?.certificate_number && (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg font-mono">
                    Certificate Ref: <strong>{closureResult.deletion_certificate.certificate_number}</strong>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    api.clearSession();
                    window.location.href = '/';
                  }}
                  className="w-full py-2.5 bg-slate-900 text-white font-semibold rounded-lg cursor-pointer"
                >
                  Complete Sign Out
                </button>
              </div>
            ) : (
              <form ref={closureFormHook.formRef} onSubmit={handleCloseAccount} noValidate className="space-y-3.5">
                <FormBannerError message={closureFormHook.fieldErrors.form} />
                <div className="flex items-center gap-2 font-bold text-rose-900 text-sm">
                  <AlertTriangle className="w-5 h-5 text-rose-600" />
                  <span>Confirm Account Closure</span>
                </div>
                <p className="text-slate-600 leading-relaxed">
                  This action disables future logins and withdraws all non-essential processing. Statutory clinical and KRA tax records are locked for mandatory retention rather than illegally destroyed.
                </p>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Reason (Optional)</label>
                  <input
                    name="closureReason"
                    type="text"
                    value={closureReason}
                    onChange={(e) => setClosureReason(e.target.value)}
                    placeholder="e.g. No longer using service"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Type <span className="font-mono text-rose-700">CLOSE ACCOUNT</span> to confirm *
                  </label>
                  <input
                    name="closureConfirmText"
                    type="text"
                    value={closureConfirmText}
                    onChange={(e) => {
                      setClosureConfirmText(e.target.value);
                      closureFormHook.clearFieldError('closureConfirmText');
                    }}
                    placeholder="CLOSE ACCOUNT"
                    className={getInputErrorClass(Boolean(closureFormHook.fieldErrors.closureConfirmText), 'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none')}
                  />
                  <FormFieldError message={closureFormHook.fieldErrors.closureConfirmText} />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowDeleteModal(false);
                      closureFormHook.resetFormState();
                    }}
                    className="px-3.5 py-2 border border-slate-300 rounded-lg text-slate-700 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <FormSubmitButton
                    isSubmitting={closureFormHook.isSubmitting || closingAccount}
                    isSlow={closureFormHook.isSlow}
                    label="Permanently Close Account"
                    loadingLabel="Closing..."
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded-lg cursor-pointer"
                  />
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
