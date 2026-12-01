import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  FileSpreadsheet,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  X,
  UserCheck,
  Users,
  Lock,
  ClipboardList,
  Share2,
  XCircle,
  Copy,
  Check,
  CreditCard,
  Smartphone,
  Building2,
} from 'lucide-react';
import {
  CounsellingBookingCase,
  CounsellingClientProfile,
  CounsellingConsentRecord,
  CounsellingRateCardEntry,
  CounsellingRateCardSettings,
  CounsellingRecipientType,
  CustomerProfile,
  UserSession,
} from '../../types';
import { api } from '../../services/api';
import { ClientIntakeFormModal } from './ClientIntakeFormModal';
import { ContextualPrivacyNoticeCard } from '../customer/ContextualPrivacyNoticeCard';

interface PublicFacilityOption {
  id: string;
  name: string;
  county?: string;
}

interface CustomerCounsellingPortalPanelProps {
  mode: 'rate_card_banner' | 'my_cases';
  customer: CustomerProfile | null;
  currentUser: UserSession;
  facilities: PublicFacilityOption[];
  selectedFacilityId?: string;
  onBookingCreated?: () => void;
}

const THERAPY_CONSENT_SUMMARY = [
  'Strictly Confidential under Kenya Data Protection Act, 2019 & Ethics.',
  'Mandatory legal exceptions: Imminent danger to self or others, valid Court Subpoena, or suspected abuse/neglect of a child, elder, or dependent.',
  'Cancellations or rescheduling require at least 24 hours advance notice.',
  'Active client participation and respectful professional boundaries apply.',
];

function computeAge(dob: string): number | undefined {
  if (!dob) return undefined;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return undefined;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return age;
}

export const CustomerCounsellingPortalPanel: React.FC<CustomerCounsellingPortalPanelProps> = ({
  mode,
  customer,
  currentUser,
  facilities,
  selectedFacilityId,
  onBookingCreated,
}) => {
  const [activeFacilityId, setActiveFacilityId] = useState<string>(
    selectedFacilityId && selectedFacilityId !== 'all' ? selectedFacilityId : facilities[0]?.id || ''
  );
  const [rateCard, setRateCard] = useState<CounsellingRateCardEntry[]>([]);
  const [settings, setSettings] = useState<CounsellingRateCardSettings | null>(null);
  const [facilityInfo, setFacilityInfo] = useState<{ id: string; name: string; county?: string; address?: string } | null>(null);
  const [loadingRateCard, setLoadingRateCard] = useState(false);

  // Booking Modal State
  const [bookingService, setBookingService] = useState<CounsellingRateCardEntry | null>(null);
  const [recipientType, setRecipientType] = useState<CounsellingRecipientType>('self');
  const [consultationMode, setConsultationMode] = useState<'physical' | 'phone' | 'video' | 'chat'>('video');
  const [requestedDate, setRequestedDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [requestedTime, setRequestedTime] = useState('10:00');
  const [paymentChannel, setPaymentChannel] = useState<'mpesa_paybill' | 'bank_transfer'>('mpesa_paybill');
  const [paymentRef, setPaymentRef] = useState('');
  const [paymentPhone, setPaymentPhone] = useState(customer?.phone || currentUser.phone || '');
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Client Details
  const [clientName, setClientName] = useState(customer?.full_name || currentUser.name || '');
  const [clientPhone, setClientPhone] = useState(customer?.phone || currentUser.phone || '');
  const [clientEmail, setClientEmail] = useState(customer?.email || currentUser.email || '');
  const [clientDob, setClientDob] = useState('');
  const [clientGender, setClientGender] = useState('');
  const [clientResidence, setClientResidence] = useState('');
  const [clientSchool, setClientSchool] = useState('');
  const [preferredContact, setPreferredContact] = useState<'Phone' | 'WhatsApp' | 'Email'>('Phone');
  const [relationshipToClient, setRelationshipToClient] = useState('');

  // Guardian Details (Minor)
  const [guardianName, setGuardianName] = useState(customer?.full_name || currentUser.name || '');
  const [guardianPhone, setGuardianPhone] = useState(customer?.phone || currentUser.phone || '');
  const [guardianEmail, setGuardianEmail] = useState(customer?.email || currentUser.email || '');
  const [guardianRelationship, setGuardianRelationship] = useState('Parent');
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');

  // Consents
  const [therapyConsentAck, setTherapyConsentAck] = useState(false);
  const [therapySignature, setTherapySignature] = useState('');
  const [guardianConsentAck, setGuardianConsentAck] = useState(false);
  const [guardianSignature, setGuardianSignature] = useState('');
  const [minorAssentAck, setMinorAssentAck] = useState(false);
  const [minorAssentSignature, setMinorAssentSignature] = useState('');
  const [safeguardingConcern, setSafeguardingConcern] = useState(false);
  const [safeguardingNote, setSafeguardingNote] = useState('');

  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingSuccess, setBookingSuccess] = useState<string | null>(null);

  // My Cases state
  const [myCases, setMyCases] = useState<
    Array<
      CounsellingBookingCase & {
        client_profile?: CounsellingClientProfile;
        intake_status?: string;
        consents?: CounsellingConsentRecord[];
      }
    >
  >([]);
  const [loadingCases, setLoadingCases] = useState(false);
  const [verifyTarget, setVerifyTarget] = useState<string | null>(null);
  const [verifyToken, setVerifyToken] = useState('');
  const [consentTarget, setConsentTarget] = useState<{
    bookingId: string;
    type: CounsellingConsentRecord['consent_type'];
    label: string;
  } | null>(null);
  const [consentSigInput, setConsentSigInput] = useState('');
  const [roiRecipientName, setRoiRecipientName] = useState('');
  const [roiRecipientOrg, setRoiRecipientOrg] = useState('');
  const [roiScope, setRoiScope] = useState('Attendance confirmation and clinical continuity summary');
  const [roiPurpose, setRoiPurpose] = useState('');
  const [revokeTarget, setRevokeTarget] = useState<CounsellingConsentRecord | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [intakeModalCase, setIntakeModalCase] = useState<CounsellingBookingCase | null>(null);
  const [caseFeedback, setCaseFeedback] = useState<string | null>(null);
  const [payModalCase, setPayModalCase] = useState<CounsellingBookingCase | null>(null);
  const [payModalChannel, setPayModalChannel] = useState<'mpesa_paybill' | 'bank_transfer'>('mpesa_paybill');
  const [payModalRef, setPayModalRef] = useState('');
  const [payModalPhone, setPayModalPhone] = useState(customer?.phone || currentUser.phone || '');
  const [payModalBusy, setPayModalBusy] = useState(false);
  const [payModalError, setPayModalError] = useState<string | null>(null);

  const copyText = (value: string, key: string) => {
    try {
      navigator?.clipboard?.writeText(value);
      setCopiedField(key);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  useEffect(() => {
    if (selectedFacilityId && selectedFacilityId !== 'all') {
      setActiveFacilityId(selectedFacilityId);
    } else if (!activeFacilityId && facilities[0]?.id) {
      setActiveFacilityId(facilities[0].id);
    }
  }, [selectedFacilityId, facilities]);

  useEffect(() => {
    if (mode !== 'rate_card_banner' || !activeFacilityId) return;
    setLoadingRateCard(true);
    api
      .getPublicCentreRateCard(activeFacilityId)
      .then((res) => {
        setRateCard(res.rate_card || []);
        setSettings(res.settings || null);
        setFacilityInfo(res.facility || null);
      })
      .catch(() => {
        setRateCard([]);
        setSettings(null);
      })
      .finally(() => setLoadingRateCard(false));
  }, [mode, activeFacilityId]);

  const loadMyCases = async () => {
    if (mode !== 'my_cases') return;
    setLoadingCases(true);
    try {
      const res = await api.getMyCounsellingCases(currentUser.id);
      setMyCases(res.cases || []);
    } catch {
      setMyCases([]);
    } finally {
      setLoadingCases(false);
    }
  };

  useEffect(() => {
    if (mode === 'my_cases') {
      loadMyCases();
    }
  }, [mode, currentUser.id]);

  const openBooking = (entry: CounsellingRateCardEntry) => {
    setBookingService(entry);
    setRecipientType('self');
    setConsultationMode((entry.supported_modes?.[0] as any) || 'video');
    setClientName(customer?.full_name || currentUser.name || '');
    setClientPhone(customer?.phone || currentUser.phone || '');
    setClientEmail(customer?.email || currentUser.email || '');
    setClientDob('');
    setClientGender('');
    setClientResidence('');
    setClientSchool('');
    setRelationshipToClient('');
    setGuardianName(customer?.full_name || currentUser.name || '');
    setGuardianPhone(customer?.phone || currentUser.phone || '');
    setGuardianEmail(customer?.email || currentUser.email || '');
    setTherapyConsentAck(false);
    setTherapySignature('');
    setGuardianConsentAck(false);
    setGuardianSignature('');
    setMinorAssentAck(false);
    setMinorAssentSignature('');
    setSafeguardingConcern(false);
    setSafeguardingNote('');
    setPaymentChannel('mpesa_paybill');
    setPaymentRef('');
    setPaymentPhone(customer?.phone || currentUser.phone || '');
    setBookingError(null);
  };

  const handleRecipientChange = (nextType: CounsellingRecipientType) => {
    setRecipientType(nextType);
    setBookingError(null);
    if (nextType === 'self') {
      setClientName(customer?.full_name || currentUser.name || '');
      setClientPhone(customer?.phone || currentUser.phone || '');
      setClientEmail(customer?.email || currentUser.email || '');
    } else {
      setClientName('');
      setClientPhone('');
      setClientEmail('');
    }
    setTherapyConsentAck(false);
    setTherapySignature('');
  };

  const minorComputedAge = recipientType === 'minor' ? computeAge(clientDob) : undefined;

  const computeEffectivePrice = (entry: CounsellingRateCardEntry) => {
    const base =
      entry.promotional_price_kes !== undefined && entry.promotional_price_kes >= 0
        ? entry.promotional_price_kes
        : entry.unit_price_kes;
    const vat =
      entry.tax_config.vat_applicable && !entry.tax_config.price_is_vat_inclusive
        ? Math.round((base * entry.tax_config.vat_rate_percent) / 100)
        : 0;
    return { base, vat, total: base + vat };
  };

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingService || !activeFacilityId) return;
    setBookingError(null);

    if (recipientType === 'minor') {
      if (!clientDob || minorComputedAge === undefined) {
        setBookingError('Please enter the minor client date of birth.');
        return;
      }
      if (minorComputedAge >= 18) {
        setBookingError(
          `Calculated age is ${minorComputedAge} years. Clients 18 years or older must book under "Myself" or "Another Adult".`
        );
        return;
      }
      if (!guardianName.trim() || !guardianPhone.trim() || !emergencyName.trim() || !emergencyPhone.trim()) {
        setBookingError('Parent/Guardian details and emergency contact are required for minor bookings.');
        return;
      }
    }

    if (recipientType === 'self' && therapyConsentAck && !therapySignature.trim()) {
      setBookingError('Enter your digital signature to execute Therapy Consent v1.0.');
      return;
    }

    setSubmittingBooking(true);
    try {
      const payload: any = {
        facility_id: activeFacilityId,
        rate_card_entry_id: bookingService.id,
        recipient_type: recipientType,
        consultation_mode: consultationMode,
        requested_date: requestedDate,
        requested_time: requestedTime,
        payment_channel: paymentChannel,
        payment_provider: paymentChannel === 'mpesa_paybill' ? 'SasaPay' : undefined,
        paybill_number: paymentChannel === 'mpesa_paybill' ? '756756' : undefined,
        paybill_account: paymentChannel === 'mpesa_paybill' ? '500467' : undefined,
        payment_phone: paymentPhone.trim() || undefined,
        payment_reference: paymentRef.trim() || undefined,
        client_details: {
          full_name: clientName.trim(),
          phone: clientPhone.trim(),
          email: clientEmail.trim() || undefined,
          date_of_birth: clientDob || undefined,
          gender: clientGender || undefined,
          residence: clientResidence.trim() || undefined,
          school: clientSchool.trim() || undefined,
          preferred_contact_method: preferredContact,
          relationship_to_client: relationshipToClient.trim() || undefined,
        },
      };

      if (recipientType === 'self') {
        payload.therapy_consent_signed = therapyConsentAck && Boolean(therapySignature.trim());
        payload.therapy_consent_signature = therapySignature.trim();
      } else if (recipientType === 'minor') {
        payload.guardian_details = {
          full_name: guardianName.trim(),
          phone: guardianPhone.trim(),
          email: guardianEmail.trim() || undefined,
          relationship_to_minor: guardianRelationship,
          emergency_contact_name: emergencyName.trim(),
          emergency_contact_phone: emergencyPhone.trim(),
        };
        payload.guardian_consent_signed = guardianConsentAck && Boolean(guardianSignature.trim());
        payload.guardian_consent_signature = guardianSignature.trim();
        payload.minor_assent_signed = minorAssentAck && Boolean(minorAssentSignature.trim());
        payload.minor_assent_signature = minorAssentSignature.trim();
        payload.safeguarding_concern_on_booking = safeguardingConcern;
        payload.safeguarding_concern_note = safeguardingNote.trim() || undefined;
      }

      const res = await api.createCounsellingBooking(payload, currentUser.id);
      const adultTokenNote =
        res.client_profile?.adult_verification?.verification_token
          ? ` Adult Client Verification Code: ${res.client_profile.adult_verification.verification_token} (share directly with the adult client so they can verify & sign consent independently).`
          : '';
      setBookingSuccess(
        `Counselling Request ${res.booking.booking_reference} logged for ${res.booking.service_name} (Locked Total: KES ${res.booking.locked_total_kes.toLocaleString()}). Status: ${res.booking.workflow_status}.${adultTokenNote}`
      );
      setBookingService(null);
      if (onBookingCreated) onBookingCreated();
    } catch (err: any) {
      setBookingError(err.message || 'Could not submit counselling booking.');
    } finally {
      setSubmittingBooking(false);
    }
  };

  const handleVerifyAdult = async (bookingId: string) => {
    try {
      await api.verifyAdultCounsellingClient(
        bookingId,
        { verification_token: verifyToken.trim() || undefined, confirm_participation: true },
        currentUser.id
      );
      setCaseFeedback('Adult client verification completed. You may now review and sign your Therapy Consent.');
      setVerifyTarget(null);
      setVerifyToken('');
      loadMyCases();
    } catch (err: any) {
      setCaseFeedback(err.message || 'Verification failed.');
    }
  };

  const handleSignConsent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consentTarget || !consentSigInput.trim()) return;
    try {
      await api.signCounsellingConsent(
        consentTarget.bookingId,
        {
          consent_type: consentTarget.type,
          digital_signature: consentSigInput.trim(),
          signer_name: currentUser.name,
          roi_details:
            consentTarget.type === 'release_of_information'
              ? {
                  authorising_person: currentUser.name,
                  recipient: roiRecipientOrg.trim()
                    ? `${roiRecipientName.trim()} (${roiRecipientOrg.trim()})`
                    : roiRecipientName.trim(),
                  information_authorized: roiScope.trim(),
                  purpose: roiPurpose.trim() || 'Coordinated care',
                  date: new Date().toISOString().slice(0, 10),
                }
              : undefined,
        },
        currentUser.id
      );
      setCaseFeedback(`${consentTarget.label} signed and recorded.`);
      setConsentTarget(null);
      setConsentSigInput('');
      loadMyCases();
    } catch (err: any) {
      setCaseFeedback(err.message || 'Unable to sign consent.');
    }
  };

  const handleRevokeConsent = async () => {
    if (!revokeTarget || !revokeReason.trim()) return;
    try {
      await api.revokeCounsellingConsent(revokeTarget.id, revokeReason.trim(), currentUser.id);
      setCaseFeedback('Consent withdrawn per Kenya Data Protection Act, 2019.');
      setRevokeTarget(null);
      setRevokeReason('');
      loadMyCases();
    } catch (err: any) {
      setCaseFeedback(err.message || 'Could not revoke consent.');
    }
  };

  // =====================================
  // RENDER MODE 1: PUBLIC RATE CARD DISCOVERY & 3-WAY BOOKING
  // =====================================
  if (mode === 'rate_card_banner') {
    if (facilities.length === 0) return null;

    return (
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>Counselling &amp; Psychology Rate Card &amp; Client Intake Booking</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Inspect centre-specific counselling rates (individual, couple, family, group, trainings &amp; assessments) and initiate confidential client intake.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={activeFacilityId}
              onChange={(e) => setActiveFacilityId(e.target.value)}
              className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white text-slate-800"
            >
              {facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <ContextualPrivacyNoticeCard
          touchpoint="first_counselling"
          facilityId={activeFacilityId}
          facilityName={facilityInfo?.name}
        />

        {bookingSuccess && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-950 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{bookingSuccess}</span>
            </div>
            <button onClick={() => setBookingSuccess(null)} className="text-emerald-700 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {loadingRateCard ? (
          <div className="py-6 text-center text-xs text-slate-500">Loading centre counselling rate card...</div>
        ) : rateCard.length === 0 ? (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600">
            No counselling rate card services published yet for {facilityInfo?.name || 'selected centre'}.
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {rateCard.map((entry) => {
                const { base, vat, total } = computeEffectivePrice(entry);
                return (
                  <div
                    key={entry.id}
                    className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3 hover:border-slate-300"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-[11px] font-mono text-slate-500 uppercase">
                          {entry.service_code} · {entry.service_category}
                        </div>
                        <div className="text-right font-bold text-slate-900 text-xs tabular-nums">
                          KES {total.toLocaleString()}
                        </div>
                      </div>
                      <div className="font-bold text-xs text-slate-900">{entry.service_name}</div>
                      <p className="text-[11px] text-slate-500 line-clamp-2">{entry.description}</p>
                      <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-1.5 pt-1">
                        <span>Per {entry.unit_of_measurement}</span>
                        <span aria-hidden="true">·</span>
                        <span>{entry.session_duration_label}</span>
                        {entry.max_participants && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Max {entry.max_participants} participants</span>
                          </>
                        )}
                      </div>
                      {vat > 0 && (
                        <div className="text-[10px] text-slate-500 tabular-nums">
                          Base KES {base.toLocaleString()} + {entry.tax_config.tax_label} (KES {vat.toLocaleString()})
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => openBooking(entry)}
                      className="w-full py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Book Service</span>
                    </button>
                  </div>
                );
              })}
            </div>

            {settings && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                {settings.included_items?.length > 0 && (
                  <span>
                    <strong>Included:</strong> {settings.included_items.join(' · ')}
                  </span>
                )}
                {settings.excluded_items?.length > 0 && (
                  <span>
                    <strong>Excluded:</strong> {settings.excluded_items.join(' · ')}
                  </span>
                )}
                {settings.billing_arrangements?.length > 0 && (
                  <span>
                    <strong>Billing:</strong> {settings.billing_arrangements.map((b) => `${b.category_label} (${b.description})`).join(' · ')}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* 3-WAY CLASSIFICATION COUNSELLING BOOKING MODAL */}
        {bookingService && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 overflow-y-auto">
            <div className="bg-white rounded-xl border border-slate-200 max-w-2xl w-full p-6 space-y-4 my-8 max-h-[90vh] overflow-y-auto">
              <div className="flex items-start justify-between pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Counselling Booking &amp; Intake Registration</h3>
                  <p className="text-xs text-slate-500">
                    {bookingService.service_name} · {facilityInfo?.name} ·{' '}
                    <strong className="text-slate-900 tabular-nums">
                      KES {computeEffectivePrice(bookingService).total.toLocaleString()}
                    </strong>{' '}
                    ({bookingService.unit_of_measurement})
                  </p>
                </div>
                <button onClick={() => setBookingService(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitBooking} className="space-y-4 text-xs">
                {/* MANDATORY 3-WAY CLASSIFICATION */}
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                  <label className="block font-bold text-slate-900">
                    Who are you seeking counselling services for? *
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[
                      { id: 'self' as const, label: 'Myself', sub: 'Self-consent & auto-profile' },
                      { id: 'another_adult' as const, label: 'Another Adult', sub: 'Adult verifies & consents directly' },
                      { id: 'minor' as const, label: 'A Minor (< 18)', sub: 'Guardian consent & assent' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleRecipientChange(opt.id)}
                        className={`p-3 rounded-lg border text-left cursor-pointer ${
                          recipientType === opt.id
                            ? 'bg-emerald-50 border-emerald-600 text-emerald-950'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div className="font-bold">{opt.label}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{opt.sub}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* CLIENT DETAILS */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {recipientType === 'minor' ? 'Minor Full Name *' : 'Client Full Name *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Date of Birth {recipientType === 'minor' ? '* (Must be under 18)' : ''}
                    </label>
                    <input
                      type="date"
                      required={recipientType === 'minor'}
                      value={clientDob}
                      onChange={(e) => setClientDob(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                    {recipientType === 'minor' && minorComputedAge !== undefined && (
                      <div
                        className={`text-[11px] mt-1 font-semibold ${
                          minorComputedAge >= 18 ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        Calculated Age: {minorComputedAge} years{' '}
                        {minorComputedAge >= 18 ? '— Invalid for Minor classification' : '(Minor Verified)'}
                      </div>
                    )}
                  </div>

                  {recipientType !== 'minor' && (
                    <>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Client Phone *</label>
                        <input
                          type="text"
                          required
                          value={clientPhone}
                          onChange={(e) => setClientPhone(e.target.value)}
                          placeholder="+2547..."
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Client Email</label>
                        <input
                          type="email"
                          value={clientEmail}
                          onChange={(e) => setClientEmail(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                    </>
                  )}

                  {recipientType === 'another_adult' && (
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">
                        Your Relationship to the Adult Client *
                      </label>
                      <input
                        type="text"
                        required
                        value={relationshipToClient}
                        onChange={(e) => setRelationshipToClient(e.target.value)}
                        placeholder="e.g. Spouse, Sibling, HR Sponsor, Friend"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Preferred Contact Method</label>
                    <select
                      value={preferredContact}
                      onChange={(e) => setPreferredContact(e.target.value as any)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="Phone">Phone Call</option>
                      <option value="WhatsApp">WhatsApp</option>
                      <option value="Email">Email</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Residence / Estate</label>
                    <input
                      type="text"
                      value={clientResidence}
                      onChange={(e) => setClientResidence(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                {/* ANOTHER ADULT BOUNDARY NOTICE */}
                {recipientType === 'another_adult' && (
                  <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-950 space-y-1">
                    <div className="font-bold flex items-center gap-1.5">
                      <Lock className="w-4 h-4 text-amber-700" />
                      <span>Adult Consent Independence Enforced</span>
                    </div>
                    <p className="text-[11px] leading-relaxed">
                      You may book and pay for another adult, however <strong>you cannot sign therapy consent on their behalf</strong>. After booking, an Adult Verification Code will be issued so the adult client can verify participation and sign consent directly.
                    </p>
                  </div>
                )}

                {/* MINOR GUARDIAN DETAILS + CONSENT + SAFEGUARDING */}
                {recipientType === 'minor' && (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                    <div className="font-bold text-slate-900">Parent / Legal Guardian &amp; Emergency Contact</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        required
                        placeholder="Guardian Full Name *"
                        value={guardianName}
                        onChange={(e) => setGuardianName(e.target.value)}
                        className="px-3 py-2 bg-white border border-slate-300 rounded-lg"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Guardian Phone *"
                        value={guardianPhone}
                        onChange={(e) => setGuardianPhone(e.target.value)}
                        className="px-3 py-2 bg-white border border-slate-300 rounded-lg"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Relationship to Minor (e.g. Mother, Legal Guardian) *"
                        value={guardianRelationship}
                        onChange={(e) => setGuardianRelationship(e.target.value)}
                        className="px-3 py-2 bg-white border border-slate-300 rounded-lg"
                      />
                      <input
                        type="text"
                        placeholder="Minor School (if applicable)"
                        value={clientSchool}
                        onChange={(e) => setClientSchool(e.target.value)}
                        className="px-3 py-2 bg-white border border-slate-300 rounded-lg"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Emergency Contact Name *"
                        value={emergencyName}
                        onChange={(e) => setEmergencyName(e.target.value)}
                        className="px-3 py-2 bg-white border border-slate-300 rounded-lg"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Emergency Contact Phone *"
                        value={emergencyPhone}
                        onChange={(e) => setEmergencyPhone(e.target.value)}
                        className="px-3 py-2 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div className="pt-2 border-t border-slate-200 space-y-2">
                      <label className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={guardianConsentAck}
                          onChange={(e) => setGuardianConsentAck(e.target.checked)}
                          className="mt-0.5"
                        />
                        <span>
                          <strong>Parent / Legal Guardian Informed Consent (v1.0):</strong> I confirm I hold legal authority to consent to counselling for this minor and accept Kenya DPA 2019 confidentiality &amp; mandatory safeguarding reporting exceptions.
                        </span>
                      </label>
                      {guardianConsentAck && (
                        <input
                          type="text"
                          value={guardianSignature}
                          onChange={(e) => setGuardianSignature(e.target.value)}
                          placeholder="Guardian Digital Signature (Full Name)"
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                        />
                      )}

                      <label className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={minorAssentAck}
                          onChange={(e) => setMinorAssentAck(e.target.checked)}
                          className="mt-0.5"
                        />
                        <span>
                          <strong>Age-Appropriate Minor Assent (Optional now, required before counselling):</strong> Minor understands and agrees to participate.
                        </span>
                      </label>
                      {minorAssentAck && (
                        <input
                          type="text"
                          value={minorAssentSignature}
                          onChange={(e) => setMinorAssentSignature(e.target.value)}
                          placeholder="Minor Assent Signature / Confirmation"
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                        />
                      )}

                      <label className="flex items-start gap-2 text-rose-800 cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={safeguardingConcern}
                          onChange={(e) => setSafeguardingConcern(e.target.checked)}
                          className="mt-0.5"
                        />
                        <span>
                          Flag a Safeguarding / Guardian Conflict-of-Interest concern for Clinical Counselling Manager confidential review (restricts non-clinical &amp; guardian access to intake notes).
                        </span>
                      </label>
                      {safeguardingConcern && (
                        <textarea
                          rows={2}
                          value={safeguardingNote}
                          onChange={(e) => setSafeguardingNote(e.target.value)}
                          placeholder="Confidential safeguarding note (routed strictly to Clinical Counselling Manager)..."
                          className="w-full px-3 py-2 bg-white border border-rose-300 rounded-lg"
                        />
                      )}
                    </div>
                  </div>
                )}

                {/* SELF CONSENT */}
                {recipientType === 'self' && (
                  <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-2">
                    <div className="font-bold text-emerald-950">Therapy Consent &amp; Agreement (v1.0)</div>
                    <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-emerald-900">
                      {THERAPY_CONSENT_SUMMARY.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                    <label className="flex items-start gap-2 pt-1 cursor-pointer font-semibold text-emerald-950">
                      <input
                        type="checkbox"
                        checked={therapyConsentAck}
                        onChange={(e) => setTherapyConsentAck(e.target.checked)}
                        className="mt-0.5"
                      />
                      <span>I have read and agree to all Therapy Consent v1.0 confidentiality, legal exceptions, and cancellation terms.</span>
                    </label>
                    {therapyConsentAck && (
                      <input
                        type="text"
                        value={therapySignature}
                        onChange={(e) => setTherapySignature(e.target.value)}
                        placeholder="Type your full name as Digital Signature *"
                        className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-lg"
                      />
                    )}
                  </div>
                )}

                {/* SCHEDULING & PAYMENT REFERENCE */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Channel</label>
                    <select
                      value={consultationMode}
                      onChange={(e) => setConsultationMode(e.target.value as any)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="video">Video</option>
                      <option value="phone">Phone</option>
                      <option value="physical">In-Person</option>
                      <option value="chat">Secure Chat</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Preferred Date *</label>
                    <input
                      type="date"
                      required
                      min={new Date().toISOString().slice(0, 10)}
                      value={requestedDate}
                      onChange={(e) => setRequestedDate(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Preferred Time *</label>
                    <input
                      type="time"
                      required
                      value={requestedTime}
                      onChange={(e) => setRequestedTime(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 flex items-center gap-1.5">
                      <CreditCard className="w-4 h-4 text-emerald-600" />
                      <span>Payment Settlement · M-Pesa Paybill (Powered by SasaPay)</span>
                    </span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      KES {computeEffectivePrice(bookingService).total.toLocaleString()}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentChannel('mpesa_paybill')}
                      className={`py-2 px-3 rounded-lg border font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                        paymentChannel === 'mpesa_paybill'
                          ? 'bg-emerald-50 border-emerald-600 text-emerald-950'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>M-Pesa Paybill · SasaPay</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentChannel('bank_transfer')}
                      className={`py-2 px-3 rounded-lg border font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                        paymentChannel === 'bank_transfer'
                          ? 'bg-emerald-50 border-emerald-600 text-emerald-950'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      <Building2 className="w-3.5 h-3.5" />
                      <span>DTB Bank (0982834001)</span>
                    </button>
                  </div>

                  {paymentChannel === 'mpesa_paybill' ? (
                    <div className="p-3 bg-white border border-emerald-200 rounded-lg space-y-2 text-[11px]">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-emerald-900">M-Pesa Paybill · Powered by SasaPay</span>
                        <span className="text-slate-500">Klinik Telehealth Limited</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between">
                          <div>
                            <span className="text-[10px] text-slate-500 block">Paybill Number</span>
                            <strong className="font-mono text-sm text-slate-900">756756</strong>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyText('756756', 'couns-book-paybill')}
                            className="px-2 py-1 border border-slate-200 bg-white rounded text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            {copiedField === 'couns-book-paybill' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedField === 'couns-book-paybill' ? 'Copied' : 'Copy'}</span>
                          </button>
                        </div>
                        <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between">
                          <div>
                            <span className="text-[10px] text-slate-500 block">Account Number</span>
                            <strong className="font-mono text-sm text-slate-900">500467</strong>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyText('500467', 'couns-book-account')}
                            className="px-2 py-1 border border-slate-200 bg-white rounded text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            {copiedField === 'couns-book-account' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedField === 'couns-book-account' ? 'Copied' : 'Copy'}</span>
                          </button>
                        </div>
                      </div>
                      <p className="text-slate-600">
                        Go to <strong>M-Pesa ➔ Lipa na M-Pesa ➔ Paybill</strong>, enter Business No <strong>756756</strong> and Account No <strong>500467</strong>, pay{' '}
                        <strong>KES {computeEffectivePrice(bookingService).total.toLocaleString()}</strong>, then enter your M-Pesa confirmation code below (or pay from My Cases).
                      </p>
                    </div>
                  ) : (
                    <div className="p-3 bg-white border border-slate-200 rounded-lg text-[11px] text-slate-700">
                      Transfer <strong>KES {computeEffectivePrice(bookingService).total.toLocaleString()}</strong> to{' '}
                      <strong>Diamond Trust Bank (DTB) · Greenspan</strong>, Account Name <strong>Klinik Telehealth Limited</strong>, Account No{' '}
                      <strong className="font-mono">0982834001</strong>.
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        {paymentChannel === 'mpesa_paybill' ? 'M-Pesa Transaction Code (Optional if invoiced)' : 'Bank Reference (Optional if invoiced)'}
                      </label>
                      <input
                        type="text"
                        value={paymentRef}
                        onChange={(e) => setPaymentRef(e.target.value.toUpperCase())}
                        placeholder={paymentChannel === 'mpesa_paybill' ? 'e.g. UCD78KLM90' : 'e.g. DTB99281022'}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        {paymentChannel === 'mpesa_paybill' ? 'M-Pesa Phone Number' : 'Contact Phone Number'}
                      </label>
                      <input
                        type="text"
                        value={paymentPhone}
                        onChange={(e) => setPaymentPhone(e.target.value)}
                        placeholder="+2547..."
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>

                {bookingError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{bookingError}</span>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setBookingService(null)}
                    className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingBooking}
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg font-semibold cursor-pointer"
                  >
                    {submittingBooking ? 'Submitting...' : 'Submit Counselling Booking'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =====================================
  // RENDER MODE 2: MY COUNSELLING CASES, CONSENTS & ROI
  // =====================================
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 text-xs">
      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-600" />
            <span>Counselling Intake, Client Verification &amp; Consent Governance ({myCases.length})</span>
          </h3>
          <p className="text-slate-500 mt-0.5">
            Track your counselling requests, complete adult client verification, sign Therapy / Guardian Consents, manage Release of Information (ROI), or withdraw consent under Kenya DPA 2019.
          </p>
        </div>
      </div>

      {caseFeedback && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-950 flex items-center justify-between">
          <span>{caseFeedback}</span>
          <button onClick={() => setCaseFeedback(null)} className="text-emerald-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {loadingCases ? (
        <div className="py-6 text-center text-slate-500">Loading your counselling cases...</div>
      ) : myCases.length === 0 ? (
        <div className="py-6 text-center text-slate-500">
          No counselling rate-card intake cases yet. Book any service from a Counselling Centre Rate Card in the Verified Directory.
        </div>
      ) : (
        <div className="space-y-3">
          {myCases.map((c) => {
            const activeConsents = c.consents || [];
            const hasTherapySigned = activeConsents.some(
              (con) => con.consent_type === 'therapy_consent' && con.status === 'signed'
            );
            const hasGuardianSigned = activeConsents.some(
              (con) => con.consent_type === 'guardian_consent' && con.status === 'signed'
            );
            const isVerifiedAdult =
              c.recipient_type !== 'another_adult' ||
              c.client_profile?.adult_verification?.status === 'verified';

            return (
              <div key={c.id} className="border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-slate-900">{c.booking_reference}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-bold text-slate-900">{c.service_name}</span>
                      <span aria-hidden="true">·</span>
                      <span className="uppercase font-semibold text-emerald-700">{c.workflow_status}</span>
                    </div>
                    <div className="text-slate-600 flex flex-wrap items-center gap-2 tabular-nums">
                      <span>Client: <strong>{c.client_display_name}</strong> ({c.client_code})</span>
                      <span aria-hidden="true">·</span>
                      <span>Type: <strong className="capitalize">{c.recipient_type.replace('_', ' ')}</strong></span>
                      <span aria-hidden="true">·</span>
                      <span>Locked Fee: <strong>KES {c.locked_total_kes.toLocaleString()}</strong></span>
                      <span aria-hidden="true">·</span>
                      <span>Requested: {c.requested_date} {c.requested_time}</span>
                    </div>
                    <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-2">
                      <span>
                        Payment:{' '}
                        <strong className={c.payment_status === 'paid' ? 'text-emerald-700 uppercase' : c.payment_status === 'rejected' ? 'text-rose-700 uppercase' : 'text-amber-700 uppercase'}>
                          {c.payment_status.replace(/_/g, ' ')}
                        </strong>
                      </span>
                      {(c.payment_channel === 'mpesa_paybill' || c.paybill_number) && (
                        <span>
                          · M-Pesa Paybill <strong className="font-mono">{c.paybill_number || '756756'}</strong> · Acc{' '}
                          <strong className="font-mono">{c.paybill_account || '500467'}</strong> · Powered by {c.payment_provider || 'SasaPay'}
                        </span>
                      )}
                      {c.payment_reference && (
                        <span>
                          · Ref <strong className="font-mono text-slate-900">{c.payment_reference}</strong>
                        </span>
                      )}
                    </div>
                    {c.recipient_type === 'another_adult' &&
                      c.client_profile?.adult_verification?.status !== 'verified' &&
                      c.client_profile?.adult_verification?.verification_token && (
                        <div className="p-2 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-950">
                          Adult Client Verification Code:{' '}
                          <strong className="font-mono">{c.client_profile.adult_verification.verification_token}</strong>{' '}
                          (Adult client must enter this code or verify from their own account before signing therapy consent.)
                        </div>
                      )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {(c.payment_status === 'pending' || c.payment_status === 'rejected') && (
                      <button
                        type="button"
                        onClick={() => {
                          setPayModalCase(c);
                          setPayModalChannel('mpesa_paybill');
                          setPayModalRef('');
                          setPayModalPhone(customer?.phone || currentUser.phone || '');
                          setPayModalError(null);
                        }}
                        className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>{c.payment_status === 'rejected' ? 'Resubmit M-Pesa Payment' : 'Pay via M-Pesa (756756)'}</span>
                      </button>
                    )}

                    {c.recipient_type === 'another_adult' && !isVerifiedAdult && (
                      <button
                        type="button"
                        onClick={() => {
                          setVerifyTarget(c.id);
                          setVerifyToken('');
                        }}
                        className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Verify Adult Client</span>
                      </button>
                    )}

                    {(c.recipient_type === 'self' || (c.recipient_type === 'another_adult' && isVerifiedAdult)) &&
                      !hasTherapySigned && (
                        <button
                          type="button"
                          onClick={() => {
                            setConsentTarget({
                              bookingId: c.id,
                              type: 'therapy_consent',
                              label: 'Therapy Consent v1.0',
                            });
                            setConsentSigInput(currentUser.name);
                          }}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Sign Therapy Consent</span>
                        </button>
                      )}

                    {c.recipient_type === 'minor' && !hasGuardianSigned && (
                      <button
                        type="button"
                        onClick={() => {
                          setConsentTarget({
                            bookingId: c.id,
                            type: 'guardian_consent',
                            label: 'Guardian Consent v1.0',
                          });
                          setConsentSigInput(currentUser.name);
                        }}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Sign Guardian Consent
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setConsentTarget({
                          bookingId: c.id,
                          type: 'release_of_information',
                          label: 'Release of Information (ROI)',
                        });
                        setConsentSigInput(currentUser.name);
                      }}
                      className="px-3 py-1.5 border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Authorize ROI</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIntakeModalCase(c)}
                      className="px-3 py-1.5 border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <ClipboardList className="w-3.5 h-3.5" />
                      <span>Pre-Intake Form</span>
                    </button>
                  </div>
                </div>

                {/* Signed Consents list + Kenya DPA 2019 Withdrawal */}
                {activeConsents.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
                    {activeConsents.map((con) => (
                      <div
                        key={con.id}
                        className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-2 text-[11px]"
                      >
                        <span className="font-semibold text-slate-900 capitalize">
                          {con.consent_type.replace(/_/g, ' ')} ({con.consent_version})
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={con.status === 'signed' ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'}>
                          {con.status.toUpperCase()}
                        </span>
                        {con.status === 'signed' && (
                          <button
                            type="button"
                            onClick={() => {
                              setRevokeTarget(con);
                              setRevokeReason('');
                            }}
                            className="ml-1 text-rose-700 hover:underline font-semibold flex items-center gap-0.5 cursor-pointer"
                          >
                            <XCircle className="w-3 h-3" />
                            <span>Revoke</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* VERIFY ADULT MODAL */}
      {verifyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-slate-900">Adult Client Participation Verification</h4>
              <button onClick={() => setVerifyTarget(null)} className="text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-600">
              Enter the 6-digit Adult Verification Code (e.g. AVF-123456) or verify directly from the adult client account.
            </p>
            <input
              type="text"
              value={verifyToken}
              onChange={(e) => setVerifyToken(e.target.value)}
              placeholder="AVF-XXXXXX"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVerifyTarget(null)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleVerifyAdult(verifyTarget)}
                className="px-4 py-1.5 bg-emerald-600 text-white rounded-lg font-semibold cursor-pointer"
              >
                Confirm Participation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SIGN CONSENT / ROI MODAL */}
      {consentTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <form onSubmit={handleSignConsent} className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-slate-900">{consentTarget.label}</h4>
              <button type="button" onClick={() => setConsentTarget(null)} className="text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {consentTarget.type === 'release_of_information' ? (
              <div className="space-y-2">
                <input
                  type="text"
                  required
                  value={roiRecipientName}
                  onChange={(e) => setRoiRecipientName(e.target.value)}
                  placeholder="Authorized Recipient Name *"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  value={roiRecipientOrg}
                  onChange={(e) => setRoiRecipientOrg(e.target.value)}
                  placeholder="Organization / Facility (optional)"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  required
                  value={roiScope}
                  onChange={(e) => setRoiScope(e.target.value)}
                  placeholder="Information Scope *"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  required
                  value={roiPurpose}
                  onChange={(e) => setRoiPurpose(e.target.value)}
                  placeholder="Purpose of Release *"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            ) : (
              <ul className="list-disc pl-4 space-y-1 text-[11px] text-slate-600">
                {THERAPY_CONSENT_SUMMARY.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            )}
            <input
              type="text"
              required
              value={consentSigInput}
              onChange={(e) => setConsentSigInput(e.target.value)}
              placeholder="Digital Signature (Full Legal Name) *"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConsentTarget(null)} className="px-3 py-1.5 border border-slate-300 rounded-lg">
                Cancel
              </button>
              <button type="submit" className="px-4 py-1.5 bg-emerald-600 text-white rounded-lg font-semibold cursor-pointer">
                Sign &amp; Record
              </button>
            </div>
          </form>
        </div>
      )}

      {/* REVOKE CONSENT MODAL */}
      {revokeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-5 space-y-3">
            <h4 className="font-bold text-rose-900">Revoke Consent (Kenya DPA 2019)</h4>
            <p className="text-slate-600">
              Withdrawing active consent pauses non-emergency counselling allocation until new consent is executed.
            </p>
            <textarea
              rows={2}
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              placeholder="Reason for withdrawing consent *"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRevokeTarget(null)} className="px-3 py-1.5 border border-slate-300 rounded-lg">
                Cancel
              </button>
              <button
                type="button"
                disabled={!revokeReason.trim()}
                onClick={handleRevokeConsent}
                className="px-4 py-1.5 bg-rose-600 disabled:opacity-50 text-white rounded-lg font-semibold cursor-pointer"
              >
                Confirm Revocation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PRE-INTAKE 12-SECTION FORM MODAL */}
      {intakeModalCase && (
        <ClientIntakeFormModal
          facilityId={intakeModalCase.facility_id}
          bookingId={intakeModalCase.id}
          bookingReference={intakeModalCase.booking_reference}
          canEditOfficialSection12={false}
          isIntakeCounsellor={false}
          isMinor={intakeModalCase.recipient_type === 'minor'}
          customerId={currentUser.id}
          isClientPreIntake={true}
          onClose={() => setIntakeModalCase(null)}
          onSaved={() => loadMyCases()}
        />
      )}

      {/* SUBMIT M-PESA PAYBILL PAYMENT MODAL */}
      {payModalCase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setPayModalError(null);
              if (!payModalRef.trim() || payModalRef.trim().length < 6) {
                setPayModalError('Enter a valid transaction reference (min 6 characters).');
                return;
              }
              if (payModalChannel === 'mpesa_paybill' && !payModalPhone.trim()) {
                setPayModalError('Enter the M-Pesa phone number used for payment.');
                return;
              }
              setPayModalBusy(true);
              try {
                const res = await api.submitCounsellingBookingPayment(
                  payModalCase.id,
                  {
                    payment_channel: payModalChannel,
                    payment_reference: payModalRef.trim().toUpperCase(),
                    payment_phone: payModalPhone.trim() || undefined,
                    payment_provider: payModalChannel === 'mpesa_paybill' ? 'SasaPay' : undefined,
                    paybill_number: payModalChannel === 'mpesa_paybill' ? '756756' : undefined,
                    paybill_account: payModalChannel === 'mpesa_paybill' ? '500467' : undefined,
                  },
                  currentUser.id
                );
                setCaseFeedback(res.message);
                setPayModalCase(null);
                await loadMyCases();
              } catch (err: any) {
                setPayModalError(err.message || 'Failed to submit payment reference.');
              } finally {
                setPayModalBusy(false);
              }
            }}
            className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <h4 className="font-bold text-slate-900">
                Pay Counselling Fee · {payModalCase.booking_reference}
              </h4>
              <button type="button" onClick={() => setPayModalCase(null)} className="text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between font-bold text-slate-900">
              <span>Amount Due:</span>
              <span className="font-mono tabular-nums">KES {payModalCase.locked_total_kes.toLocaleString()}</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPayModalChannel('mpesa_paybill')}
                className={`py-2 px-3 rounded-lg border font-semibold cursor-pointer ${
                  payModalChannel === 'mpesa_paybill' ? 'bg-emerald-50 border-emerald-600 text-emerald-950' : 'border-slate-200'
                }`}
              >
                M-Pesa Paybill · SasaPay
              </button>
              <button
                type="button"
                onClick={() => setPayModalChannel('bank_transfer')}
                className={`py-2 px-3 rounded-lg border font-semibold cursor-pointer ${
                  payModalChannel === 'bank_transfer' ? 'bg-emerald-50 border-emerald-600 text-emerald-950' : 'border-slate-200'
                }`}
              >
                DTB Bank (0982834001)
              </button>
            </div>

            {payModalChannel === 'mpesa_paybill' ? (
              <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg space-y-1.5 text-[11px]">
                <div className="font-bold text-emerald-950">M-Pesa Paybill · Powered by SasaPay</div>
                <div className="flex items-center justify-between">
                  <span>Paybill (Business No):</span>
                  <span className="font-mono font-bold text-slate-900 flex items-center gap-1">
                    756756
                    <button type="button" onClick={() => copyText('756756', 'case-paybill')} className="text-emerald-700 cursor-pointer">
                      {copiedField === 'case-paybill' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    </button>
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Account Number:</span>
                  <span className="font-mono font-bold text-slate-900 flex items-center gap-1">
                    500467
                    <button type="button" onClick={() => copyText('500467', 'case-account')} className="text-emerald-700 cursor-pointer">
                      {copiedField === 'case-account' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    </button>
                  </span>
                </div>
                <div className="text-slate-600">Account Name: Klinik Telehealth Limited</div>
              </div>
            ) : (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-700">
                Diamond Trust Bank (DTB) · Greenspan · Account Name: Klinik Telehealth Limited · A/C: <strong className="font-mono">0982834001</strong>
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Transaction Code *</label>
              <input
                type="text"
                required
                value={payModalRef}
                onChange={(e) => setPayModalRef(e.target.value.toUpperCase())}
                placeholder={payModalChannel === 'mpesa_paybill' ? 'e.g. UCD78KLM90' : 'e.g. DTB99281022'}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">M-Pesa / Contact Phone *</label>
              <input
                type="text"
                required={payModalChannel === 'mpesa_paybill'}
                value={payModalPhone}
                onChange={(e) => setPayModalPhone(e.target.value)}
                placeholder="+2547..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            {payModalError && <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-800">{payModalError}</div>}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPayModalCase(null)} className="px-3.5 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={payModalBusy} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg font-semibold cursor-pointer">
                {payModalBusy ? 'Submitting...' : 'Submit Payment Reference'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
