import React, { useState, useEffect } from 'react';
import {
  Stethoscope,
  MessageSquare,
  Phone,
  Video,
  Calendar,
  Clock,
  ShieldCheck,
  Send,
  Star,
  CheckCircle2,
  AlertCircle,
  FileText,
  X,
  CreditCard,
  Briefcase,
  Building2,
  MapPin,
  Search,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import {
  CustomerProfile,
  UserSession,
  ProfessionalProfile,
  ProfessionalService,
  ProfessionalCategory,
  ConsultationAppointment,
  ConsultationSessionRecord,
  ConsultationMessageRecord,
  ConsultationMode,
  CorporateEligibilityCheckResult,
} from '../../types';
import { api } from '../../services/api';

interface EnrichedPublicProfessional extends ProfessionalProfile {
  facility_county: string;
  facility_address: string;
  facility_consultation_config?: {
    physical_enabled: boolean;
    phone_enabled: boolean;
    video_enabled: boolean;
    chat_enabled: boolean;
  };
  services: ProfessionalService[];
}

interface CustomerConsultationViewProps {
  customer: CustomerProfile | null;
  currentUser: UserSession;
  onNavigate: (tabId: string) => void;
  initialView?: 'directory' | 'sessions';
  initialFacilityId?: string;
}

const MODE_LABELS: Record<ConsultationMode, string> = {
  physical: 'In-Person Visit',
  phone: 'Phone Consultation',
  video: 'Video Call',
  chat: 'Secure Chat',
};

export const CustomerConsultationView: React.FC<CustomerConsultationViewProps> = ({
  customer,
  currentUser,
  onNavigate,
  initialView = 'directory',
  initialFacilityId,
}) => {
  const [viewMode, setViewMode] = useState<'directory' | 'sessions'>(initialView);
  const [categories, setCategories] = useState<ProfessionalCategory[]>([]);
  const [professionals, setProfessionals] = useState<EnrichedPublicProfessional[]>([]);
  const [appointments, setAppointments] = useState<ConsultationAppointment[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [selectedModeFilter, setSelectedModeFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [facilityFilter, setFacilityFilter] = useState<string>(initialFacilityId || 'all');

  // Booking Modal State
  const [activeBookingProf, setActiveBookingProf] = useState<EnrichedPublicProfessional | null>(null);
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [bookingMode, setBookingMode] = useState<ConsultationMode>('video');
  const [bookingDate, setBookingDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [availableSlots, setAvailableSlots] = useState<
    Array<{ time: string; duration_minutes: number; available: boolean; allowed_modes: ConsultationMode[]; consultation_room?: string }>
  >([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [bookingTime, setBookingTime] = useState<string>('');
  const [reasonNotes, setReasonNotes] = useState('');

  // Booking Payment State
  const [billingOption, setBillingOption] = useState<'personal' | 'corporate'>('personal');
  const [personalChannel, setPersonalChannel] = useState<'personal_mpesa' | 'personal_dtb'>('personal_mpesa');
  const [payNow, setPayNow] = useState<boolean>(true);
  const [paymentRefInput, setPaymentRefInput] = useState<string>(customer?.phone || currentUser.phone || '');
  const [corpPhone, setCorpPhone] = useState<string>(customer?.phone || currentUser.phone || '');
  const [corpEmail, setCorpEmail] = useState<string>(customer?.email || currentUser.email || '');
  const [corpChecking, setCorpChecking] = useState(false);
  const [corpEligibility, setCorpEligibility] = useState<CorporateEligibilityCheckResult | null>(null);
  const [copayRefInput, setCopayRefInput] = useState('');
  const [isBooking, setIsBooking] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingNotice, setBookingNotice] = useState<string | null>(null);

  // Active Consultation Room State
  const [activeAppt, setActiveAppt] = useState<ConsultationAppointment | null>(null);
  const [activeSession, setActiveSession] = useState<ConsultationSessionRecord | null>(null);
  const [sessionMessages, setSessionMessages] = useState<ConsultationMessageRecord[]>([]);
  const [loadingSession, setLoadingSession] = useState(false);
  const [chatMessage, setChatMessage] = useState('');
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const [phoneCallResult, setPhoneCallResult] = useState<string | null>(null);
  const [pendingPayTarget, setPendingPayTarget] = useState<ConsultationAppointment | null>(null);
  const [pendingPayRef, setPendingPayRef] = useState<string>('');
  const [payingPending, setPayingPending] = useState(false);

  useEffect(() => {
    setViewMode(initialView);
  }, [initialView]);

  useEffect(() => {
    if (initialFacilityId) {
      setFacilityFilter(initialFacilityId);
    }
  }, [initialFacilityId]);

  useEffect(() => {
    loadInitialData();
  }, [currentUser.id]);

  const loadInitialData = async () => {
    setLoading(true);
    try {
      const [catRes, profRes, apptRes] = await Promise.all([
        api.getPublicFacilityCategories().catch(() => ({ professional_categories: [] })),
        api.getPublicVerifiedProfessionals().catch(() => ({ professionals: [] })),
        api.getConsultationAppointments(currentUser.id).catch(() => ({ appointments: [] })),
      ]);
      setCategories(catRes.professional_categories || []);
      setProfessionals((profRes.professionals || []) as EnrichedPublicProfessional[]);
      setAppointments(apptRes.appointments || []);
    } catch (err) {
      console.error('Failed to load consultation directory:', err);
    } finally {
      setLoading(false);
    }
  };

  const getEnabledModesForProf = (prof: EnrichedPublicProfessional): ConsultationMode[] => {
    const fac = prof.facility_consultation_config;
    const modes: ConsultationMode[] = [];
    if (prof.physical_enabled && (fac ? fac.physical_enabled : true)) modes.push('physical');
    if (prof.phone_enabled && (fac ? fac.phone_enabled : true)) modes.push('phone');
    if (prof.video_enabled && (fac ? fac.video_enabled : true)) modes.push('video');
    if (prof.chat_enabled && (fac ? fac.chat_enabled : true)) modes.push('chat');
    return modes;
  };

  const openBookingModal = (prof: EnrichedPublicProfessional) => {
    const enabledModes = getEnabledModesForProf(prof);
    const initialMode = enabledModes[0] || 'video';
    const defaultService = prof.services?.[0]?.id || '';
    setActiveBookingProf(prof);
    setSelectedServiceId(defaultService);
    setBookingMode(initialMode);
    setBookingError(null);
    setCorpEligibility(null);
    setCopayRefInput('');
    setReasonNotes('');
    setPaymentRefInput(customer?.phone || currentUser.phone || '');
    setBookingTime('');
    loadSlotsForProf(prof.id, bookingDate, initialMode);
  };

  const loadSlotsForProf = async (profId: string, date: string, mode: ConsultationMode) => {
    setLoadingSlots(true);
    try {
      const res = await api.getProfessionalAvailableSlots(profId, date, mode);
      const slots = res.slots || [];
      setAvailableSlots(slots);
      const firstOpen = slots.find((s) => s.available);
      setBookingTime(firstOpen ? firstOpen.time : '');
    } catch (err) {
      console.error('Failed to fetch slots:', err);
      setAvailableSlots([]);
      setBookingTime('');
    } finally {
      setLoadingSlots(false);
    }
  };

  useEffect(() => {
    if (activeBookingProf && bookingDate) {
      loadSlotsForProf(activeBookingProf.id, bookingDate, bookingMode);
    }
  }, [bookingDate, bookingMode]);

  const selectedService = activeBookingProf?.services?.find((s) => s.id === selectedServiceId);
  const currentFeeKes = selectedService
    ? selectedService.fee_kes
    : activeBookingProf?.consultation_fee_kes || 0;

  const handleVerifyCorporate = async () => {
    if (!activeBookingProf) return;
    if (!corpPhone.trim() && !corpEmail.trim()) {
      setBookingError('Enter your corporate phone number or work email to check whitelist coverage.');
      return;
    }
    setCorpChecking(true);
    setBookingError(null);
    try {
      const res = await api.verifyCorporateEligibility({
        facility_id: activeBookingProf.facility_id,
        service_category: 'consultations',
        gross_amount_kes: currentFeeKes,
        phone: corpPhone.trim() || undefined,
        email: corpEmail.trim() || undefined,
      });
      setCorpEligibility(res);
    } catch (err: any) {
      setBookingError(err.message || 'Corporate eligibility verification failed.');
      setCorpEligibility(null);
    } finally {
      setCorpChecking(false);
    }
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBookingProf) return;
    if (!bookingTime) {
      setBookingError('Please select an available time slot for this practitioner.');
      return;
    }

    if (billingOption === 'corporate') {
      if (!corpEligibility?.eligible) {
        setBookingError(
          corpEligibility?.reason_message ||
            'Please verify corporate eligibility or switch to personal payment.'
        );
        return;
      }
      if (corpEligibility.customer_copay_kes > 0 && payNow && !copayRefInput.trim()) {
        setBookingError(
          `Corporate covers KES ${corpEligibility.corporate_share_kes.toLocaleString()}. Enter a payment reference for your KES ${corpEligibility.customer_copay_kes.toLocaleString()} co-pay.`
        );
        return;
      }
    } else if (payNow && !paymentRefInput.trim()) {
      setBookingError('Enter an M-Pesa phone/receipt or DTB Bank reference, or choose Pay Later.');
      return;
    }

    setIsBooking(true);
    setBookingError(null);
    try {
      const payload: any = {
        facility_id: activeBookingProf.facility_id,
        professional_id: activeBookingProf.id,
        service_id: selectedServiceId || undefined,
        consultation_mode: bookingMode,
        scheduled_date: bookingDate,
        scheduled_time: bookingTime,
        reason_notes: reasonNotes.trim() || 'Routine clinical consultation',
        customer_id: currentUser.id,
        customer_name: customer?.full_name || currentUser.name,
        customer_phone: customer?.phone || currentUser.phone || '+254 700 000 000',
        customer_email: customer?.email || currentUser.email,
      };

      if (billingOption === 'corporate' && corpEligibility?.eligible) {
        payload.payment_method = corpEligibility.customer_copay_kes > 0 ? 'corporate_split' : 'corporate';
        payload.corporate_phone = corpPhone.trim() || undefined;
        payload.corporate_email = corpEmail.trim() || undefined;
        payload.corporate_client_id = corpEligibility.corporate_client_id;
        payload.pay_now = corpEligibility.customer_copay_kes === 0 ? true : payNow;
        payload.payment_reference =
          corpEligibility.customer_copay_kes > 0 ? copayRefInput.trim() || undefined : undefined;
      } else {
        payload.payment_method = personalChannel;
        payload.pay_now = payNow;
        payload.payment_reference = payNow
          ? personalChannel === 'personal_dtb'
            ? `DTB-${paymentRefInput.trim()}`
            : `MPESA-${paymentRefInput.trim()}`
          : undefined;
      }

      const res = await api.bookConsultationAppointment(payload, currentUser.id);
      setAppointments((prev) => [res.appointment, ...prev]);
      setActiveBookingProf(null);
      setBookingNotice(
        `Appointment ${res.appointment.appointment_number} (${res.appointment.status.replace('_', ' ').toUpperCase()}) scheduled with ${res.appointment.professional_name} on ${res.appointment.scheduled_date} at ${res.appointment.scheduled_time}.`
      );
      setViewMode('sessions');
    } catch (err: any) {
      setBookingError(err.message || 'Unable to book consultation slot.');
    } finally {
      setIsBooking(false);
    }
  };

  const openConsultationRoom = async (appt: ConsultationAppointment) => {
    setActiveAppt(appt);
    setPhoneCallResult(null);
    setLoadingSession(true);
    try {
      const res = await api.getConsultationSession(appt.id, currentUser.id);
      setActiveAppt(res.appointment);
      setActiveSession(res.session);
      setSessionMessages(res.messages || []);
    } catch (err: any) {
      console.error('Failed to open session room:', err);
    } finally {
      setLoadingSession(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAppt || !chatMessage.trim()) return;
    setIsSendingMessage(true);
    try {
      const res = await api.sendConsultationMessage(activeAppt.id, chatMessage.trim(), currentUser.id);
      setSessionMessages((prev) => [...prev, res.message]);
      setChatMessage('');
    } catch (err: any) {
      alert(err.message || 'Failed to send message');
    } finally {
      setIsSendingMessage(false);
    }
  };

  const handleTriggerPhoneCall = async (appt: ConsultationAppointment) => {
    try {
      const res = await api.triggerConsultationPhoneCall(appt.id, currentUser.id);
      setPhoneCallResult(res.message || 'Phone call initiated via RP Digital Telephony.');
      setActiveAppt(res.appointment);
      setAppointments((prev) => prev.map((a) => (a.id === appt.id ? res.appointment : a)));
    } catch (err: any) {
      setPhoneCallResult(err.message || 'Failed to initiate telephony call.');
    }
  };

  const handlePayPendingAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingPayTarget || !pendingPayRef.trim()) return;
    setPayingPending(true);
    try {
      const res = await api.payConsultationAppointment(
        pendingPayTarget.id,
        { payment_reference: pendingPayRef.trim(), payment_method: 'personal_mpesa' },
        currentUser.id
      );
      setAppointments((prev) => prev.map((a) => (a.id === res.appointment.id ? res.appointment : a)));
      setPendingPayTarget(null);
      setPendingPayRef('');
      setBookingNotice(`Payment confirmed for ${res.appointment.appointment_number}. Status is now CONFIRMED.`);
    } catch (err: any) {
      alert(err.message || 'Payment confirmation failed.');
    } finally {
      setPayingPending(false);
    }
  };

  const handleCancelAppointment = async (appt: ConsultationAppointment) => {
    try {
      const res = await api.updateConsultationStatus(
        appt.id,
        { status: 'cancelled', cancellation_reason: 'Cancelled by customer from portal' },
        currentUser.id
      );
      setAppointments((prev) => prev.map((a) => (a.id === appt.id ? res.appointment : a)));
    } catch (err: any) {
      alert(err.message || 'Could not cancel appointment.');
    }
  };

  const filteredProfessionals = professionals.filter((p) => {
    if (selectedCategoryId !== 'all' && p.category_id !== selectedCategoryId) return false;
    if (facilityFilter !== 'all' && p.facility_id !== facilityFilter) return false;
    if (selectedModeFilter !== 'all') {
      const enabled = getEnabledModesForProf(p);
      if (!enabled.includes(selectedModeFilter as ConsultationMode)) return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        p.full_name.toLowerCase().includes(q) ||
        p.category_name.toLowerCase().includes(q) ||
        p.facility_name.toLowerCase().includes(q) ||
        p.specializations.some((s) => s.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const uniqueFacilities = Array.from(
    new Map(professionals.map((p) => [p.facility_id, { id: p.facility_id, name: p.facility_name }])).values()
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Stethoscope className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>Licensed Healthcare Professionals &amp; Consultations</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Discover SuperAdmin-verified practitioners across registered Professional Centres and book in-person, phone, video, or chat consultations.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('directory')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'directory' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Verified Directory ({professionals.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('sessions')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'sessions' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              My Consultations ({appointments.length})
            </button>
          </div>
          <button
            type="button"
            onClick={loadInitialData}
            className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            title="Refresh directory & sessions"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 5-Stage Customer Consultation Journey Strip */}
      <div className="bg-white rounded-xl border border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        {[
          { step: '1. Discover', desc: 'Find verified practitioners across centres', active: viewMode === 'directory' && !activeBookingProf },
          { step: '2. Book', desc: 'Pick channel & available time slot', active: Boolean(activeBookingProf) },
          { step: '3. Consult', desc: 'Phone, Video, Chat or In-Person', active: Boolean(activeAppt && activeAppt.status !== 'completed') },
          { step: '4. Pay', desc: 'M-Pesa, DTB Bank or Corporate cover', active: viewMode === 'sessions' && appointments.some((a) => a.status === 'pending_payment') },
          { step: '5. Follow Up', desc: 'Review clinical summary & rebook', active: viewMode === 'sessions' && appointments.some((a) => a.status === 'completed' || Boolean(a.follow_up_date)) },
        ].map((stage, idx, arr) => (
          <React.Fragment key={stage.step}>
            <div className={`flex items-center gap-2 ${stage.active ? 'text-emerald-700 font-bold' : 'text-slate-600'}`}>
              <span className={`w-2 h-2 rounded-full ${stage.active ? 'bg-emerald-600' : 'bg-slate-300'}`} />
              <span>{stage.step}</span>
              <span className="hidden xl:inline text-[11px] font-normal text-slate-400">· {stage.desc}</span>
            </div>
            {idx < arr.length - 1 && <span className="text-slate-300 hidden sm:inline">/</span>}
          </React.Fragment>
        ))}
      </div>

      {bookingNotice && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-950 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-medium">{bookingNotice}</span>
          </div>
          <button onClick={() => setBookingNotice(null)} className="text-emerald-700 hover:text-emerald-950 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {viewMode === 'directory' ? (
        <>
          {/* Filter Controls */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search practitioner, specialty, centre..."
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:border-emerald-600"
                />
              </div>

              <select
                value={facilityFilter}
                onChange={(e) => setFacilityFilter(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white text-slate-800"
              >
                <option value="all">All Professional Centres ({uniqueFacilities.length})</option>
                {uniqueFacilities.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>

              <select
                value={selectedModeFilter}
                onChange={(e) => setSelectedModeFilter(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white text-slate-800"
              >
                <option value="all">All Consultation Modes</option>
                <option value="physical">Physical (In-Person)</option>
                <option value="phone">Phone Call</option>
                <option value="video">Video Consultation</option>
                <option value="chat">Secure Chat</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => setSelectedCategoryId('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategoryId === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                All Categories
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedCategoryId === cat.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          {/* Practitioners Grid */}
          {loading ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-xs text-slate-500">
              Loading verified healthcare practitioners...
            </div>
          ) : filteredProfessionals.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-2">
              <Stethoscope className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-semibold text-slate-900">
                No verified professionals match your current filter
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Only SuperAdmin-verified healthcare practitioners from approved Professional Centres appear here. Adjust filters or check back once centres complete credential review.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredProfessionals.map((prof) => {
                const enabledModes = getEnabledModesForProf(prof);
                return (
                  <div
                    key={prof.id}
                    className="bg-white rounded-xl border border-slate-200 hover:border-slate-300 p-5 flex flex-col justify-between space-y-4 transition-colors"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900 truncate">{prof.full_name}</h3>
                          <div className="text-xs text-slate-600 flex items-center gap-1.5 flex-wrap mt-0.5">
                            <span className="font-semibold text-emerald-700">{prof.category_name}</span>
                            <span aria-hidden="true">·</span>
                            <span>{prof.years_experience} yrs exp</span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-bold text-slate-900 tabular-nums">
                            KES {(prof.consultation_fee_kes || 0).toLocaleString()}
                          </div>
                          <div className="text-[11px] text-emerald-700 font-semibold flex items-center justify-end gap-1 mt-0.5">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Verified</span>
                          </div>
                        </div>
                      </div>

                      <div className="text-xs text-slate-600 space-y-1">
                        <div className="flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate font-medium text-slate-800">{prof.facility_name}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-slate-500">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">
                            {prof.facility_address ? `${prof.facility_address}, ` : ''}
                            {prof.facility_county}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {prof.licensing_body} · Reg: {prof.registration_number}
                        </div>
                      </div>

                      {prof.bio && <p className="text-xs text-slate-600 line-clamp-2">{prof.bio}</p>}

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                        <div className="flex items-center gap-2">
                          <span>Channels:</span>
                          <span className="font-medium text-slate-700">
                            {enabledModes.map((m) => m.charAt(0).toUpperCase() + m.slice(1)).join(' · ')}
                          </span>
                        </div>
                        {typeof prof.rating === 'number' && (
                          <span className="flex items-center gap-1 font-semibold text-amber-600 tabular-nums">
                            <Star className="w-3 h-3 fill-amber-500" />
                            {prof.rating}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openBookingModal(prof)}
                      disabled={enabledModes.length === 0}
                      className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-500 text-white font-semibold rounded-lg text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Book Consultation</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* MY CONSULTATIONS & ACTIVE SESSIONS VIEW */
        <div className="space-y-4">
          {appointments.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3">
              <Calendar className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-semibold text-slate-900">No consultations booked yet</div>
              <p className="text-xs text-slate-500">
                Browse verified healthcare professionals to schedule an in-person, phone, video, or chat consultation.
              </p>
              <button
                type="button"
                onClick={() => setViewMode('directory')}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                Find a Professional
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {appointments.map((appt) => (
                <div
                  key={appt.id}
                  className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-slate-900">{appt.appointment_number}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-bold text-slate-900">{appt.professional_name}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-600">{appt.professional_category}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-semibold uppercase text-[11px] ${
                          appt.status === 'completed'
                            ? 'text-emerald-700'
                            : appt.status === 'pending_payment'
                            ? 'text-amber-700'
                            : appt.status === 'cancelled'
                            ? 'text-rose-700'
                            : 'text-blue-700'
                        }`}
                      >
                        {appt.status.replace('_', ' ')}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 flex flex-wrap items-center gap-3">
                      <span className="flex items-center gap-1 font-medium text-slate-800">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        {appt.scheduled_date} at {appt.scheduled_time} ({appt.duration_minutes} min)
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium uppercase text-slate-700">
                        {MODE_LABELS[appt.consultation_mode]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{appt.facility_name}</span>
                    </div>

                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-3 tabular-nums">
                      <span>
                        Fee: <strong className="text-slate-800">KES {appt.fee_kes.toLocaleString()}</strong>
                      </span>
                      {appt.corporate_client_name && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-700 font-medium">
                            Corporate ({appt.corporate_client_name}): Covered KES{' '}
                            {appt.corporate_covered_kes.toLocaleString()} / Co-pay KES{' '}
                            {appt.customer_copay_kes.toLocaleString()}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>Payment: {appt.payment_status.replace('_', ' ')}</span>
                    </div>

                    {appt.customer_summary && (
                      <div className="mt-2 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-950 space-y-1">
                        <div className="font-bold">Post-Consultation Clinical Summary</div>
                        <p>{appt.customer_summary}</p>
                        {appt.follow_up_date && (
                          <div className="text-[11px] font-semibold">
                            Follow-up Date: {appt.follow_up_date} {appt.follow_up_notes ? `— ${appt.follow_up_notes}` : ''}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {appt.status === 'pending_payment' && (
                      <button
                        type="button"
                        onClick={() => {
                          setPendingPayTarget(appt);
                          setPendingPayRef(`MPESA-${Date.now().toString().slice(-6)}`);
                        }}
                        className="px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>Pay KES {(appt.customer_copay_kes || appt.fee_kes).toLocaleString()}</span>
                      </button>
                    )}

                    {!['cancelled', 'no_show'].includes(appt.status) && (
                      <button
                        type="button"
                        onClick={() => openConsultationRoom(appt)}
                        className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {appt.status === 'completed' ? 'View Summary & Chat' : 'Open Consultation Room'}
                      </button>
                    )}

                    {appt.status === 'completed' && (() => {
                      const matchedProf = professionals.find((p) => p.id === appt.professional_id);
                      if (!matchedProf) return null;
                      return (
                        <button
                          type="button"
                          onClick={() => openBookingModal(matchedProf)}
                          className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                          <span>Book Follow-Up</span>
                        </button>
                      );
                    })()}

                    {['pending_payment', 'confirmed', 'awaiting_consultation'].includes(appt.status) && (
                      <button
                        type="button"
                        onClick={() => handleCancelAppointment(appt)}
                        className="px-3 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* BOOKING MODAL */}
      {activeBookingProf && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-xl border border-slate-200 max-w-xl w-full p-6 space-y-4 shadow-xl my-8">
            <div className="flex items-start justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-base font-bold text-slate-900">Book Consultation</h3>
                <p className="text-xs text-slate-500">
                  {activeBookingProf.full_name} · {activeBookingProf.category_name} · {activeBookingProf.facility_name}
                </p>
              </div>
              <button
                onClick={() => setActiveBookingProf(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmBooking} className="space-y-4">
              {/* Service selector if facility configured multiple services */}
              {activeBookingProf.services && activeBookingProf.services.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Consultation Service</label>
                  <select
                    value={selectedServiceId}
                    onChange={(e) => {
                      setSelectedServiceId(e.target.value);
                      setCorpEligibility(null);
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                  >
                    {activeBookingProf.services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.duration_minutes} min) — KES {s.fee_kes.toLocaleString()}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Mode Selector */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Consultation Channel</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {getEnabledModesForProf(activeBookingProf).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setBookingMode(m)}
                      className={`p-2 rounded-lg border text-xs font-semibold cursor-pointer flex items-center justify-center gap-1.5 ${
                        bookingMode === m
                          ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {m === 'physical' && <Building2 className="w-3.5 h-3.5" />}
                      {m === 'phone' && <Phone className="w-3.5 h-3.5" />}
                      {m === 'video' && <Video className="w-3.5 h-3.5" />}
                      {m === 'chat' && <MessageSquare className="w-3.5 h-3.5" />}
                      <span className="capitalize">{m}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Date & Available Slots */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Preferred Date</label>
                  <input
                    type="date"
                    value={bookingDate}
                    min={new Date().toISOString().slice(0, 10)}
                    onChange={(e) => setBookingDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Available Time Slots {loadingSlots && '(Loading...)'}
                  </label>
                  <select
                    value={bookingTime}
                    onChange={(e) => setBookingTime(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white tabular-nums"
                    required
                  >
                    {availableSlots.length === 0 ? (
                      <option value="">No configured slots on this date</option>
                    ) : (
                      availableSlots.map((slot) => (
                        <option key={slot.time} value={slot.time} disabled={!slot.available}>
                          {slot.time} ({slot.duration_minutes}m) {!slot.available ? '— Booked' : ''}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Reason for Consultation / Symptoms
                </label>
                <textarea
                  rows={2}
                  value={reasonNotes}
                  onChange={(e) => setReasonNotes(e.target.value)}
                  placeholder="Describe your symptoms or consultation request..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:border-emerald-600"
                  required
                />
              </div>

              {/* Payment Switch: Personal vs Corporate */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">Consultation Fee</span>
                  <span className="text-sm font-bold text-slate-900 tabular-nums">
                    KES {currentFeeKes.toLocaleString()}
                  </span>
                </div>

                <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setBillingOption('personal');
                      setBookingError(null);
                    }}
                    className={`flex-1 py-1.5 px-2 text-xs font-semibold rounded-md cursor-pointer ${
                      billingOption === 'personal' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                    }`}
                  >
                    Personal Payment
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBillingOption('corporate');
                      setBookingError(null);
                    }}
                    className={`flex-1 py-1.5 px-2 text-xs font-semibold rounded-md cursor-pointer flex items-center justify-center gap-1.5 ${
                      billingOption === 'corporate' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                    }`}
                  >
                    <Briefcase className="w-3.5 h-3.5" />
                    <span>Corporate Billing</span>
                  </button>
                </div>

                {billingOption === 'personal' ? (
                  <div className="space-y-2.5 text-xs">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPersonalChannel('personal_mpesa')}
                        className={`py-2 px-3 rounded-lg border font-semibold cursor-pointer ${
                          personalChannel === 'personal_mpesa'
                            ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                            : 'bg-white border-slate-200 text-slate-600'
                        }`}
                      >
                        M-Pesa Paybill (756756)
                      </button>
                      <button
                        type="button"
                        onClick={() => setPersonalChannel('personal_dtb')}
                        className={`py-2 px-3 rounded-lg border font-semibold cursor-pointer ${
                          personalChannel === 'personal_dtb'
                            ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                            : 'bg-white border-slate-200 text-slate-600'
                        }`}
                      >
                        DTB Bank (0982834001)
                      </button>
                    </div>

                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={payNow}
                        onChange={(e) => setPayNow(e.target.checked)}
                      />
                      <span>Confirm payment immediately (uncheck to reserve as Pending Payment)</span>
                    </label>

                    {payNow && (
                      <input
                        type="text"
                        value={paymentRefInput}
                        onChange={(e) => setPaymentRefInput(e.target.value)}
                        placeholder={
                          personalChannel === 'personal_mpesa'
                            ? 'M-Pesa Phone or Receipt Code'
                            : 'DTB Bank Transfer Reference'
                        }
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                        required
                      />
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={corpPhone}
                        onChange={(e) => {
                          setCorpPhone(e.target.value);
                          setCorpEligibility(null);
                        }}
                        placeholder="Whitelisted Phone"
                        className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                      />
                      <input
                        type="email"
                        value={corpEmail}
                        onChange={(e) => {
                          setCorpEmail(e.target.value);
                          setCorpEligibility(null);
                        }}
                        placeholder="Work Email"
                        className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleVerifyCorporate}
                      disabled={corpChecking}
                      className="w-full py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-semibold rounded-lg text-xs cursor-pointer"
                    >
                      {corpChecking ? 'Verifying Whitelist...' : 'Verify Corporate Eligibility'}
                    </button>

                    {corpEligibility && (
                      <div
                        className={`p-3 rounded-lg border text-xs space-y-1.5 ${
                          corpEligibility.eligible
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                            : 'bg-rose-50 border-rose-200 text-rose-900'
                        }`}
                      >
                        <div className="font-bold">
                          {corpEligibility.eligible
                            ? `Eligible: ${corpEligibility.organization_name}`
                            : `Denied: ${corpEligibility.reason_code}`}
                        </div>
                        <p className="text-[11px]">{corpEligibility.reason_message}</p>
                        {corpEligibility.eligible ? (
                          <>
                            <div className="flex justify-between pt-1 border-t border-emerald-200 tabular-nums">
                              <span>Corporate Covered:</span>
                              <strong>KES {corpEligibility.corporate_share_kes.toLocaleString()}</strong>
                            </div>
                            <div className="flex justify-between tabular-nums">
                              <span>Customer Co-Pay Due:</span>
                              <strong>KES {corpEligibility.customer_copay_kes.toLocaleString()}</strong>
                            </div>
                            {corpEligibility.customer_copay_kes > 0 && (
                              <input
                                type="text"
                                value={copayRefInput}
                                onChange={(e) => setCopayRefInput(e.target.value)}
                                placeholder="Personal Co-Pay M-Pesa / DTB Reference"
                                className="w-full mt-1.5 px-3 py-1.5 bg-white border border-emerald-300 rounded-lg text-xs"
                              />
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setBillingOption('personal')}
                            className="w-full mt-1 py-1.5 bg-white border border-rose-300 text-rose-800 rounded-lg font-semibold text-xs cursor-pointer"
                          >
                            Switch to Personal Payment Fallback
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {bookingError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{bookingError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveBookingProf(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isBooking || !bookingTime}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold cursor-pointer"
                >
                  {isBooking ? 'Booking...' : 'Confirm Consultation Booking'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PENDING PAYMENT MODAL */}
      {pendingPayTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-900">Complete Pending Payment</h3>
              <button onClick={() => setPendingPayTarget(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handlePayPendingAppointment} className="space-y-3 text-xs">
              <p className="text-slate-600">
                Settle appointment <strong>{pendingPayTarget.appointment_number}</strong> with{' '}
                {pendingPayTarget.professional_name}.
              </p>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex justify-between font-bold tabular-nums">
                <span>Amount Due:</span>
                <span>KES {(pendingPayTarget.customer_copay_kes || pendingPayTarget.fee_kes).toLocaleString()}</span>
              </div>
              <input
                type="text"
                value={pendingPayRef}
                onChange={(e) => setPendingPayRef(e.target.value)}
                placeholder="M-Pesa Receipt / Reference"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                required
              />
              <button
                type="submit"
                disabled={payingPending}
                className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg cursor-pointer"
              >
                {payingPending ? 'Confirming...' : 'Confirm Payment & Lock Slot'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ACTIVE CONSULTATION ROOM MODAL */}
      {activeAppt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-xl border border-slate-200 max-w-3xl w-full p-6 space-y-4 shadow-xl flex flex-col max-h-[90vh]">
            <div className="flex items-start justify-between pb-3 border-b border-slate-200 shrink-0">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {activeAppt.professional_name} · {activeAppt.appointment_number}
                </h3>
                <p className="text-xs text-slate-500">
                  {activeAppt.professional_category} · {activeAppt.facility_name} ·{' '}
                  {MODE_LABELS[activeAppt.consultation_mode]} · {activeAppt.scheduled_date} {activeAppt.scheduled_time}
                </p>
              </div>
              <button
                onClick={() => setActiveAppt(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {loadingSession ? (
              <div className="py-12 text-center text-xs text-slate-500">Loading secure consultation session...</div>
            ) : (
              <div className="flex-1 overflow-y-auto space-y-4 pr-1">
                {/* Channel Specific Panel */}
                {activeAppt.consultation_mode === 'video' && (
                  <div className="p-4 bg-slate-900 text-white rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold flex items-center gap-1.5">
                        <Video className="w-4 h-4 text-emerald-400" />
                        <span>Encrypted Telehealth Video Room</span>
                      </div>
                      <div className="text-[11px] text-slate-300 font-mono mt-1">
                        {activeSession?.video_room_url || activeAppt.video_room_url}
                      </div>
                    </div>
                    <a
                      href={activeSession?.video_room_url || activeAppt.video_room_url}
                      target="_blank"
                      rel="noreferrer"
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <span>Join Video Room</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}

                {activeAppt.consultation_mode === 'phone' && (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-xs space-y-1">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <Phone className="w-4 h-4 text-emerald-600" />
                        <span>RP Digital Telephony Voice Consultation</span>
                      </div>
                      <div className="text-slate-600">
                        Clinician will bridge your call on {activeAppt.customer_phone}.
                      </div>
                      {phoneCallResult && (
                        <div className="text-emerald-700 font-semibold">{phoneCallResult}</div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleTriggerPhoneCall(activeAppt)}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Trigger Phone Call
                    </button>
                  </div>
                )}

                {activeAppt.consultation_mode === 'physical' && (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1">
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-emerald-600" />
                      <span>In-Person Facility Visit Details</span>
                    </div>
                    <div className="text-slate-700">
                      Location: {activeAppt.facility_name} ({activeAppt.facility_address || activeAppt.facility_county})
                    </div>
                    <div className="text-slate-700">
                      Room: <strong>{activeAppt.consultation_room || 'Assigned at Reception'}</strong>
                    </div>
                  </div>
                )}

                {/* Post-Consultation Clinical Summary & Follow-Up */}
                {activeAppt.status === 'completed' && (
                  <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-3 text-xs text-emerald-950">
                    <div className="font-bold text-sm flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-emerald-700" />
                      <span>Clinical Summary &amp; Care Plan</span>
                    </div>
                    <p>{activeAppt.customer_summary || activeSession?.customer_summary}</p>
                    {(activeAppt.recommendations?.length || 0) > 0 && (
                      <div>
                        <div className="font-semibold mb-1">Recommendations:</div>
                        <ul className="list-disc pl-5 space-y-0.5">
                          {activeAppt.recommendations?.map((rec, i) => (
                            <li key={i}>{rec}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {(activeAppt.prescribed_medications?.length || 0) > 0 && (
                      <div className="space-y-1.5">
                        <div className="font-semibold">Prescribed Medications:</div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {activeAppt.prescribed_medications?.map((med, i) => (
                            <div key={i} className="p-2 bg-white border border-emerald-200 rounded-lg">
                              <div className="font-bold">{med.name}</div>
                              <div className="text-[11px] text-slate-600">
                                {med.dosage} · {med.frequency} · {med.duration}
                              </div>
                            </div>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveAppt(null);
                            onNavigate('order-medicine');
                          }}
                          className="mt-1 px-3 py-1.5 bg-emerald-700 text-white rounded-lg font-semibold text-xs cursor-pointer"
                        >
                          Order Prescribed Medicines
                        </button>
                      </div>
                    )}
                    {activeAppt.follow_up_date && (
                      <div className="pt-1 border-t border-emerald-200 font-semibold">
                        Scheduled Follow-Up: {activeAppt.follow_up_date}{' '}
                        {activeAppt.follow_up_notes ? `— ${activeAppt.follow_up_notes}` : ''}
                      </div>
                    )}
                  </div>
                )}

                {/* Encrypted Messaging Thread */}
                <div className="space-y-2.5 p-4 bg-slate-50 rounded-xl border border-slate-200 min-h-[200px] max-h-[280px] overflow-y-auto">
                  <div className="text-center text-[11px] text-slate-400">
                    End-to-end confidential clinical consultation channel · Kenya Data Protection Act, 2019
                  </div>
                  {sessionMessages.map((msg) => {
                    const isCustomer = msg.sender_type === 'customer' || msg.sender_id === currentUser.id;
                    const isSystem = msg.sender_type === 'system';
                    if (isSystem) {
                      return (
                        <div key={msg.id} className="text-center text-[11px] text-slate-500 py-1">
                          {msg.message_text}
                        </div>
                      );
                    }
                    return (
                      <div key={msg.id} className={`flex flex-col ${isCustomer ? 'items-end' : 'items-start'}`}>
                        <div className="text-[10px] text-slate-400 mb-0.5 px-1">{msg.sender_name}</div>
                        <div
                          className={`max-w-[75%] p-2.5 rounded-xl text-xs leading-relaxed ${
                            isCustomer
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white border border-slate-200 text-slate-800'
                          }`}
                        >
                          {msg.message_text}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <form onSubmit={handleSendMessage} className="flex gap-2 pt-2 border-t border-slate-200 shrink-0">
              <input
                type="text"
                value={chatMessage}
                onChange={(e) => setChatMessage(e.target.value)}
                placeholder="Write a message to your clinician..."
                className="flex-1 px-3.5 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:border-emerald-600"
              />
              <button
                type="submit"
                disabled={isSendingMessage || !chatMessage.trim()}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold rounded-lg text-xs cursor-pointer flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
