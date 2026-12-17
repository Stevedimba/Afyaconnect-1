import React, { useState } from 'react';
import {
  ClipboardList,
  PhoneCall,
  UserCheck,
  ShieldAlert,
  CheckCircle2,
  FileText,
  X,
} from 'lucide-react';
import {
  CounsellingSafeguardingAlert,
  ProfessionalProfile,
} from '../../types';
import { api } from '../../services/api';
import { ClientIntakeFormModal } from './ClientIntakeFormModal';
import { ConsultationCrisisToolkit } from './ConsultationCrisisToolkit';
import {
  emitAppToast,
  useCreateForm,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface CounsellingIntakeManagementViewProps {
  facilityId: string;
  bookings: any[];
  professionals: ProfessionalProfile[];
  escalations: CounsellingSafeguardingAlert[];
  isIntakeRole: boolean;
  isClinicalManager: boolean;
  canAssignCounsellor: boolean;
  canViewIntakeClinical: boolean;
  initialMode?: 'bookings' | 'intake' | 'allocation';
  onRefresh: () => void;
}

const INTAKE_BUCKETS = [
  'All',
  'New Intake Requests',
  'Awaiting Client Contact',
  'Intake In Progress',
  'Awaiting Client Consent',
  'Awaiting Guardian Consent',
  'Intake Completed',
  'Awaiting Counsellor Review',
  'Referred for Clinical/Safeguarding Review',
];

export const CounsellingIntakeManagementView: React.FC<CounsellingIntakeManagementViewProps> = ({
  facilityId,
  bookings,
  professionals,
  escalations,
  isIntakeRole,
  isClinicalManager,
  canAssignCounsellor,
  canViewIntakeClinical,
  initialMode = 'intake',
  onRefresh,
}) => {
  const [bucket, setBucket] = useState<string>(
    initialMode === 'allocation' ? 'Intake Completed' : 'All'
  );
  const [recipientFilter, setRecipientFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Active modals
  const [intakeModalBooking, setIntakeModalBooking] = useState<any | null>(null);
  const [contactBooking, setContactBooking] = useState<any | null>(null);
  const [contactForm, setContactForm] = useState({ intake_scheduled_at: '', contact_notes: '' });
  const [reviewBooking, setReviewBooking] = useState<any | null>(null);
  const [reviewForm, setReviewForm] = useState({
    decision: 'cleared' as 'cleared' | 'escalated',
    clinical_review_notes: '',
    safeguarding_restricted_access: false,
  });
  const [allocBooking, setAllocBooking] = useState<any | null>(null);
  const [allocForm, setAllocForm] = useState({
    professional_id: professionals[0]?.id || '',
    confirm_booking: true,
    clinical_exception_override_reason: '',
  });
  const [payVerifyBooking, setPayVerifyBooking] = useState<any | null>(null);
  const [payVerifyForm, setPayVerifyForm] = useState({ decision: 'paid' as 'paid' | 'rejected', notes: '' });
  const [crisisBooking, setCrisisBooking] = useState<any | null>(null);

  const contactFormHook = useCreateForm<'intake_scheduled_at' | 'contact_notes'>();
  const reviewFormHook = useCreateForm<'clinical_review_notes'>();
  const allocFormHook = useCreateForm<'professional_id' | 'clinical_exception_override_reason'>();
  const payVerifyFormHook = useCreateForm<'decision' | 'notes'>();

  const notify = (msg: string) => {
    setSuccessMsg(msg);
    emitAppToast(msg, 'success');
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const filtered = bookings.filter((b) => {
    if (bucket !== 'All' && b.intake_bucket !== bucket) return false;
    if (recipientFilter !== 'all' && b.recipient_type !== recipientFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        String(b.booking_reference || '').toLowerCase().includes(q) ||
        String(b.client_code || '').toLowerCase().includes(q) ||
        String(b.client_display_name || '').toLowerCase().includes(q) ||
        String(b.service_name || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleLogContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactBooking) return;
    setErrorMsg(null);
    const valid = contactFormHook.validateFields([
      { field: 'intake_scheduled_at', value: contactForm.intake_scheduled_at, required: true },
      { field: 'contact_notes', value: contactForm.contact_notes, required: true },
    ]);
    if (!valid) return;

    await contactFormHook.runSubmit(async () => {
      await api.logCounsellingIntakeContact(facilityId, contactBooking.id, contactForm);
      notify(`Intake interview / contact logged for ${contactBooking.booking_reference}.`);
      setContactBooking(null);
      contactFormHook.resetFormState();
      onRefresh();
    });
  };

  const handleClinicalReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewBooking) return;
    setErrorMsg(null);
    const valid = reviewFormHook.validateFields([
      { field: 'clinical_review_notes', value: reviewForm.clinical_review_notes, required: true },
    ]);
    if (!valid) return;

    await reviewFormHook.runSubmit(async () => {
      await api.submitCounsellingClinicalReview(facilityId, reviewBooking.id, reviewForm);
      notify(`Clinical review recorded for ${reviewBooking.booking_reference}.`);
      setReviewBooking(null);
      reviewFormHook.resetFormState();
      onRefresh();
    });
  };

  const handleAssignCounsellor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allocBooking) return;
    setErrorMsg(null);
    const valid = allocFormHook.validateFields([
      { field: 'professional_id', value: allocForm.professional_id, required: true },
    ]);
    if (!valid) return;

    await allocFormHook.runSubmit(async () => {
      await api.assignCounsellorToBooking(facilityId, allocBooking.id, {
        professional_id: allocForm.professional_id,
        confirm_booking: allocForm.confirm_booking,
        clinical_exception_override_reason: allocForm.clinical_exception_override_reason.trim() || undefined,
      });
      notify(`Counsellor allocated to ${allocBooking.booking_reference}.`);
      setAllocBooking(null);
      allocFormHook.resetFormState();
      onRefresh();
    });
  };

  const handleVerifyPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payVerifyBooking) return;
    const effectiveMpesaCode = (
      (payVerifyForm as any).mpesa_code ||
      payVerifyBooking.payment_reference ||
      ''
    )
      .trim()
      .toUpperCase();
    if (
      payVerifyForm.decision === 'paid' &&
      (!effectiveMpesaCode || /^(TXN-SASA-|STK-|N\/A$|PENDING)/i.test(effectiveMpesaCode) || effectiveMpesaCode.length < 6)
    ) {
      setErrorMsg('A valid M-Pesa / payment reference code is required before confirming payment.');
      return;
    }
    setErrorMsg(null);
    await payVerifyFormHook.runSubmit(async () => {
      await api.verifyCounsellingBookingPayment(facilityId, payVerifyBooking.id, {
        ...payVerifyForm,
        ...(effectiveMpesaCode ? { mpesa_code: effectiveMpesaCode } : {}),
      });
      notify(`Payment ${payVerifyForm.decision === 'paid' ? 'confirmed' : 'rejected'} for ${payVerifyBooking.booking_reference}.`);
      setPayVerifyBooking(null);
      payVerifyFormHook.resetFormState();
      onRefresh();
    });
  };

  return (
    <div className="space-y-5 text-xs">
      {/* Restricted Clinical Escalations Queue — ONLY visible to Clinical Counselling Manager / Director */}
      {isClinicalManager && escalations.length > 0 && (
        <div className="bg-white border border-rose-200 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-rose-900 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600" />
              <span>Clinical Safety &amp; Safeguarding Escalations ({escalations.filter((e) => e.status === 'open').length} Open)</span>
            </h3>
            <span className="text-[11px] font-semibold text-rose-700">Restricted to Clinical Leadership</span>
          </div>
          <div className="divide-y divide-rose-100">
            {escalations.slice(0, 5).map((esc) => (
              <div key={esc.id} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900">
                    {esc.client_code} · Severity: <span className="uppercase text-rose-700">{esc.severity}</span> · Status: {esc.status}
                  </div>
                  <div className="text-slate-700">{esc.reason_summary}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const b = bookings.find((x) => x.id === esc.booking_case_id);
                    if (b) setReviewBooking(b);
                  }}
                  className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open Clinical Review
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pipeline Status Filter Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {INTAKE_BUCKETS.map((bLabel) => {
            const count =
              bLabel === 'All'
                ? bookings.length
                : bookings.filter((b) => b.intake_bucket === bLabel).length;
            return (
              <button
                key={bLabel}
                type="button"
                onClick={() => setBucket(bLabel)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  bucket === bLabel ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {bLabel} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search booking ref, client code, client name, service..."
            className="flex-1 px-3 py-2 border border-slate-300 rounded-lg"
          />
          <select
            value={recipientFilter}
            onChange={(e) => setRecipientFilter(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
          >
            <option value="all">All Client Classifications</option>
            <option value="self">Myself (Self)</option>
            <option value="another_adult">Another Adult</option>
            <option value="minor">A Minor</option>
          </select>
        </div>
      </div>

      <FormBannerError message={errorMsg} onDismiss={() => setErrorMsg(null)} />
      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Bookings / Intake Cases Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-slate-500">
            <ClipboardList className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            No counselling requests match the selected queue filter.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((b) => (
              <div key={b.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-slate-900">{b.booking_reference}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-bold text-slate-900">{b.client_display_name}</span>
                    <span className="font-mono text-[11px] text-slate-500">({b.client_code})</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize font-semibold text-slate-700">{b.recipient_type.replace('_', ' ')}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-bold uppercase text-[11px] text-emerald-700">{b.workflow_status}</span>
                  </div>
                  <div className="text-slate-600">
                    {b.service_name} · {b.requested_date} at {b.requested_time} ({String(b.consultation_mode).toUpperCase()}) · Locked Rate:{' '}
                    <strong className="font-mono tabular-nums text-slate-900">
                      KES {Number(b.locked_total_kes || 0).toLocaleString()}
                    </strong>
                    {b.assigned_counsellor_name ? ` · Counsellor: ${b.assigned_counsellor_name}` : ''}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Intake Form: <span className="font-semibold uppercase">{String(b.intake_status || 'not_started').replace(/_/g, ' ')}</span>
                    {b.recipient_type === 'another_adult' && (
                      <> · Adult Verification: <span className="font-semibold uppercase">{String(b.adult_verification_status).replace(/_/g, ' ')}</span></>
                    )}
                    {b.recipient_type === 'minor' && (
                      <> · Guardian Verification: <span className="font-semibold uppercase">{String(b.guardian_verification_status)}</span></>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Payment: <span className="font-semibold uppercase">{String(b.payment_status || 'pending').replace(/_/g, ' ')}</span>
                    {(b.payment_channel === 'mpesa_paybill' || b.paybill_number) && (
                      <>
                        {' '}· M-Pesa Paybill <strong className="font-mono">{b.paybill_number || '756756'}</strong> · Acc{' '}
                        <strong className="font-mono">{b.paybill_account || '500467'}</strong> · Powered by {b.payment_provider || 'SasaPay'}
                      </>
                    )}
                    {b.payment_reference && (
                      <> · Ref <strong className="font-mono text-slate-900">{b.payment_reference}</strong></>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {b.payment_status === 'pending_verification' && (isClinicalManager || canAssignCounsellor) && (
                    <button
                      type="button"
                      onClick={() => {
                        setPayVerifyBooking(b);
                        setPayVerifyForm({ decision: 'paid', notes: '' });
                      }}
                      className="px-3 py-1.5 border border-slate-300 text-slate-800 hover:bg-slate-50 rounded-lg font-semibold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Verify Payment
                    </button>
                  )}
                  {(isIntakeRole || isClinicalManager) && (
                    <button
                      type="button"
                      onClick={() => {
                        setContactBooking(b);
                        setContactForm({ intake_scheduled_at: b.intake_scheduled_at || '', contact_notes: '' });
                      }}
                      className="px-3 py-1.5 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      <span>Schedule / Contact</span>
                    </button>
                  )}

                  {canViewIntakeClinical && (
                    <button
                      type="button"
                      onClick={() => setIntakeModalBooking(b)}
                      className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>12-Section Intake Form</span>
                    </button>
                  )}

                  {isClinicalManager && (
                    <button
                      type="button"
                      onClick={() => {
                        setReviewBooking(b);
                        setReviewForm({
                          decision: 'cleared',
                          clinical_review_notes: '',
                          safeguarding_restricted_access: false,
                        });
                      }}
                      className="px-3 py-1.5 border border-emerald-300 text-emerald-800 hover:bg-emerald-50 rounded-lg font-semibold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Clinical Review
                    </button>
                  )}

                  {canAssignCounsellor && (
                    <button
                      type="button"
                      onClick={() => {
                        setAllocBooking(b);
                        setAllocForm({
                          professional_id: b.assigned_counsellor_id || professionals[0]?.id || '',
                          confirm_booking: true,
                          clinical_exception_override_reason: '',
                        });
                      }}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Allocate Counsellor</span>
                    </button>
                  )}

                  {canViewIntakeClinical && (
                    <button
                      type="button"
                      onClick={() => setCrisisBooking(b)}
                      className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>Crisis / SOS</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* CRISIS / SOS & SUICIDE RISK PROTOCOL MODAL FOR CASE */}
      {crisisBooking && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-5 space-y-3 max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-3xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <div>
                <p className="font-mono text-[11px] font-bold text-rose-700">{crisisBooking.booking_reference}</p>
                <h3 className="text-sm font-bold text-slate-900">
                  Clinical Safety &amp; Crisis Response · {crisisBooking.client_display_name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCrisisBooking(null)}
                className="p-1.5 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ConsultationCrisisToolkit
              facilityId={facilityId}
              facilityName="Counselling Centre"
              consultationId={crisisBooking.appointment_id}
              bookingCaseId={crisisBooking.id}
              clientProfileId={crisisBooking.client_profile_id}
              clientName={crisisBooking.client_display_name || crisisBooking.client_name || 'Client'}
              clientPhone={crisisBooking.client_phone}
              consultationMode={(crisisBooking.consultation_mode || 'video') as any}
              onIncidentUpdated={onRefresh}
            />
          </div>
        </div>
      )}

      {/* 12-SECTION INTAKE FORM MODAL */}
      {intakeModalBooking && (
        <ClientIntakeFormModal
          facilityId={facilityId}
          bookingId={intakeModalBooking.id}
          bookingReference={intakeModalBooking.booking_reference}
          canEditOfficialSection12={isClinicalManager}
          isIntakeCounsellor={isIntakeRole}
          isMinor={intakeModalBooking.recipient_type === 'minor'}
          onClose={() => setIntakeModalBooking(null)}
          onSaved={onRefresh}
        />
      )}

      {/* LOG CONTACT / INTERVIEW MODAL */}
      {contactBooking && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <form
            ref={contactFormHook.formRef}
            noValidate
            onSubmit={handleLogContact}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h4 className="text-sm font-bold text-slate-900">Schedule Intake Contact · {contactBooking.booking_reference}</h4>
              <button type="button" onClick={() => setContactBooking(null)} className="text-slate-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <FormBannerError
              message={contactFormHook.fieldErrors.form}
              onDismiss={() => contactFormHook.clearFieldError('form')}
            />
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Intake Interview Date &amp; Time</label>
              <input
                type="datetime-local"
                name="intake_scheduled_at"
                value={contactForm.intake_scheduled_at}
                onChange={(e) => {
                  setContactForm((p) => ({ ...p, intake_scheduled_at: e.target.value }));
                  contactFormHook.clearFieldError('intake_scheduled_at');
                }}
                className={getInputErrorClass(
                  Boolean(contactFormHook.fieldErrors.intake_scheduled_at),
                  'w-full px-3 py-2 border rounded-lg'
                )}
              />
              <FormFieldError message={contactFormHook.fieldErrors.intake_scheduled_at} />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Contact &amp; Scheduling Notes</label>
              <textarea
                name="contact_notes"
                rows={3}
                value={contactForm.contact_notes}
                onChange={(e) => {
                  setContactForm((p) => ({ ...p, contact_notes: e.target.value }));
                  contactFormHook.clearFieldError('contact_notes');
                }}
                className={getInputErrorClass(
                  Boolean(contactFormHook.fieldErrors.contact_notes),
                  'w-full px-3 py-2 border rounded-lg'
                )}
                placeholder="Client contacted via phone; intake interview confirmed..."
              />
              <FormFieldError message={contactFormHook.fieldErrors.contact_notes} />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button type="button" onClick={() => setContactBooking(null)} className="px-3.5 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">
                Cancel
              </button>
              <FormSubmitButton
                isSubmitting={contactFormHook.isSubmitting}
                isSlow={contactFormHook.isSlow}
                label="Save Contact Log"
                loadingLabel="Saving..."
                className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer inline-flex items-center gap-2 disabled:opacity-60"
              />
            </div>
          </form>
        </div>
      )}

      {/* CLINICAL MANAGER REVIEW MODAL */}
      {reviewBooking && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <form
            ref={reviewFormHook.formRef}
            noValidate
            onSubmit={handleClinicalReview}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h4 className="text-sm font-bold text-slate-900">Clinical &amp; Safeguarding Review · {reviewBooking.booking_reference}</h4>
              <button type="button" onClick={() => setReviewBooking(null)} className="text-slate-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <FormBannerError
              message={reviewFormHook.fieldErrors.form}
              onDismiss={() => reviewFormHook.clearFieldError('form')}
            />
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Clinical Review Decision</label>
              <select
                value={reviewForm.decision}
                onChange={(e) => setReviewForm((p) => ({ ...p, decision: e.target.value as any }))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="cleared">Cleared for Counsellor Assignment</option>
                <option value="escalated">Hold — Active Safeguarding Escalation</option>
              </select>
            </div>
            {reviewBooking.recipient_type === 'minor' && (
              <label className="flex items-start gap-2 p-3 border border-slate-200 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={reviewForm.safeguarding_restricted_access}
                  onChange={(e) =>
                    setReviewForm((p) => ({ ...p, safeguarding_restricted_access: e.target.checked }))
                  }
                  className="mt-0.5"
                />
                <span>Restrict Guardian Access to Minor Confidential Notes (Safeguarding / Conflict of Interest)</span>
              </label>
            )}
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Clinical Review Notes</label>
              <textarea
                name="clinical_review_notes"
                rows={3}
                value={reviewForm.clinical_review_notes}
                onChange={(e) => {
                  setReviewForm((p) => ({ ...p, clinical_review_notes: e.target.value }));
                  reviewFormHook.clearFieldError('clinical_review_notes');
                }}
                className={getInputErrorClass(
                  Boolean(reviewFormHook.fieldErrors.clinical_review_notes),
                  'w-full px-3 py-2 border rounded-lg'
                )}
              />
              <FormFieldError message={reviewFormHook.fieldErrors.clinical_review_notes} />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button type="button" onClick={() => setReviewBooking(null)} className="px-3.5 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">
                Cancel
              </button>
              <FormSubmitButton
                isSubmitting={reviewFormHook.isSubmitting}
                isSlow={reviewFormHook.isSlow}
                label="Record Clinical Decision"
                loadingLabel="Saving..."
                className="px-4 py-2 bg-emerald-600 text-white rounded-lg font-semibold cursor-pointer inline-flex items-center gap-2 disabled:opacity-60"
              />
            </div>
          </form>
        </div>
      )}

      {/* COUNSELLOR ALLOCATION MODAL */}
      {allocBooking && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <form
            ref={allocFormHook.formRef}
            noValidate
            onSubmit={handleAssignCounsellor}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h4 className="text-sm font-bold text-slate-900">Allocate Counsellor · {allocBooking.booking_reference}</h4>
              <button type="button" onClick={() => setAllocBooking(null)} className="text-slate-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <FormBannerError
              message={allocFormHook.fieldErrors.form}
              onDismiss={() => allocFormHook.clearFieldError('form')}
            />
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Licensed Counsellor / Psychologist</label>
              <select
                name="professional_id"
                value={allocForm.professional_id}
                onChange={(e) => {
                  setAllocForm((p) => ({ ...p, professional_id: e.target.value }));
                  allocFormHook.clearFieldError('professional_id');
                }}
                className={getInputErrorClass(
                  Boolean(allocFormHook.fieldErrors.professional_id),
                  'w-full px-3 py-2 border rounded-lg bg-white'
                )}
              >
                <option value="">Select practitioner...</option>
                {professionals.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.category_name})
                  </option>
                ))}
              </select>
              <FormFieldError message={allocFormHook.fieldErrors.professional_id} />
            </div>
            <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={allocForm.confirm_booking}
                onChange={(e) => setAllocForm((p) => ({ ...p, confirm_booking: e.target.checked }))}
              />
              <span>Confirm Booking Immediately</span>
            </label>
            {isClinicalManager && (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Clinical Exception Override Reason (Clinical Manager Only, Optional)
                </label>
                <input
                  type="text"
                  name="clinical_exception_override_reason"
                  value={allocForm.clinical_exception_override_reason}
                  onChange={(e) =>
                    setAllocForm((p) => ({ ...p, clinical_exception_override_reason: e.target.value }))
                  }
                  placeholder="Only required for emergency clinical crisis bypass"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button type="button" onClick={() => setAllocBooking(null)} className="px-3.5 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">
                Cancel
              </button>
              <FormSubmitButton
                isSubmitting={allocFormHook.isSubmitting}
                isSlow={allocFormHook.isSlow}
                label="Assign & Confirm"
                loadingLabel="Assigning..."
                className="px-4 py-2 bg-emerald-600 text-white rounded-lg font-semibold cursor-pointer inline-flex items-center gap-2 disabled:opacity-60"
              />
            </div>
          </form>
        </div>
      )}

      {/* PAYMENT VERIFICATION MODAL */}
      {payVerifyBooking && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <form
            ref={payVerifyFormHook.formRef}
            noValidate
            onSubmit={handleVerifyPayment}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h4 className="text-sm font-bold text-slate-900">Verify Payment · {payVerifyBooking.booking_reference}</h4>
              <button type="button" onClick={() => setPayVerifyBooking(null)} className="text-slate-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <FormBannerError
              message={payVerifyFormHook.fieldErrors.form}
              onDismiss={() => payVerifyFormHook.clearFieldError('form')}
            />
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1 text-[11px] text-slate-700">
              <div>
                Channel: <strong>M-Pesa Paybill {payVerifyBooking.paybill_number || '756756'} · Account {payVerifyBooking.paybill_account || '500467'} · Powered by {payVerifyBooking.payment_provider || 'SasaPay'}</strong>
              </div>
              <div>
                Reference: <strong className="font-mono text-slate-900">{payVerifyBooking.payment_reference || 'N/A'}</strong> · Amount:{' '}
                <strong className="font-mono">KES {Number(payVerifyBooking.locked_total_kes || 0).toLocaleString()}</strong>
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Verification Decision</label>
              <select
                name="decision"
                value={payVerifyForm.decision}
                onChange={(e) => setPayVerifyForm((p) => ({ ...p, decision: e.target.value as any }))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="paid">Confirm Payment Received</option>
                <option value="rejected">Reject Reference (Request Resubmission)</option>
              </select>
            </div>
            {payVerifyForm.decision === 'paid' && (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  M-Pesa Transaction Code (Required)
                </label>
                <input
                  type="text"
                  name="mpesa_code"
                  value={(payVerifyForm as any).mpesa_code ?? payVerifyBooking.payment_reference ?? ''}
                  onChange={(e) =>
                    setPayVerifyForm((p: any) => ({ ...p, mpesa_code: e.target.value.toUpperCase() }))
                  }
                  placeholder="e.g. ULF915NSKB"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono uppercase"
                />
              </div>
            )}
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Billing Notes (Optional)</label>
              <input
                type="text"
                name="notes"
                value={payVerifyForm.notes}
                onChange={(e) => setPayVerifyForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="SasaPay / M-Pesa statement reconciliation note..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button type="button" onClick={() => setPayVerifyBooking(null)} className="px-3.5 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">
                Cancel
              </button>
              <FormSubmitButton
                isSubmitting={payVerifyFormHook.isSubmitting}
                isSlow={payVerifyFormHook.isSlow}
                label="Save Verification"
                loadingLabel="Saving..."
                className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer inline-flex items-center gap-2 disabled:opacity-60"
              />
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
