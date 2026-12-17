import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  Download,
  FileText,
  RefreshCw,
  Search,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  CentrePatientRegistration,
  PatientCheckInRecord,
  PharmacyTenant,
  ProfessionalProfile,
  UserSession,
} from '../../types';
import { api } from '../../services/api';
import { useCentreRbac } from '../../context/CentreRbacContext';
import { emitAppToast, sanitizeFriendlyErrorMessage } from '../../hooks/useCreateForm';

interface MedicalReceptionWorkspaceProps {
  facility: PharmacyTenant;
  currentUser: UserSession;
  professionals: ProfessionalProfile[];
  onNavigateTab?: (tab: string) => void;
}

const KENYAN_COUNTIES = [
  'Nairobi', 'Mombasa', 'Kiambu', 'Kisumu', 'Nakuru', 'Uasin Gishu', 'Machakos', 'Kajiado',
  'Kilifi', 'Nyeri', 'Meru', 'Kakamega', 'Bungoma', 'Kisii', 'Kericho', 'Muranga', 'Other',
];

export const MedicalReceptionWorkspace: React.FC<MedicalReceptionWorkspaceProps> = ({
  facility,
  professionals,
  onNavigateTab,
}) => {
  const { context: rbacContext, can } = useCentreRbac();
  const roleCode = rbacContext?.role_code || 'centre_admin';
  const canApproveWaiver = ['centre_owner', 'centre_admin', 'centre_finance_officer', 'admin', 'clinical_director', 'superadmin'].includes(roleCode);
  const canReconcileDuplicates = can('patient_registration', 'UPDATE') && !['receptionist'].includes(roleCode);

  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState<Record<string, number>>({});
  const [checkins, setCheckins] = useState<PatientCheckInRecord[]>([]);
  const [todayAppts, setTodayAppts] = useState<any[]>([]);
  const [emergencyBanner, setEmergencyBanner] = useState<Array<{ id: string; patient_name: string; escalated_at: string; instruction: string }>>([]);

  // Duplicate pre-check search & unified patient registration modal
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatches, setSearchMatches] = useState<Array<{ patient: CentrePatientRegistration; match_reasons: string[]; score: number }>>([]);
  const [searching, setSearching] = useState(false);

  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [registerSaving, setRegisterSaving] = useState(false);
  const [dupConflict, setDupConflict] = useState<any[]>([]);
  const [regForm, setRegForm] = useState({
    full_name: '',
    preferred_name: '',
    date_of_birth: '',
    gender: 'Female',
    gender_identity: '',
    identification_type: 'national_id',
    national_id: '',
    nationality: 'Kenyan',
    phone: '',
    alternative_phone: '',
    email: '',
    residential_location: '',
    county: 'Nairobi',
    sub_county_or_town: '',
    preferred_communication_channel: 'sms',
    emergency_contact_name: '',
    emergency_contact_relationship: '',
    emergency_contact_phone: '',
    emergency_contact_may_be_reached: true,
    known_allergies: '',
    existing_conditions: '',
    current_medication: '',
    relevant_medical_alerts: '',
    is_minor_or_vulnerable: false,
    guardian_name: '',
    guardian_relationship: 'Parent',
    guardian_phone: '',
    guardian_email: '',
    guardian_authority_status: 'verified',
    guardian_confidential_adolescent_mode: false,
    consent_registration: true,
    consent_personal_data: true,
    consent_consultation: true,
    consent_sharing: false,
    consent_telehealth: false,
    consent_communications: true,
    consent_guardian: false,
  });

  // Check-in modal
  const [showCheckInModal, setShowCheckInModal] = useState(false);
  const [checkInSaving, setCheckInSaving] = useState(false);
  const [checkInForm, setCheckInForm] = useState({
    patient_id: '',
    patient_name: '',
    appointment_id: '',
    is_walk_in: true,
    requested_service: 'Outpatient Medical Consultation',
    preferred_practitioner_id: '',
    identity_confirmed: true,
    identity_confirmation_method: 'National ID / Phone Verified',
    consent_verified: true,
    payment_method: 'mpesa',
    payment_reference: '',
    amount_due_kes: '1500',
    amount_paid_kes: '0',
    emergency_override: false,
  });

  // Payment validation modal
  const [paymentTarget, setPaymentTarget] = useState<PatientCheckInRecord | null>(null);
  const [payForm, setPayForm] = useState({
    payment_method: 'mpesa',
    payment_reference: '',
    amount_paid_kes: '',
    approve_waiver: false,
    waiver_reason: '',
  });

  // Emergency override modal
  const [showEmergencyModal, setShowEmergencyModal] = useState(false);
  const [emergencySaving, setEmergencySaving] = useState(false);
  const [emergencyForm, setEmergencyForm] = useState({
    patient_id: '',
    patient_name: '',
    checkin_id: '',
    emergency_reason: '',
    escalated_to_practitioner_id: '',
    actions_taken: 'Immediate clinical team alert triggered from reception.',
  });

  // Reconcile duplicates modal
  const [showReconcileModal, setShowReconcileModal] = useState(false);
  const [reconcileForm, setReconcileForm] = useState({
    primary_patient_id: '',
    duplicate_patient_id: '',
    reason: '',
    notes: '',
  });

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const res = await api.getMedicalReceptionDashboard(facility.id);
      setMetrics(res.metrics || {});
      setCheckins(res.checkins || []);
      setTodayAppts(res.today_appointments || []);
      setEmergencyBanner(res.emergency_banner || []);
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [facility.id]);

  const handleSearchPatient = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim()) {
      setSearchMatches([]);
      return;
    }
    setSearching(true);
    try {
      const res = await api.searchDuplicatePatients(facility.id, { q: searchQuery.trim() });
      setSearchMatches(res.matches || []);
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    } finally {
      setSearching(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent, linkExistingId?: string) => {
    e.preventDefault();
    setRegisterSaving(true);
    setDupConflict([]);
    try {
      const consents = [
        { purpose: 'patient_registration', granted: regForm.consent_registration },
        { purpose: 'personal_info_processing', granted: regForm.consent_personal_data },
        { purpose: 'clinical_consultation', granted: regForm.consent_consultation },
        { purpose: 'professional_sharing', granted: regForm.consent_sharing },
        { purpose: 'telehealth_consultation', granted: regForm.consent_telehealth },
        { purpose: 'communications_reminders', granted: regForm.consent_communications },
        ...(regForm.is_minor_or_vulnerable ? [{ purpose: 'guardian_consent', granted: regForm.consent_guardian }] : []),
      ];

      const payload: Record<string, any> = {
        full_name: regForm.full_name,
        preferred_name: regForm.preferred_name,
        date_of_birth: regForm.date_of_birth,
        gender: regForm.gender,
        gender_identity: regForm.gender_identity || undefined,
        identification_type: regForm.identification_type,
        national_id: regForm.national_id || undefined,
        nationality: regForm.nationality,
        phone: regForm.phone,
        alternative_phone: regForm.alternative_phone || undefined,
        email: regForm.email || undefined,
        residential_location: regForm.residential_location,
        county: regForm.county,
        sub_county_or_town: regForm.sub_county_or_town,
        preferred_communication_channel: regForm.preferred_communication_channel,
        emergency_contact_name: regForm.emergency_contact_name,
        emergency_contact_relationship: regForm.emergency_contact_relationship,
        emergency_contact_phone: regForm.emergency_contact_phone,
        emergency_contact_may_be_reached: regForm.emergency_contact_may_be_reached,
        registration_source: 'reception_desk',
        is_minor_or_vulnerable: regForm.is_minor_or_vulnerable,
        guardian_details: regForm.is_minor_or_vulnerable
          ? {
              guardian_name: regForm.guardian_name,
              relationship_to_patient: regForm.guardian_relationship,
              guardian_phone: regForm.guardian_phone,
              guardian_email: regForm.guardian_email,
              legal_authority_status: regForm.guardian_authority_status,
              confidential_adolescent_access_restricted: regForm.guardian_confidential_adolescent_mode,
            }
          : undefined,
        patient_reported_medical_info: {
          known_allergies: regForm.known_allergies || undefined,
          existing_conditions: regForm.existing_conditions || undefined,
          current_medication: regForm.current_medication || undefined,
          relevant_medical_alerts: regForm.relevant_medical_alerts || undefined,
        },
        structured_consents: consents,
        confirm_link_existing_patient_id: linkExistingId,
      };

      const res = await api.unifiedRegisterPatient(facility.id, payload);
      if (res.duplicate_conflict && res.matches) {
        setDupConflict(res.matches);
        emitAppToast(res.message || 'Possible existing patient record found. Review matches below.', 'error');
        return;
      }

      if (res.patient) {
        emitAppToast(`Patient ${res.patient.full_name} (${res.patient.patient_number}) ready.`, 'success');
        setShowRegisterModal(false);
        setCheckInForm((prev) => ({
          ...prev,
          patient_id: res.patient!.id,
          patient_name: res.patient!.full_name,
        }));
        setShowCheckInModal(true);
        await loadDashboard();
      }
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    } finally {
      setRegisterSaving(false);
    }
  };

  const handleCheckInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckInSaving(true);
    try {
      const res = await api.createReceptionCheckIn(facility.id, {
        ...checkInForm,
        service_track: 'medical',
        consultation_channel: 'physical',
        amount_due_kes: Number(checkInForm.amount_due_kes || 0),
        amount_paid_kes: Number(checkInForm.amount_paid_kes || 0),
      });
      emitAppToast(
        res.deduplicated
          ? 'Patient is already checked in for this appointment.'
          : `${res.checkin.patient_name} checked in and routed to ${res.checkin.operational_status}.`,
        'success'
      );
      setShowCheckInModal(false);
      await loadDashboard();
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    } finally {
      setCheckInSaving(false);
    }
  };

  const handleValidatePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentTarget) return;
    try {
      await api.validateReceptionPayment(facility.id, paymentTarget.id, {
        payment_method: payForm.payment_method,
        payment_reference: payForm.payment_reference,
        amount_paid_kes: payForm.amount_paid_kes ? Number(payForm.amount_paid_kes) : undefined,
        approve_waiver: payForm.approve_waiver,
        waiver_reason: payForm.waiver_reason,
      });
      emitAppToast('Payment / coverage validated.', 'success');
      setPaymentTarget(null);
      await loadDashboard();
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    }
  };

  const handleEmergencySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmergencySaving(true);
    try {
      await api.triggerEmergencyEscalation(facility.id, {
        patient_id: emergencyForm.patient_id || undefined,
        patient_name: emergencyForm.patient_name || 'Emergency Walk-In Patient',
        checkin_id: emergencyForm.checkin_id || undefined,
        emergency_reason: emergencyForm.emergency_reason,
        escalated_to_practitioner_id: emergencyForm.escalated_to_practitioner_id || undefined,
        actions_taken: emergencyForm.actions_taken,
      });
      emitAppToast('EMERGENCY ESCALATION TRIGGERED: Clinical response team notified. Registration/payment bypassed.', 'success');
      setShowEmergencyModal(false);
      await loadDashboard();
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    } finally {
      setEmergencySaving(false);
    }
  };

  const handleReconcile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.reconcileDuplicatePatients(facility.id, reconcileForm);
      emitAppToast('Duplicate records reconciled cleanly with audit log.', 'success');
      setShowReconcileModal(false);
      await loadDashboard();
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    }
  };

  const metricTiles = [
    { label: "Today's Appointments", value: metrics.todays_appointments ?? 0 },
    { label: 'Expected Arrivals', value: metrics.expected_arrivals ?? 0 },
    { label: 'Checked-In Active', value: metrics.checked_in_patients ?? 0 },
    { label: 'New Registrations', value: metrics.new_registrations_today ?? 0 },
    { label: 'Returning Patients', value: metrics.returning_patients ?? 0 },
    { label: 'Walk-In Patients', value: metrics.walk_in_patients ?? 0 },
    { label: 'Payment Pending', value: metrics.payment_pending ?? 0 },
    { label: 'Payment Cleared', value: metrics.payment_cleared ?? 0 },
    { label: 'Awaiting Triage', value: metrics.awaiting_triage ?? 0 },
    { label: 'Triage In Progress', value: metrics.triage_in_progress ?? 0 },
    { label: 'Triage Completed', value: metrics.triage_completed ?? 0 },
    { label: 'Awaiting Practitioner', value: metrics.awaiting_practitioner ?? 0 },
    { label: 'In Consultation', value: metrics.currently_consulting ?? 0 },
    { label: 'Completed', value: metrics.completed_consultations ?? 0 },
    { label: 'Rescheduled / Cancelled', value: `${metrics.rescheduled_appointments ?? 0} / ${metrics.cancelled_appointments ?? 0}` },
    { label: 'No-Shows', value: metrics.no_shows ?? 0 },
  ];

  return (
    <div className="space-y-5 text-xs">
      {/* Emergency Alert Banner (Minimal Instruction Only for Non-Clinical Receptionists) */}
      {emergencyBanner.length > 0 && (
        <div className="bg-rose-50 border-2 border-rose-500 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-rose-900">
            <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-sm">
                ACTIVE EMERGENCY ALERT ({emergencyBanner.length}) — Immediate clinical assistance required
              </p>
              <p className="text-[11px] text-rose-800 mt-0.5">
                {emergencyBanner.map((e) => e.patient_name).join(', ')} — Direct clinical team immediately. Do not hold at reception for registration or payment.
              </p>
            </div>
          </div>
          {onNavigateTab && (
            <button
              type="button"
              onClick={() => onNavigateTab('centre:triage')}
              className="px-3.5 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-bold whitespace-nowrap cursor-pointer"
            >
              Open Clinical Triage
            </button>
          )}
        </div>
      )}

      {/* Header Actions */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-700">
            Physical Medical Reception &amp; Patient Intake · {facility.name}
          </p>
          <h2 className="text-lg font-bold text-slate-900 mt-0.5">
            Unified Patient Identification, Check-In &amp; Operational Queues
          </h2>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Administrative intake and payment validation only. Emergency warning signs immediately override routine reception steps.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setEmergencyForm({
                patient_id: '',
                patient_name: '',
                checkin_id: '',
                emergency_reason: '',
                escalated_to_practitioner_id: '',
                actions_taken: 'Immediate clinical team escalation triggered at reception.',
              });
              setShowEmergencyModal(true);
            }}
            className="px-3.5 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Emergency Safety Override</span>
          </button>
          <button
            type="button"
            onClick={() => setShowRegisterModal(true)}
            className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Register Patient</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCheckInModal(true)}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Walk-In / Check-In</span>
          </button>
          {canReconcileDuplicates && (
            <button
              type="button"
              onClick={() => setShowReconcileModal(true)}
              className="px-3 py-2 border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-lg font-semibold cursor-pointer whitespace-nowrap"
            >
              Reconcile Duplicates
            </button>
          )}
          <button
            type="button"
            onClick={loadDashboard}
            className="px-3 py-2 border border-slate-200 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {/* Returning Patient Duplicate-Prevention Lookup */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <form onSubmit={handleSearchPatient} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search existing patient before registering (Patient ID, Phone +254..., Email, National ID, or Full Name)..."
              className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold cursor-pointer whitespace-nowrap"
          >
            {searching ? 'Searching...' : 'Find Existing Patient'}
          </button>
        </form>

        {searchMatches.length > 0 && (
          <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
            {searchMatches.map((m) => (
              <div key={m.patient.id} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/70">
                <div>
                  <p className="font-bold text-slate-900">
                    {m.patient.full_name} <span className="font-mono text-teal-700">({m.patient.patient_number})</span>
                  </p>
                  <p className="text-[11px] text-slate-600">
                    {m.patient.phone} · {m.patient.email || 'No email'} · DOB: {m.patient.date_of_birth || 'N/A'} · Match:{' '}
                    <span className="font-semibold text-emerald-700">{m.match_reasons.join(', ')}</span>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCheckInForm((prev) => ({
                        ...prev,
                        patient_id: m.patient.id,
                        patient_name: m.patient.full_name,
                        is_walk_in: true,
                      }));
                      setShowCheckInModal(true);
                    }}
                    className="px-2.5 py-1.5 bg-teal-700 text-white rounded-md font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Link &amp; Check In
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      api
                        .downloadAuthenticatedPdf(
                          `/api/centre/${encodeURIComponent(facility.id)}/exports/patient-registration/${encodeURIComponent(m.patient.id)}/pdf`,
                          `${m.patient.patient_number}-registration.pdf`
                        )
                        .catch((err) => emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error'))
                    }
                    className="px-2.5 py-1.5 border border-slate-300 bg-white text-slate-700 rounded-md font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" />
                    <span>Reg PDF</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 16 Operational Reception Dashboard Counters (§3.2) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
        {metricTiles.map((tile) => (
          <div key={tile.label} className="bg-white border border-slate-200 rounded-xl p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 truncate" title={tile.label}>
              {tile.label}
            </p>
            <p className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">{tile.value}</p>
          </div>
        ))}
      </div>

      {/* Today's Scheduled Physical Appointments Ready for Check-In */}
      {todayAppts.filter((a) => a.consultation_mode === 'physical' && !['checked_in', 'completed', 'cancelled', 'no_show'].includes(a.status)).length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 font-bold text-slate-900 flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-teal-700" />
            <span>Today&apos;s Expected Physical Arrivals</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[10px] uppercase text-slate-500 bg-slate-50">
                  <th className="py-2.5 px-4">Ref</th>
                  <th className="py-2.5 px-4">Patient</th>
                  <th className="py-2.5 px-4">Service &amp; Time</th>
                  <th className="py-2.5 px-4">Payment</th>
                  <th className="py-2.5 px-4 text-right">Intake Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {todayAppts
                  .filter((a) => a.consultation_mode === 'physical' && !['checked_in', 'completed', 'cancelled', 'no_show'].includes(a.status))
                  .map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono">{a.appointment_number}</td>
                      <td className="py-2.5 px-4">
                        <div className="font-bold text-slate-900">{a.customer_name}</div>
                        <div className="text-[11px] text-slate-500">{a.customer_phone}</div>
                      </td>
                      <td className="py-2.5 px-4">
                        <div>{a.service_name}</div>
                        <div className="text-[11px] text-slate-500">{a.scheduled_time}</div>
                      </td>
                      <td className="py-2.5 px-4 font-semibold uppercase text-[11px]">{a.payment_status}</td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const dupRes = await api.searchDuplicatePatients(facility.id, { phone: a.customer_phone, q: a.customer_name });
                              const foundPt = dupRes.matches?.[0]?.patient;
                              if (!foundPt) {
                                setRegForm((prev) => ({
                                  ...prev,
                                  full_name: a.customer_name || '',
                                  phone: a.customer_phone || '',
                                }));
                                setShowRegisterModal(true);
                                return;
                              }
                              setCheckInForm((prev) => ({
                                ...prev,
                                patient_id: foundPt.id,
                                patient_name: foundPt.full_name,
                                appointment_id: a.id,
                                is_walk_in: false,
                                requested_service: a.service_name || 'Physical Consultation',
                                preferred_practitioner_id: a.professional_id || '',
                                amount_due_kes: String(a.total_payable_kes || 0),
                                payment_method: a.payment_method || 'mpesa',
                              }));
                              setShowCheckInModal(true);
                            } catch (err: any) {
                              emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
                            }
                          }}
                          className="px-3 py-1.5 bg-teal-700 text-white rounded font-semibold cursor-pointer"
                        >
                          Check In Arrival
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Physical Medical Queue Table (Operational Status & Payment Validation) */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <span className="font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-4 h-4 text-teal-700" />
            <span>Physical Medical Reception &amp; Triage Status Queue ({checkins.length})</span>
          </span>
          <span className="text-[11px] text-slate-500">Operational status only · Clinical narratives hidden from reception</span>
        </div>

        {checkins.length === 0 ? (
          <div className="p-8 text-center text-slate-500">No physical medical check-ins recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase text-slate-500">
                  <th className="py-2.5 px-4">Patient &amp; Type</th>
                  <th className="py-2.5 px-4">Service &amp; Queue</th>
                  <th className="py-2.5 px-4">Payment / Coverage</th>
                  <th className="py-2.5 px-4">Operational Status</th>
                  <th className="py-2.5 px-4 text-right">Reception Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {checkins.map((c) => (
                  <tr key={c.id} className={c.emergency_override_active ? 'bg-rose-50/70' : 'hover:bg-slate-50'}>
                    <td className="py-2.5 px-4">
                      <div className="font-mono text-[10px] text-slate-500">{c.patient_number}</div>
                      <div className="font-bold text-slate-900">{c.patient_name}</div>
                      <div className="text-[10px] text-slate-500">
                        {c.is_walk_in ? 'Walk-In' : `Appt ${c.appointment_reference || ''}`} · {c.is_returning_patient ? 'Returning' : 'New Patient'}
                      </div>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-slate-800">{c.requested_service}</div>
                      <div className="text-[11px] text-slate-500 capitalize">{c.queue_type.replace(/_/g, ' ')}</div>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-slate-900">{c.payment_status}</div>
                      <div className="text-[10px] text-slate-500">
                        {c.payment_method.toUpperCase()} · KES {Number(c.amount_paid_kes || 0).toLocaleString()} / {Number(c.amount_due_kes || 0).toLocaleString()}
                      </div>
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded font-bold text-[10px] ${
                          c.operational_status === 'Emergency Escalation'
                            ? 'bg-rose-100 text-rose-800'
                            : c.operational_status === 'Completed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-800'
                        }`}
                      >
                        {c.operational_status}
                      </span>
                      {c.minimal_reception_instruction && (
                        <p className="text-[10px] font-bold text-rose-700 mt-0.5">{c.minimal_reception_instruction}</p>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                      {!['Paid', 'Corporate Sponsored', 'Prepaid', 'Waived / Approved Exemption'].includes(c.payment_status) && (
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentTarget(c);
                            setPayForm({
                              payment_method: c.payment_method,
                              payment_reference: c.payment_reference || '',
                              amount_paid_kes: String(c.amount_due_kes || ''),
                              approve_waiver: false,
                              waiver_reason: '',
                            });
                          }}
                          className="px-2.5 py-1 border border-slate-300 bg-white hover:bg-slate-100 rounded text-[11px] font-semibold cursor-pointer"
                        >
                          Validate Payment
                        </button>
                      )}
                      {!c.emergency_override_active && c.operational_status !== 'Completed' && (
                        <button
                          type="button"
                          onClick={() => {
                            setEmergencyForm({
                              patient_id: c.patient_id,
                              patient_name: c.patient_name,
                              checkin_id: c.id,
                              emergency_reason: '',
                              escalated_to_practitioner_id: '',
                              actions_taken: 'Emergency override activated at reception.',
                            });
                            setShowEmergencyModal(true);
                          }}
                          className="px-2.5 py-1 bg-rose-100 hover:bg-rose-200 text-rose-800 rounded text-[11px] font-bold cursor-pointer"
                        >
                          Emergency
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          api
                            .downloadAuthenticatedPdf(
                              `/api/centre/${encodeURIComponent(facility.id)}/exports/patient-registration/${encodeURIComponent(c.patient_id)}/pdf`,
                              `${c.patient_number}-registration.pdf`
                            )
                            .catch((err) => emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error'))
                        }
                        className="px-2 py-1 border border-slate-200 rounded text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <FileText className="w-3 h-3 inline mr-0.5" />
                        PDF
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL: UNIFIED PATIENT REGISTRATION (§2.1 - §2.4) */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 overflow-y-auto p-2 sm:p-4 flex items-start sm:items-center justify-center">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-3xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Unified Patient Registration</h3>
                <p className="text-[11px] text-slate-500">One longitudinal record across physical, video, phone &amp; chat consultations.</p>
              </div>
              <button type="button" onClick={() => setShowRegisterModal(false)} className="text-slate-500 font-semibold cursor-pointer">
                Close
              </button>
            </div>
            <form onSubmit={(e) => handleRegisterSubmit(e)} className="p-5 space-y-4">
              {dupConflict.length > 0 && (
                <div className="p-3 bg-amber-50 border border-amber-300 rounded-lg space-y-2">
                  <p className="font-bold text-amber-900">Possible Duplicate Patient Detected — Confirm Existing Identity to Link Instead:</p>
                  {dupConflict.map((m: any) => (
                    <div key={m.patient.id} className="flex flex-wrap items-center justify-between gap-2 bg-white p-2 rounded border border-amber-200">
                      <span>
                        <strong>{m.patient.full_name}</strong> ({m.patient.patient_number}) · {m.patient.phone}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => handleRegisterSubmit(e, m.patient.id)}
                        className="px-2.5 py-1 bg-teal-700 text-white rounded font-semibold cursor-pointer"
                      >
                        Link to Existing Patient
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Full Legal Name *</label>
                  <input required value={regForm.full_name} onChange={(e) => setRegForm({ ...regForm, full_name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Preferred Name</label>
                  <input value={regForm.preferred_name} onChange={(e) => setRegForm({ ...regForm, preferred_name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Primary Phone *</label>
                  <input required value={regForm.phone} onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })} placeholder="+2547..." className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Alternative Phone</label>
                  <input value={regForm.alternative_phone} onChange={(e) => setRegForm({ ...regForm, alternative_phone: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Email Address</label>
                  <input type="email" value={regForm.email} onChange={(e) => setRegForm({ ...regForm, email: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Date of Birth</label>
                  <input type="date" value={regForm.date_of_birth} onChange={(e) => setRegForm({ ...regForm, date_of_birth: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Sex</label>
                  <select value={regForm.gender} onChange={(e) => setRegForm({ ...regForm, gender: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other / Prefer not to state</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">National ID / Identification Doc</label>
                  <input value={regForm.national_id} onChange={(e) => setRegForm({ ...regForm, national_id: e.target.value })} placeholder="Optional ID / Passport" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">County</label>
                  <select value={regForm.county} onChange={(e) => setRegForm({ ...regForm, county: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    {KENYAN_COUNTIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Sub-County / Town &amp; Residence</label>
                  <input value={regForm.sub_county_or_town} onChange={(e) => setRegForm({ ...regForm, sub_county_or_town: e.target.value })} placeholder="Estate / Town" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
              </div>

              {/* Emergency Contact */}
              <div className="border-t border-slate-200 pt-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Emergency Contact Name</label>
                  <input value={regForm.emergency_contact_name} onChange={(e) => setRegForm({ ...regForm, emergency_contact_name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Relationship</label>
                  <input value={regForm.emergency_contact_relationship} onChange={(e) => setRegForm({ ...regForm, emergency_contact_relationship: e.target.value })} placeholder="Spouse / Parent / Sibling" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Emergency Phone</label>
                  <input value={regForm.emergency_contact_phone} onChange={(e) => setRegForm({ ...regForm, emergency_contact_phone: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
              </div>

              {/* Patient-Reported Medical Alerts (Explicitly Flagged Unverified) */}
              <div className="border-t border-slate-200 pt-3 space-y-2">
                <p className="font-bold text-slate-800">Patient-Reported Medical Information (Marked Unverified Until Clinically Confirmed)</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input value={regForm.known_allergies} onChange={(e) => setRegForm({ ...regForm, known_allergies: e.target.value })} placeholder="Known allergies (optional)" className="px-3 py-2 border border-slate-300 rounded-lg" />
                  <input value={regForm.existing_conditions} onChange={(e) => setRegForm({ ...regForm, existing_conditions: e.target.value })} placeholder="Existing conditions (optional)" className="px-3 py-2 border border-slate-300 rounded-lg" />
                  <input value={regForm.current_medication} onChange={(e) => setRegForm({ ...regForm, current_medication: e.target.value })} placeholder="Current medication (optional)" className="px-3 py-2 border border-slate-300 rounded-lg" />
                  <input value={regForm.relevant_medical_alerts} onChange={(e) => setRegForm({ ...regForm, relevant_medical_alerts: e.target.value })} placeholder="Medical alerts (optional)" className="px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
              </div>

              {/* Minor / Vulnerable Guardian Workflow (§2.3) */}
              <div className="border-t border-slate-200 pt-3 space-y-2">
                <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                  <input type="checkbox" checked={regForm.is_minor_or_vulnerable} onChange={(e) => setRegForm({ ...regForm, is_minor_or_vulnerable: e.target.checked })} />
                  <span>Minor or Vulnerable Patient Requiring Authorised Guardian / Representative</span>
                </label>
                {regForm.is_minor_or_vulnerable && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <input value={regForm.guardian_name} onChange={(e) => setRegForm({ ...regForm, guardian_name: e.target.value })} placeholder="Guardian Full Name *" required className="px-3 py-2 border border-slate-300 rounded-lg bg-white" />
                    <input value={regForm.guardian_phone} onChange={(e) => setRegForm({ ...regForm, guardian_phone: e.target.value })} placeholder="Guardian Phone *" required className="px-3 py-2 border border-slate-300 rounded-lg bg-white" />
                    <input value={regForm.guardian_relationship} onChange={(e) => setRegForm({ ...regForm, guardian_relationship: e.target.value })} placeholder="Relationship to Patient" className="px-3 py-2 border border-slate-300 rounded-lg bg-white" />
                    <label className="flex items-center gap-2 text-[11px] font-medium text-slate-700">
                      <input type="checkbox" checked={regForm.guardian_confidential_adolescent_mode} onChange={(e) => setRegForm({ ...regForm, guardian_confidential_adolescent_mode: e.target.checked })} />
                      <span>Restrict adolescent counselling/sensitive notes from guardian</span>
                    </label>
                  </div>
                )}
              </div>

              {/* Granular Consent Acknowledgements (§2.4) */}
              <div className="border-t border-slate-200 pt-3 space-y-1.5">
                <p className="font-bold text-slate-800">Specific Consent &amp; Privacy Acknowledgements (DPA 2019)</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                  {[
                    ['consent_registration', 'Patient registration consent'],
                    ['consent_personal_data', 'Processing of personal information'],
                    ['consent_consultation', 'Clinical consultation consent'],
                    ['consent_sharing', 'Relevant sharing with care professionals'],
                    ['consent_telehealth', 'Telehealth consultation consent'],
                    ['consent_communications', 'Communications & appointment reminders'],
                  ].map(([k, label]) => (
                    <label key={k} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={(regForm as any)[k]}
                        onChange={(e) => setRegForm({ ...regForm, [k]: e.target.checked })}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="sticky bottom-0 bg-white border-t pt-3 flex justify-end gap-2">
                <button type="button" onClick={() => setShowRegisterModal(false)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">Cancel</button>
                <button type="submit" disabled={registerSaving} className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg font-semibold cursor-pointer">
                  {registerSaving ? 'Saving...' : 'Complete Unified Registration'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PHYSICAL CHECK-IN */}
      {showCheckInModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 overflow-y-auto p-2 sm:p-4 flex items-start sm:items-center justify-center">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Physical Medical Consultation Check-In</h3>
              <button type="button" onClick={() => setShowCheckInModal(false)} className="text-slate-500 font-semibold cursor-pointer">Close</button>
            </div>
            <form onSubmit={handleCheckInSubmit} className="p-5 space-y-3">
              <div>
                <label className="block font-semibold mb-1">Patient ID / Record *</label>
                <input required value={checkInForm.patient_id} onChange={(e) => setCheckInForm({ ...checkInForm, patient_id: e.target.value })} placeholder="Select via Search above or enter Patient ID" className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Requested Service *</label>
                  <input required value={checkInForm.requested_service} onChange={(e) => setCheckInForm({ ...checkInForm, requested_service: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Preferred Practitioner (Optional)</label>
                  <select value={checkInForm.preferred_practitioner_id} onChange={(e) => setCheckInForm({ ...checkInForm, preferred_practitioner_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    <option value="">Any available medical practitioner</option>
                    {professionals.map((p) => <option key={p.id} value={p.id}>{p.full_name} ({p.category_name})</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Payment Method</label>
                  <select value={checkInForm.payment_method} onChange={(e) => setCheckInForm({ ...checkInForm, payment_method: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    <option value="mpesa">M-Pesa</option>
                    <option value="sasapay">SasaPay</option>
                    <option value="cash">Cash Receipt</option>
                    <option value="card">Card</option>
                    <option value="corporate_sponsorship">Corporate Sponsorship</option>
                    <option value="insurance_coverage">Insurance / Third-Party</option>
                    <option value="prepaid_package">Prepaid Package</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Fee Due (KES)</label>
                  <input type="number" min="0" value={checkInForm.amount_due_kes} onChange={(e) => setCheckInForm({ ...checkInForm, amount_due_kes: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Transaction / Receipt / Insurance Ref (Optional if Pending)</label>
                <input value={checkInForm.payment_reference} onChange={(e) => setCheckInForm({ ...checkInForm, payment_reference: e.target.value })} placeholder="Authoritative ref" className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              </div>
              <div className="sticky bottom-0 bg-white border-t pt-3 flex justify-end gap-2">
                <button type="button" onClick={() => setShowCheckInModal(false)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">Cancel</button>
                <button type="submit" disabled={checkInSaving} className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg font-semibold cursor-pointer">
                  {checkInSaving ? 'Routing...' : 'Check In → Medical Triage'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: AUTHORITATIVE PAYMENT VALIDATION (§8) */}
      {paymentTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 overflow-y-auto p-2 sm:p-4 flex items-start sm:items-center justify-center">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-teal-700" />
                <span>Validate Payment · {paymentTarget.patient_name}</span>
              </h3>
              <button type="button" onClick={() => setPaymentTarget(null)} className="text-slate-500 font-semibold cursor-pointer">Close</button>
            </div>
            <form onSubmit={handleValidatePayment} className="space-y-3">
              <p className="text-[11px] text-slate-600 bg-slate-50 p-2.5 rounded border border-slate-200">
                M-Pesa and SasaPay references are verified strictly against gateway transaction records. Receptionists cannot manually mark unverified digital payments as Paid.
              </p>
              <div>
                <label className="block font-semibold mb-1">Method / Coverage</label>
                <select value={payForm.payment_method} onChange={(e) => setPayForm({ ...payForm, payment_method: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="mpesa">M-Pesa (Gateway Ref Required)</option>
                  <option value="sasapay">SasaPay (Gateway Ref Required)</option>
                  <option value="cash">Cash Receipt</option>
                  <option value="corporate_sponsorship">Corporate Sponsorship</option>
                  <option value="insurance_coverage">Insurance Coverage</option>
                  <option value="prepaid_package">Prepaid Package</option>
                  {canApproveWaiver && <option value="approved_exemption">Manager Approved Exemption / Waiver</option>}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Reference / Receipt / Voucher Number</label>
                <input value={payForm.payment_reference} onChange={(e) => setPayForm({ ...payForm, payment_reference: e.target.value })} placeholder="e.g. RCP-2026-001 / Gateway Tx Ref" className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              </div>
              {payForm.payment_method === 'cash' && (
                <div>
                  <label className="block font-semibold mb-1">Cash Amount Collected (KES)</label>
                  <input type="number" min="0" value={payForm.amount_paid_kes} onChange={(e) => setPayForm({ ...payForm, amount_paid_kes: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPaymentTarget(null)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer">Verify &amp; Record</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: MANDATORY EMERGENCY SAFETY OVERRIDE (§4.4) */}
      {showEmergencyModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 overflow-y-auto p-2 sm:p-4 flex items-start sm:items-center justify-center">
          <div className="bg-white border-2 border-rose-500 rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-rose-200 pb-3">
              <h3 className="text-base font-bold text-rose-800 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5" />
                <span>Immediate Emergency Clinical Escalation Bypass</span>
              </h3>
              <button type="button" onClick={() => setShowEmergencyModal(false)} className="text-slate-500 font-semibold cursor-pointer">Close</button>
            </div>
            <p className="text-[11px] bg-rose-50 p-2.5 rounded border border-rose-200 text-rose-900">
              Patient safety overrides routine registration, payment, insurance authorisation, and waiting queues.
            </p>
            <form onSubmit={handleEmergencySubmit} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">Patient Name (or Emergency Identifier) *</label>
                <input required value={emergencyForm.patient_name} onChange={(e) => setEmergencyForm({ ...emergencyForm, patient_name: e.target.value })} placeholder="Patient name or Walk-In Emergency" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Emergency Warning Signs / Reason *</label>
                <textarea required rows={2} value={emergencyForm.emergency_reason} onChange={(e) => setEmergencyForm({ ...emergencyForm, emergency_reason: e.target.value })} placeholder="e.g. Severe breathing difficulty, chest pain, active bleeding, altered consciousness..." className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Immediate Responsible Clinician (Optional)</label>
                <select value={emergencyForm.escalated_to_practitioner_id} onChange={(e) => setEmergencyForm({ ...emergencyForm, escalated_to_practitioner_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="">Alert All Clinical &amp; Triage Team Members</option>
                  {professionals.map((p) => <option key={p.id} value={p.id}>{p.full_name} ({p.category_name})</option>)}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowEmergencyModal(false)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">Cancel</button>
                <button type="submit" disabled={emergencySaving} className="px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-bold cursor-pointer">
                  {emergencySaving ? 'Escalating...' : 'Activate Emergency Bypass Now'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CONTROLLED DUPLICATE PATIENT RECONCILIATION (§2.2) */}
      {showReconcileModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 overflow-y-auto p-2 sm:p-4 flex items-start sm:items-center justify-center">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Controlled Duplicate Record Reconciliation</h3>
              <button type="button" onClick={() => setShowReconcileModal(false)} className="text-slate-500 font-semibold cursor-pointer">Close</button>
            </div>
            <form onSubmit={handleReconcile} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">Primary Retained Patient ID *</label>
                <input required value={reconcileForm.primary_patient_id} onChange={(e) => setReconcileForm({ ...reconcileForm, primary_patient_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Duplicate Patient ID to Reconcile *</label>
                <input required value={reconcileForm.duplicate_patient_id} onChange={(e) => setReconcileForm({ ...reconcileForm, duplicate_patient_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Audit Reconciliation Reason *</label>
                <input required value={reconcileForm.reason} onChange={(e) => setReconcileForm({ ...reconcileForm, reason: e.target.value })} placeholder="Confirmed identity match across check-ins" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowReconcileModal(false)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer">Reconcile &amp; Audit</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
