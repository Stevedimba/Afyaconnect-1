import React, { useState, useEffect, useRef } from 'react';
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
  Loader2,
  Smartphone,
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
import { CustomerCounsellingPortalPanel } from '../counselling/CustomerCounsellingPortalPanel';
import { ThreeLayerDocumentViewerModal } from '../finance/ThreeLayerDocumentViewerModal';
import { ContextualPrivacyNoticeCard } from './ContextualPrivacyNoticeCard';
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
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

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

  // Booking Payment State (No self-confirmation bypass)
  const [billingOption, setBillingOption] = useState<'personal' | 'corporate'>('personal');
  const [personalChannel, setPersonalChannel] = useState<'personal_mpesa' | 'personal_dtb'>('personal_mpesa');
  const [paymentRefInput, setPaymentRefInput] = useState<string>('');
  const [paymentPhoneInput, setPaymentPhoneInput] = useState<string>(customer?.phone || currentUser.phone || '');
  const [accountHolderName, setAccountHolderName] = useState<string>(customer?.full_name || currentUser.name || '');
  const [transactionDate, setTransactionDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [transactionTime, setTransactionTime] = useState<string>(() => new Date().toTimeString().slice(0, 5));
  const [proofFileData, setProofFileData] = useState<string>('');
  const [proofFileName, setProofFileName] = useState<string>('');
  const [proofFileMime, setProofFileMime] = useState<string>('');
  const [corpPhone, setCorpPhone] = useState<string>(customer?.phone || currentUser.phone || '');
  const [corpEmail, setCorpEmail] = useState<string>(customer?.email || currentUser.email || '');
  const [corpChecking, setCorpChecking] = useState(false);
  const [corpEligibility, setCorpEligibility] = useState<CorporateEligibilityCheckResult | null>(null);
  const [copayRefInput, setCopayRefInput] = useState('');
  const [isBooking, setIsBooking] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingNotice, setBookingNotice] = useState<string | null>(null);

  // SasaPay M-Pesa STK Push State (for Personal Payment + M-Pesa Paybill)
  const [stkStage, setStkStage] = useState<'idle' | 'sending' | 'polling' | 'confirmed' | 'failed'>('idle');
  const [stkBooking, setStkBooking] = useState<{
    id: string;
    appointment_number: string;
    total_payable_kes: number;
  } | null>(null);
  const [stkError, setStkError] = useState<string | null>(null);
  const [stkReceiptNumber, setStkReceiptNumber] = useState<string | null>(null);
  const [stkElapsedSeconds, setStkElapsedSeconds] = useState<number>(0);
  const stkPollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stkRedirectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
  const [pendingPayPhone, setPendingPayPhone] = useState<string>(customer?.phone || currentUser.phone || '');
  const [pendingPayMethod, setPendingPayMethod] = useState<'personal_mpesa' | 'personal_dtb'>('personal_mpesa');
  const [pendingPayError, setPendingPayError] = useState<string | null>(null);
  const [payingPending, setPayingPending] = useState(false);
  const [splitQuote, setSplitQuote] = useState<any>(null);
  const [receiptViewerId, setReceiptViewerId] = useState<string | null>(null);

  const bookingFormHook = useCreateForm<
    | 'bookingDate'
    | 'bookingTime'
    | 'reasonNotes'
    | 'paymentRefInput'
    | 'paymentPhoneInput'
    | 'accountHolderName'
    | 'copayRefInput'
  >();
  const pendingPayFormHook = useCreateForm<'pendingPayRef' | 'pendingPayPhone'>();
  const chatFormHook = useCreateForm<'chatMessage'>();

  const clearStkTimers = () => {
    if (stkPollIntervalRef.current) {
      clearInterval(stkPollIntervalRef.current);
      stkPollIntervalRef.current = null;
    }
    if (stkRedirectTimeoutRef.current) {
      clearTimeout(stkRedirectTimeoutRef.current);
      stkRedirectTimeoutRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearStkTimers();
    };
  }, []);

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
    setLoadError(null);
    try {
      const [catRes, profRes, apptRes] = await Promise.all([
        api.getPublicFacilityCategories(),
        api.getPublicVerifiedProfessionals(),
        api.getConsultationAppointments(currentUser.id),
      ]);
      setCategories(catRes.professional_categories || []);
      setProfessionals((profRes.professionals || []) as EnrichedPublicProfessional[]);
      setAppointments(apptRes.appointments || []);
    } catch (err) {
      console.error('Failed to load consultation directory:', err);
      setLoadError('Unable to connect to AfyaConnect services. Please check your connection and try again.');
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
    clearStkTimers();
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
    setPaymentRefInput('');
    setPaymentPhoneInput(customer?.phone || currentUser.phone || '');
    setAccountHolderName(customer?.full_name || currentUser.name || '');
    setProofFileData('');
    setProofFileName('');
    setProofFileMime('');
    setBookingTime('');
    setStkStage('idle');
    setStkBooking(null);
    setStkError(null);
    setStkReceiptNumber(null);
    setStkElapsedSeconds(0);
    bookingFormHook.resetFormState();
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

  useEffect(() => {
    if (stkStage !== 'polling' && stkStage !== 'confirmed') {
      setStkBooking(null);
      setStkError(null);
      setStkReceiptNumber(null);
      if (stkStage === 'failed') {
        setStkStage('idle');
      }
    }
  }, [selectedServiceId, bookingDate, bookingTime, bookingMode]);

  const selectedService = activeBookingProf?.services?.find((s) => s.id === selectedServiceId);
  const currentFeeKes = selectedService
    ? selectedService.fee_kes
    : activeBookingProf?.consultation_fee_kes || 0;
  const fallbackPlatformFeeKes = Number(((currentFeeKes * 15) / 100).toFixed(2));
  const displayServiceFeeKes = splitQuote?.medical_service_gross_kes ?? currentFeeKes;
  const displayPlatformFeeKes = splitQuote?.platform_fee_gross_kes ?? fallbackPlatformFeeKes;
  const patientTotalPayableKes =
    splitQuote?.total_patient_payable_kes ?? Number((currentFeeKes + fallbackPlatformFeeKes).toFixed(2));

  useEffect(() => {
    if (!activeBookingProf || currentFeeKes <= 0) {
      setSplitQuote(null);
      return;
    }
    let active = true;
    api
      .getMarketplaceSplitQuote({
        facility_id: activeBookingProf.facility_id,
        medical_service_amount_kes: currentFeeKes,
      })
      .then((res) => {
        if (active) setSplitQuote(res.quote);
      })
      .catch(() => {
        if (active) setSplitQuote(null);
      });
    return () => {
      active = false;
    };
  }, [activeBookingProf?.facility_id, currentFeeKes]);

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
        gross_amount_kes: patientTotalPayableKes,
        phone: corpPhone.trim() || undefined,
        email: corpEmail.trim() || undefined,
      });
      setCorpEligibility(res);
    } catch (err: any) {
      setBookingError(sanitizeFriendlyErrorMessage(err?.message) || 'Corporate eligibility verification failed.');
      setCorpEligibility(null);
    } finally {
      setCorpChecking(false);
    }
  };

  const handleProofFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setBookingError('Proof of payment attachment must be 10MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setProofFileData(String(reader.result || ''));
      setProofFileName(file.name);
      setProofFileMime(file.type || 'application/octet-stream');
    };
    reader.readAsDataURL(file);
  };

  const normalizeMpesaPhone254 = (raw: string): string => {
    const digits = String(raw || '').replace(/[^0-9]/g, '');
    if (digits.startsWith('254')) return digits;
    if (digits.startsWith('0') && digits.length >= 10) return `254${digits.slice(1)}`;
    if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) return `254${digits}`;
    return digits;
  };

  const formatKesDecimals = (amount: number): string =>
    Number(amount || 0).toLocaleString('en-KE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const startStkPolling = (bookingObj: { id: string; appointment_number: string; total_payable_kes: number }) => {
    clearStkTimers();
    setStkStage('polling');
    setStkElapsedSeconds(0);
    setStkError(null);

    let pollCount = 0;
    const maxPolls = 24; // 24 * 5s = 120s
    stkPollIntervalRef.current = setInterval(async () => {
      pollCount += 1;
      setStkElapsedSeconds(pollCount * 5);

      try {
        const statusRes = await api.getPaymentStatus(bookingObj.id);
        const payStat = (statusRes.payment_status || '').toLowerCase();
        const apptStat = (statusRes.status || '').toLowerCase();

        if (payStat === 'paid' || payStat === 'partial_paid' || apptStat === 'confirmed') {
          clearStkTimers();
          const receiptNo = statusRes.receipt_number || `RCT-${bookingObj.appointment_number}`;
          setStkReceiptNumber(receiptNo);
          setStkStage('confirmed');
          emitAppToast(`Payment Confirmed! Receipt ${receiptNo}`, 'success');
          setBookingNotice(
            `Payment Confirmed! Receipt ${receiptNo}. Consultation ${statusRes.appointment_number || bookingObj.appointment_number} is confirmed.`
          );

          try {
            const updatedList = await api.getConsultationAppointments(currentUser.id);
            setAppointments(updatedList.appointments || []);
          } catch {
            // Best-effort list refresh
          }

          stkRedirectTimeoutRef.current = setTimeout(() => {
            setActiveBookingProf(null);
            bookingFormHook.resetFormState();
            setViewMode('sessions');
          }, 1600);
          return;
        }

        if (payStat === 'underpaid') {
          clearStkTimers();
          setStkStage('failed');
          const paidAmt = Number(statusRes.amount_paid_kes ?? 0);
          const reqAmt = Number(statusRes.amount_requested_kes ?? bookingObj.total_payable_kes);
          const shortAmt = Number(statusRes.shortfall_kes ?? Math.max(0, reqAmt - paidAmt));
          setStkError(
            `Underpaid payment detected: KES ${paidAmt.toFixed(2)} received out of KES ${reqAmt.toFixed(2)} requested (Shortfall: KES ${shortAmt.toFixed(2)}). This booking is flagged for reconciliation and cannot be confirmed until settled.`
          );
          try {
            const updatedList = await api.getConsultationAppointments(currentUser.id);
            setAppointments(updatedList.appointments || []);
          } catch {
            // Best-effort list refresh
          }
          return;
        }

        if (payStat === 'rejected' || apptStat === 'payment_rejected' || payStat === 'failed') {
          clearStkTimers();
          setStkStage('failed');
          setStkError(
            statusRes.rejection_reason ||
              'M-Pesa payment was cancelled or declined. You can retry STK Push below.'
          );
          return;
        }
      } catch {
        // Ignore transient network poll errors and continue until 120s timeout
      }

      if (pollCount >= maxPolls) {
        clearStkTimers();
        setStkStage('failed');
        setStkError(
          'M-Pesa confirmation timed out after 120 seconds. If you have not entered your PIN yet, click Retry STK Push.'
        );
      }
    }, 5000);
  };

  const handleMpesaStkPush = async () => {
    if (!activeBookingProf) return;
    setBookingError(null);
    setStkError(null);

    const rules: Parameters<typeof bookingFormHook.validateFields>[0] = [
      { field: 'bookingDate', value: bookingDate, required: true },
      {
        field: 'bookingTime',
        value: bookingTime,
        required: true,
        requiredMessage: 'Please select an available time slot for this practitioner.',
      },
      { field: 'reasonNotes', value: reasonNotes, required: true },
      {
        field: 'paymentPhoneInput',
        value: paymentPhoneInput,
        required: true,
        custom: (val) => {
          const norm = normalizeMpesaPhone254(String(val || ''));
          return /^254[17]\d{8}$/.test(norm)
            ? null
            : 'Enter a valid Kenyan M-Pesa phone number (e.g. 0712345678 or 254712345678).';
        },
      },
    ];

    if (!bookingFormHook.validateFields(rules)) return;

    const normalizedPhone = normalizeMpesaPhone254(paymentPhoneInput);
    clearStkTimers();
    setStkStage('sending');

    try {
      let targetBooking = stkBooking;
      if (!targetBooking) {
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
          customer_phone: customer?.phone || currentUser.phone || normalizedPhone,
          customer_email: customer?.email || currentUser.email,
          payment_method: 'personal_mpesa',
          payment_mode: 'stk_push',
          payment_phone: normalizedPhone,
          payment_provider: 'SasaPay',
          paybill_number: '756756',
        };
        const res = await api.bookConsultationAppointment(payload, currentUser.id);
        targetBooking = {
          id: res.appointment.id,
          appointment_number: res.appointment.appointment_number,
          total_payable_kes: Number(res.appointment.total_payable_kes || patientTotalPayableKes),
        };
        setStkBooking(targetBooking);
        setAppointments((prev) => [res.appointment, ...prev]);
      }

      const chargeAmount = Number(
        (targetBooking.total_payable_kes || patientTotalPayableKes).toFixed(2)
      );
      await api.sasapayStkPush({
        bookingId: targetBooking.id,
        phone: normalizedPhone,
        amount: chargeAmount,
      });

      emitAppToast(`STK Push sent to ${normalizedPhone}. Check your phone and enter M-Pesa PIN.`, 'success');
      startStkPolling(targetBooking);
    } catch (err: any) {
      clearStkTimers();
      setStkStage('failed');
      const friendly =
        sanitizeFriendlyErrorMessage(err?.message) ||
        'Failed to initiate M-Pesa STK Push. Please check your phone number and try again.';
      setStkError(friendly);
    }
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBookingProf) return;
    setBookingError(null);

    // For Personal M-Pesa Paybill (756756 · SasaPay), trigger STK Push directly
    if (billingOption === 'personal' && personalChannel === 'personal_mpesa') {
      await handleMpesaStkPush();
      return;
    }

    if (billingOption === 'corporate' && !corpEligibility?.eligible) {
      const msg =
        sanitizeFriendlyErrorMessage(corpEligibility?.reason_message) ||
        'Please verify corporate eligibility or switch to personal payment.';
      bookingFormHook.setFieldError('form', msg);
      return;
    }

    const rules: Parameters<typeof bookingFormHook.validateFields>[0] = [
      { field: 'bookingDate', value: bookingDate, required: true },
      {
        field: 'bookingTime',
        value: bookingTime,
        required: true,
        requiredMessage: 'Please select an available time slot for this practitioner.',
      },
      { field: 'reasonNotes', value: reasonNotes, required: true },
    ];

    if (billingOption === 'corporate') {
      if (corpEligibility && corpEligibility.customer_copay_kes > 0) {
        rules.push(
          {
            field: 'copayRefInput',
            value: copayRefInput,
            required: true,
            custom: (val) =>
              String(val || '').trim().length < 6
                ? `Enter a valid transaction reference (min 6 characters) for your KES ${corpEligibility.customer_copay_kes.toLocaleString()} co-pay.`
                : null,
          },
          {
            field: 'paymentPhoneInput',
            value: paymentPhoneInput,
            required: true,
            type: 'phone',
          }
        );
      }
    } else {
      // Manual DTB Bank Transfer flow
      rules.push(
        {
          field: 'paymentRefInput',
          value: paymentRefInput,
          required: true,
          custom: (val) =>
            String(val || '').trim().length < 6
              ? 'Valid DTB Bank Transfer Reference (min 6 characters) is required.'
              : null,
        },
        {
          field: 'paymentPhoneInput',
          value: paymentPhoneInput,
          required: true,
          type: 'phone',
        },
        {
          field: 'accountHolderName',
          value: accountHolderName,
          required: true,
        }
      );
    }

    if (!bookingFormHook.validateFields(rules)) return;

    setIsBooking(true);
    setBookingError(null);
    try {
      await bookingFormHook.runSubmit(async () => {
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
          payment_phone: paymentPhoneInput.trim(),
          transaction_date: transactionDate,
          transaction_time: transactionTime,
        };

        if (billingOption === 'corporate' && corpEligibility?.eligible) {
          payload.payment_method = corpEligibility.customer_copay_kes > 0 ? 'corporate_split' : 'corporate';
          payload.corporate_phone = corpPhone.trim() || undefined;
          payload.corporate_email = corpEmail.trim() || undefined;
          payload.corporate_client_id = corpEligibility.corporate_client_id;
          payload.payment_reference =
            corpEligibility.customer_copay_kes > 0 ? copayRefInput.trim().toUpperCase() : undefined;
          if (corpEligibility.customer_copay_kes > 0) {
            payload.payment_provider = 'SasaPay';
            payload.paybill_number = '756756';
            payload.paybill_account = '500467';
          }
        } else {
          payload.payment_method = 'personal_dtb';
          payload.payment_reference = paymentRefInput.trim().toUpperCase();
          payload.account_holder_name = accountHolderName.trim();
          if (proofFileData) {
            payload.proof_file_data = proofFileData;
            payload.proof_file_name = proofFileName;
            payload.proof_file_mime = proofFileMime;
          }
        }

        const res = await api.bookConsultationAppointment(payload, currentUser.id);
        setAppointments((prev) => [res.appointment, ...prev]);
        setActiveBookingProf(null);
        bookingFormHook.resetFormState();
        const notice =
          res.appointment.status === 'pending_payment_verification'
            ? `Booking ${res.appointment.appointment_number} submitted for Payment Verification! Slot (${res.appointment.scheduled_date} at ${res.appointment.scheduled_time}) is temporarily reserved pending DTB confirmation of Ref ${res.appointment.payment_reference}.`
            : `Appointment ${res.appointment.appointment_number} (${res.appointment.status.replace(/_/g, ' ').toUpperCase()}) confirmed with ${res.appointment.professional_name} on ${res.appointment.scheduled_date} at ${res.appointment.scheduled_time}.`;
        setBookingNotice(notice);
        emitAppToast(`Consultation ${res.appointment.appointment_number} booked successfully.`, 'success');
        setViewMode('sessions');
      });
    } finally {
      setIsBooking(false);
    }
  };

  const openConsultationRoom = async (appt: ConsultationAppointment) => {
    const paymentStatus = (appt.payment_status || '').toLowerCase();
    if (paymentStatus === 'pending verification' || paymentStatus === 'pending_verification') {
      emitAppToast('Room opens after payment verification', 'error');
      return;
    }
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
    if (!activeAppt) return;
    const ok = chatFormHook.validateFields([
      {
        field: 'chatMessage',
        value: chatMessage,
        required: true,
        requiredMessage: 'Please write a message first.',
      },
    ]);
    if (!ok) return;

    setIsSendingMessage(true);
    setActionError(null);
    try {
      await chatFormHook.runSubmit(async () => {
        const res = await api.sendConsultationMessage(activeAppt.id, chatMessage.trim(), currentUser.id);
        setSessionMessages((prev) => [...prev, res.message]);
        setChatMessage('');
        chatFormHook.resetFormState();
      });
    } finally {
      setIsSendingMessage(false);
    }
  };

  const handleTriggerPhoneCall = async (appt: ConsultationAppointment) => {
    try {
      const res = await api.triggerConsultationPhoneCall(appt.id, currentUser.id);
      const msg = res.message || 'Phone call initiated via RP Digital Telephony.';
      setPhoneCallResult(msg);
      emitAppToast(msg, 'success');
      setActiveAppt(res.appointment);
      setAppointments((prev) => prev.map((a) => (a.id === appt.id ? res.appointment : a)));
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message) || 'Failed to initiate telephony call.';
      setPhoneCallResult(msg);
      emitAppToast(msg, 'error');
    }
  };

  const handlePayPendingAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingPayTarget) return;
    const ok = pendingPayFormHook.validateFields([
      {
        field: 'pendingPayRef',
        value: pendingPayRef,
        required: true,
        custom: (val) =>
          String(val || '').trim().length < 6
            ? 'Please enter a valid transaction reference code (minimum 6 characters).'
            : null,
      },
      {
        field: 'pendingPayPhone',
        value: pendingPayPhone,
        required: true,
        type: 'phone',
      },
    ]);
    if (!ok) return;

    setPayingPending(true);
    setPendingPayError(null);
    try {
      await pendingPayFormHook.runSubmit(async () => {
        const res = await api.payConsultationAppointment(
          pendingPayTarget.id,
          {
            payment_reference: pendingPayRef.trim().toUpperCase(),
            payment_method: pendingPayMethod,
            payment_provider: pendingPayMethod === 'personal_mpesa' ? 'SasaPay' : undefined,
            paybill_number: pendingPayMethod === 'personal_mpesa' ? '756756' : undefined,
            paybill_account: pendingPayMethod === 'personal_mpesa' ? '500467' : undefined,
            payment_phone: pendingPayPhone.trim() || customer?.phone || currentUser.phone,
          },
          currentUser.id
        );
        setAppointments((prev) => prev.map((a) => (a.id === res.appointment.id ? res.appointment : a)));
        setPendingPayTarget(null);
        setPendingPayRef('');
        pendingPayFormHook.resetFormState();
        const notice = `Payment reference submitted for ${res.appointment.appointment_number}. Status is PENDING PAYMENT VERIFICATION until confirmed by AfyaConnect Billing.`;
        setBookingNotice(notice);
        emitAppToast('Payment reference submitted for verification.', 'success');
      });
    } finally {
      setPayingPending(false);
    }
  };

  const handleCancelAppointment = async (appt: ConsultationAppointment) => {
    setActionError(null);
    try {
      const res = await api.updateConsultationStatus(
        appt.id,
        { status: 'cancelled', cancellation_reason: 'Cancelled by customer from portal' },
        currentUser.id
      );
      setAppointments((prev) => prev.map((a) => (a.id === appt.id ? res.appointment : a)));
      emitAppToast(`Appointment ${appt.appointment_number} cancelled.`, 'success');
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message) || 'Could not cancel appointment.';
      setActionError(msg);
      emitAppToast(msg, 'error');
    }
  };

  const [digitalCheckInBusyId, setDigitalCheckInBusyId] = useState<string | null>(null);
  const [checkedInApptIds, setCheckedInApptIds] = useState<Record<string, boolean>>({});
  const handleRemoteCheckIn = async (appt: ConsultationAppointment) => {
    if (!appt.facility_id || appt.consultation_mode === 'physical') return;
    setDigitalCheckInBusyId(appt.id);
    setActionError(null);
    try {
      const channel = (appt.consultation_mode === 'phone' || appt.consultation_mode === 'chat' ? appt.consultation_mode : 'video') as 'video' | 'phone' | 'chat';
      const res = await api.submitRemoteDigitalCheckIn(appt.facility_id, {
        appointment_id: appt.id,
        consultation_channel: channel,
        identity_confirmed: true,
        consent_confirmed: true,
      });
      setCheckedInApptIds((prev) => ({ ...prev, [appt.id]: true }));
      emitAppToast(
        `Digital check-in completed (${res.channel || channel}). Waiting for practitioner readiness — physical reception not required.`,
        'success'
      );
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message) || 'Digital check-in failed.';
      setActionError(msg);
      emitAppToast(msg, 'error');
    } finally {
      setDigitalCheckInBusyId(null);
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

      {loadError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={loadInitialData}
            className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {actionError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button type="button" onClick={() => setActionError(null)} className="font-semibold cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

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
          <ContextualPrivacyNoticeCard touchpoint="first_booking" />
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

          {/* Counselling Rate Card Discovery & 3-Way Classification Intake Booking */}
          <CustomerCounsellingPortalPanel
            mode="rate_card_banner"
            customer={customer}
            currentUser={currentUser}
            facilities={uniqueFacilities}
            selectedFacilityId={facilityFilter}
            onBookingCreated={loadInitialData}
          />
        </>
      ) : (
        /* MY CONSULTATIONS & ACTIVE SESSIONS VIEW */
        <div className="space-y-4">
          <ContextualPrivacyNoticeCard touchpoint="first_consultation" />
          <CustomerCounsellingPortalPanel
            mode="my_cases"
            customer={customer}
            currentUser={currentUser}
            facilities={uniqueFacilities}
            selectedFacilityId={facilityFilter}
          />
          {appointments.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3">
              <Calendar className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-semibold text-slate-900">No consultations recorded yet.</div>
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
                            : appt.status === 'pending_payment' || appt.status === 'pending_payment_verification'
                            ? 'text-amber-700'
                            : appt.status === 'cancelled' || appt.status === 'payment_rejected'
                            ? 'text-rose-700'
                            : 'text-blue-700'
                        }`}
                      >
                        {appt.status.replace(/_/g, ' ')}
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
                        Total: <strong className="text-slate-800 font-mono">KES {(appt.total_payable_kes ?? appt.fee_kes).toLocaleString()}</strong>
                      </span>
                      {appt.medical_service_fee_kes !== undefined && appt.platform_fee_kes !== undefined && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[11px] text-slate-600">
                            Medical KES {Number(appt.medical_service_fee_kes).toLocaleString()} + Platform KES {Number(appt.platform_fee_kes).toLocaleString()}
                          </span>
                        </>
                      )}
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
                      <span>Payment: {appt.payment_status.replace(/_/g, ' ')}</span>
                      {(appt.booking_receipt_number || appt.payment_receipt_number) && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-emerald-700 font-semibold">
                            Receipt: {appt.booking_receipt_number || appt.payment_receipt_number}
                          </span>
                        </>
                      )}
                    </div>

                    {appt.status === 'pending_payment_verification' && (
                      <div className="mt-1 p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-900">
                        Payment Reference <strong className="font-mono">{appt.payment_reference}</strong> is awaiting AfyaConnect Billing verification. Your slot is reserved until confirmation.
                      </div>
                    )}

                    {appt.status === 'payment_rejected' && (
                      <div className="mt-1 p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-[11px] text-rose-900">
                        Payment verification was rejected. Please resubmit a valid M-Pesa or DTB Bank transaction reference.
                      </div>
                    )}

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
                    {(appt.status === 'pending_payment' || appt.status === 'payment_rejected') && (
                      <button
                        type="button"
                        onClick={() => {
                          setPendingPayTarget(appt);
                          setPendingPayRef('');
                          setPendingPayPhone(customer?.phone || currentUser.phone || '');
                          setPendingPayError(null);
                          pendingPayFormHook.resetFormState();
                        }}
                        className="px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>
                          {appt.status === 'payment_rejected'
                            ? 'Resubmit Payment Ref'
                            : `Submit Payment (KES ${(appt.customer_copay_kes || appt.fee_kes).toLocaleString()})`}
                        </span>
                      </button>
                    )}

                    {appt.consultation_mode === 'video' &&
                      ['confirmed', 'awaiting_consultation', 'in_progress'].includes(appt.status) &&
                      appt.video_room_url && (
                        <a
                          href={appt.video_room_url}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5"
                        >
                          <Video className="w-3.5 h-3.5" />
                          <span>Join Consultation ({appt.video_platform || 'Video'})</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}

                    {appt.consultation_mode !== 'physical' &&
                      ['confirmed', 'awaiting_consultation', 'scheduled'].includes(appt.status) && (
                        <button
                          type="button"
                          disabled={digitalCheckInBusyId === appt.id || checkedInApptIds[appt.id]}
                          onClick={() => handleRemoteCheckIn(appt)}
                          className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                            checkedInApptIds[appt.id]
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 cursor-default'
                              : 'bg-teal-600 hover:bg-teal-700 text-white cursor-pointer'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            {checkedInApptIds[appt.id]
                              ? 'Digital Check-In Ready'
                              : digitalCheckInBusyId === appt.id
                              ? 'Checking in...'
                              : 'Digital Check-In'}
                          </span>
                        </button>
                      )}

                    {!['cancelled', 'no_show', 'payment_rejected'].includes(appt.status) && (() => {
                      const paySt = (appt.payment_status || '').toLowerCase();
                      const isPendingVerif = paySt === 'pending verification' || paySt === 'pending_verification';
                      return (
                        <button
                          type="button"
                          onClick={() => openConsultationRoom(appt)}
                          className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 ${
                            isPendingVerif
                              ? 'bg-amber-100 text-amber-900 border border-amber-300 cursor-not-allowed opacity-90'
                              : 'bg-slate-900 hover:bg-slate-800 text-white cursor-pointer'
                          }`}
                        >
                          {isPendingVerif
                            ? 'Room opens after payment verification'
                            : appt.status === 'completed'
                            ? 'View Summary & Chat'
                            : 'Open Consultation Room'}
                        </button>
                      );
                    })()}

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

                    {(appt.booking_receipt_id || ['paid', 'corporate_billed', 'partial_paid'].includes(appt.payment_status)) && (
                      <button
                        type="button"
                        onClick={() => setReceiptViewerId(appt.id)}
                        className="px-3 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5"
                      >
                        <FileText className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Receipt &amp; Tax Invoices</span>
                      </button>
                    )}

                    {['pending_payment', 'pending_payment_verification', 'payment_rejected', 'confirmed', 'awaiting_consultation'].includes(appt.status) && (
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
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/70 backdrop-blur-xs sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-3xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] flex flex-col overflow-y-auto overflow-x-hidden shadow-xl">
            <div className="shrink-0 flex items-start justify-between gap-3 px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-200 bg-white rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold text-slate-900">Book Consultation</h3>
                <p className="text-xs text-slate-500 break-words">
                  {activeBookingProf.full_name} · {activeBookingProf.category_name} · {activeBookingProf.facility_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  clearStkTimers();
                  setActiveBookingProf(null);
                  bookingFormHook.resetFormState();
                }}
                aria-label="Close booking modal"
                className="shrink-0 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form ref={bookingFormHook.formRef} onSubmit={handleConfirmBooking} noValidate className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-4 sm:p-6 space-y-4">
                {/* Service selector if facility configured multiple services */}
                {activeBookingProf.services && activeBookingProf.services.length > 0 && (
                  <div className="min-w-0">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Consultation Service</label>
                    <select
                      value={selectedServiceId}
                      onChange={(e) => {
                        setSelectedServiceId(e.target.value);
                        setCorpEligibility(null);
                      }}
                      className="w-full max-w-full min-w-0 px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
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
                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Consultation Channel</label>
                  <div className="grid grid-cols-4 gap-1 sm:gap-2">
                    {getEnabledModesForProf(activeBookingProf).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setBookingMode(m)}
                        className={`min-w-0 px-1 sm:px-2.5 py-2 rounded-lg border text-xs sm:text-sm font-semibold cursor-pointer flex items-center justify-center gap-1 overflow-hidden ${
                          bookingMode === m
                            ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {m === 'physical' && <Building2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />}
                        {m === 'phone' && <Phone className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />}
                        {m === 'video' && <Video className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />}
                        {m === 'chat' && <MessageSquare className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />}
                        <span className="capitalize truncate">{m}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Date & Available Slots */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="min-w-0">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Preferred Date *</label>
                    <input
                      name="bookingDate"
                      type="date"
                      value={bookingDate}
                      min={new Date().toISOString().slice(0, 10)}
                      onChange={(e) => {
                        setBookingDate(e.target.value);
                        bookingFormHook.clearFieldError('bookingDate');
                      }}
                      className={getInputErrorClass(Boolean(bookingFormHook.fieldErrors.bookingDate), 'w-full max-w-full min-w-0 box-border px-3 py-2 border rounded-lg text-xs focus:outline-none')}
                    />
                    <FormFieldError message={bookingFormHook.fieldErrors.bookingDate} />
                  </div>
                  <div className="min-w-0">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Available Time Slots * {loadingSlots && '(Loading...)'}
                    </label>
                    <select
                      name="bookingTime"
                      value={bookingTime}
                      onChange={(e) => {
                        setBookingTime(e.target.value);
                        bookingFormHook.clearFieldError('bookingTime');
                      }}
                      className={getInputErrorClass(Boolean(bookingFormHook.fieldErrors.bookingTime), 'w-full max-w-full min-w-0 box-border px-3 py-2 border rounded-lg text-xs tabular-nums focus:outline-none')}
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
                    <FormFieldError message={bookingFormHook.fieldErrors.bookingTime} />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Reason for Consultation / Symptoms *
                  </label>
                  <textarea
                    name="reasonNotes"
                    rows={2}
                    value={reasonNotes}
                    onChange={(e) => {
                      setReasonNotes(e.target.value);
                      bookingFormHook.clearFieldError('reasonNotes');
                    }}
                    placeholder="Describe your symptoms or consultation request..."
                    className={getInputErrorClass(Boolean(bookingFormHook.fieldErrors.reasonNotes), 'w-full px-3 py-2 border rounded-lg text-xs focus:outline-none focus:border-emerald-600')}
                  />
                  <FormFieldError message={bookingFormHook.fieldErrors.reasonNotes} />
                </div>

                {/* Payment Switch: Personal vs Corporate */}
                <div className="p-3 sm:p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3 min-w-0">
                  <div className="space-y-1.5 border-b border-slate-200 pb-2.5">
                    <div className="flex items-center justify-between gap-2 w-full text-xs">
                      <span className="text-slate-600 min-w-0 flex-1 break-words">
                        Medical Service ({activeBookingProf.facility_name})
                      </span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0 text-right whitespace-nowrap">
                        KES {formatKesDecimals(displayServiceFeeKes)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 w-full text-xs">
                      <span className="text-slate-600 min-w-0 flex-1 break-words">
                        AfyaConnect Platform Fee (Klinik Ltd · VAT incl.)
                      </span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0 text-right whitespace-nowrap">
                        KES {formatKesDecimals(displayPlatformFeeKes)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 w-full pt-1 border-t border-slate-200">
                      <span className="text-xs font-bold text-slate-900 min-w-0 flex-1">Total Payable</span>
                      <span className="text-sm font-bold text-slate-900 font-mono tabular-nums shrink-0 text-right whitespace-nowrap">
                        KES {formatKesDecimals(patientTotalPayableKes)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-snug break-words">
                      Medical care is provided and invoiced by {activeBookingProf.facility_name}. Klinik Telehealth invoices only the AfyaConnect platform fee.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-200/70 rounded-lg">
                    <button
                      type="button"
                      onClick={() => {
                        setBillingOption('personal');
                        setBookingError(null);
                      }}
                      className={`py-1.5 px-2 text-xs font-semibold rounded-md cursor-pointer text-center leading-tight whitespace-normal break-words ${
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
                      className={`py-1.5 px-2 text-xs font-semibold rounded-md cursor-pointer flex items-center justify-center gap-1.5 text-center leading-tight whitespace-normal break-words ${
                        billingOption === 'corporate' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      <Briefcase className="w-3.5 h-3.5 shrink-0" />
                      <span>Corporate Billing</span>
                    </button>
                  </div>

                  {billingOption === 'personal' ? (
                    <div className="space-y-3 text-xs">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPersonalChannel('personal_mpesa');
                            setStkError(null);
                          }}
                          className={`py-2 px-2.5 sm:px-3 rounded-lg border font-semibold cursor-pointer text-center leading-tight whitespace-normal break-words ${
                            personalChannel === 'personal_mpesa'
                              ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                              : 'bg-white border-slate-200 text-slate-600'
                          }`}
                        >
                          M-Pesa Paybill (756756 · SasaPay)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            clearStkTimers();
                            setPersonalChannel('personal_dtb');
                            setStkError(null);
                          }}
                          className={`py-2 px-2.5 sm:px-3 rounded-lg border font-semibold cursor-pointer text-center leading-tight whitespace-normal break-words ${
                            personalChannel === 'personal_dtb'
                              ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                              : 'bg-white border-slate-200 text-slate-600'
                          }`}
                        >
                          DTB Bank (0982834001)
                        </button>
                      </div>

                      {personalChannel === 'personal_mpesa' ? (
                        <div className="space-y-3">
                          <div className="p-3 bg-white border border-emerald-200 rounded-lg text-[11px] text-slate-700 space-y-1">
                            <div className="font-bold text-emerald-800 flex items-center gap-1.5">
                              <Smartphone className="w-3.5 h-3.5 shrink-0" />
                              <span>M-Pesa Paybill · Powered by SasaPay STK Push</span>
                            </div>
                            <div className="break-words">
                              Paybill: <strong className="font-mono">756756</strong> · Account Reference: Merchant Code{' '}
                              <strong className="font-mono">500467</strong>
                            </div>
                            <div className="text-slate-500 break-words">
                              Enter your M-Pesa number below and tap Pay to receive the instant STK Push prompt on your phone — no manual transaction code needed.
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Payment Phone Number *
                            </label>
                            <input
                              name="paymentPhoneInput"
                              type="tel"
                              value={paymentPhoneInput}
                              onChange={(e) => {
                                setPaymentPhoneInput(e.target.value);
                                bookingFormHook.clearFieldError('paymentPhoneInput');
                              }}
                              disabled={stkStage === 'sending' || stkStage === 'polling' || stkStage === 'confirmed'}
                              placeholder="0712 345 678"
                              className={getInputErrorClass(
                                Boolean(bookingFormHook.fieldErrors.paymentPhoneInput),
                                'w-full px-3 py-2 border rounded-lg text-xs focus:outline-none bg-white'
                              )}
                            />
                            <div className="text-[10px] text-slate-500 mt-1">
                              Formats like 07XXXXXXXX or +254... are normalized to 254... automatically.
                            </div>
                            <FormFieldError message={bookingFormHook.fieldErrors.paymentPhoneInput} />
                          </div>

                          <div className="p-3 bg-white border border-slate-200 rounded-lg flex items-center justify-between gap-3 w-full">
                            <span className="text-[11px] font-semibold text-slate-600 min-w-0 flex-1">
                              Amount Due (Read-only)
                            </span>
                            <span className="text-sm font-bold text-slate-900 tabular-nums shrink-0 text-right whitespace-nowrap">
                              KES {formatKesDecimals(patientTotalPayableKes)}
                            </span>
                          </div>

                          {stkStage === 'polling' && (
                            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 space-y-1">
                              <div className="flex items-center gap-2 font-bold text-xs">
                                <Loader2 className="w-4 h-4 animate-spin text-amber-600 shrink-0" />
                                <span>Waiting for M-Pesa confirmation...</span>
                              </div>
                            <p className="text-[11px] text-amber-800 break-words">
                              Check your phone (<span className="break-all">{normalizeMpesaPhone254(paymentPhoneInput)}</span>) and enter your M-Pesa PIN.
                              Booking Ref: <strong className="font-mono break-all">{stkBooking?.appointment_number}</strong> · Checking every 5s ({stkElapsedSeconds}s / 120s).
                            </p>
                          </div>
                        )}

                        {stkStage === 'confirmed' && (
                          <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-lg text-emerald-950 space-y-1">
                            <div className="flex items-center gap-2 font-bold text-xs">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              <span className="break-all">Payment Confirmed! Receipt {stkReceiptNumber}</span>
                            </div>
                            <p className="text-[11px] text-emerald-800">
                              Your consultation is automatically confirmed. Redirecting to My Consultations...
                            </p>
                          </div>
                        )}

                        {stkStage === 'failed' && stkError && (
                          <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-900 space-y-1">
                            <div className="flex items-center gap-2 font-bold text-xs">
                              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                              <span>M-Pesa STK Push Not Completed</span>
                            </div>
                            <p className="text-[11px] text-rose-800 break-words">{stkError}</p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="p-2.5 bg-white border border-slate-200 rounded-lg text-[11px] text-slate-600 space-y-1 break-words">
                          <div>
                            Transfer <strong>KES {formatKesDecimals(patientTotalPayableKes)}</strong> to <strong>DTB Greenspan · A/C 0982834001</strong>, then submit your bank reference &amp; proof of payment below for verification.
                          </div>
                        </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div className="min-w-0">
                              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                Bank Transfer Reference *
                              </label>
                              <input
                                name="paymentRefInput"
                                type="text"
                                value={paymentRefInput}
                                onChange={(e) => {
                                  setPaymentRefInput(e.target.value.toUpperCase());
                                  bookingFormHook.clearFieldError('paymentRefInput');
                                }}
                                placeholder="e.g. DTB99281022"
                                className={getInputErrorClass(Boolean(bookingFormHook.fieldErrors.paymentRefInput), 'w-full px-3 py-2 border rounded-lg text-xs font-mono focus:outline-none')}
                              />
                              <FormFieldError message={bookingFormHook.fieldErrors.paymentRefInput} />
                            </div>
                            <div className="min-w-0">
                              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                Payment Phone Number *
                              </label>
                              <input
                                name="paymentPhoneInput"
                                type="text"
                                value={paymentPhoneInput}
                                onChange={(e) => {
                                  setPaymentPhoneInput(e.target.value);
                                  bookingFormHook.clearFieldError('paymentPhoneInput');
                                }}
                                placeholder="0712 345 678"
                                className={getInputErrorClass(Boolean(bookingFormHook.fieldErrors.paymentPhoneInput), 'w-full px-3 py-2 border rounded-lg text-xs focus:outline-none')}
                              />
                              <FormFieldError message={bookingFormHook.fieldErrors.paymentPhoneInput} />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Account Holder / Depositor Name *
                            </label>
                            <input
                              name="accountHolderName"
                              type="text"
                              value={accountHolderName}
                              onChange={(e) => {
                                setAccountHolderName(e.target.value);
                                bookingFormHook.clearFieldError('accountHolderName');
                              }}
                              placeholder="Full name on sending bank account"
                              className={getInputErrorClass(Boolean(bookingFormHook.fieldErrors.accountHolderName), 'w-full px-3 py-2 border rounded-lg text-xs focus:outline-none')}
                            />
                            <FormFieldError message={bookingFormHook.fieldErrors.accountHolderName} />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <div className="min-w-0">
                              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Amount (KES)</label>
                              <input
                                type="text"
                                value={patientTotalPayableKes.toLocaleString()}
                                readOnly
                                className="w-full px-2.5 py-1.5 bg-slate-100 border border-slate-200 rounded-lg text-xs font-bold tabular-nums text-slate-800"
                              />
                            </div>
                            <div className="min-w-0">
                              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tx Date</label>
                              <input
                                type="date"
                                value={transactionDate}
                                onChange={(e) => setTransactionDate(e.target.value)}
                                className="w-full min-w-0 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                              />
                            </div>
                            <div className="min-w-0">
                              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tx Time</label>
                              <input
                                type="time"
                                value={transactionTime}
                                onChange={(e) => setTransactionTime(e.target.value)}
                                className="w-full min-w-0 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Proof of Payment Attachment (Optional · PDF/PNG/JPG ≤ 10MB)
                            </label>
                            <input
                              type="file"
                              accept=".pdf,image/png,image/jpeg,image/webp"
                              onChange={handleProofFileChange}
                              className="w-full text-[11px] text-slate-600 file:mr-3 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:bg-slate-200 file:text-slate-800 file:font-semibold"
                            />
                            {proofFileName && (
                              <div className="text-[11px] text-emerald-700 mt-1">Attached: {proofFileName}</div>
                            )}
                          </div>
                        </div>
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
                          className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                        />
                        <input
                          type="email"
                          value={corpEmail}
                          onChange={(e) => {
                            setCorpEmail(e.target.value);
                            setCorpEligibility(null);
                          }}
                          placeholder="Work Email"
                          className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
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
                          <p className="text-[11px] break-words">{corpEligibility.reason_message}</p>
                          {corpEligibility.eligible ? (
                            <>
                              <div className="flex justify-between gap-3 w-full pt-1 border-t border-emerald-200 tabular-nums">
                                <span className="min-w-0 flex-1">Corporate Covered:</span>
                                <strong className="shrink-0 text-right whitespace-nowrap">KES {corpEligibility.corporate_share_kes.toLocaleString()}</strong>
                              </div>
                              <div className="flex justify-between gap-3 w-full tabular-nums">
                                <span className="min-w-0 flex-1">Customer Co-Pay Due:</span>
                                <strong className="shrink-0 text-right whitespace-nowrap">KES {corpEligibility.customer_copay_kes.toLocaleString()}</strong>
                              </div>
                              {corpEligibility.customer_copay_kes > 0 && (
                                <div className="space-y-2 mt-1.5">
                                  <div>
                                    <input
                                      name="copayRefInput"
                                      type="text"
                                      value={copayRefInput}
                                      onChange={(e) => {
                                        setCopayRefInput(e.target.value.toUpperCase());
                                        bookingFormHook.clearFieldError('copayRefInput');
                                      }}
                                      placeholder="Personal Co-Pay M-Pesa / DTB Reference *"
                                      className={getInputErrorClass(Boolean(bookingFormHook.fieldErrors.copayRefInput), 'w-full px-3 py-1.5 border rounded-lg text-xs font-mono focus:outline-none', 'border-emerald-300 bg-white')}
                                    />
                                    <FormFieldError message={bookingFormHook.fieldErrors.copayRefInput} />
                                  </div>
                                  <div>
                                    <input
                                      name="paymentPhoneInput"
                                      type="text"
                                      value={paymentPhoneInput}
                                      onChange={(e) => {
                                        setPaymentPhoneInput(e.target.value);
                                        bookingFormHook.clearFieldError('paymentPhoneInput');
                                      }}
                                      placeholder="Co-Pay Phone Number *"
                                      className={getInputErrorClass(Boolean(bookingFormHook.fieldErrors.paymentPhoneInput), 'w-full px-3 py-1.5 border rounded-lg text-xs focus:outline-none', 'border-emerald-300 bg-white')}
                                    />
                                    <FormFieldError message={bookingFormHook.fieldErrors.paymentPhoneInput} />
                                  </div>
                                </div>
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

                <FormBannerError message={bookingFormHook.fieldErrors.form || bookingError} />
              </div>

              {/* Sticky Footer with Pay / Confirm Action */}
              <div className="sticky bottom-0 z-10 shrink-0 border-t border-slate-200 bg-white p-3 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    clearStkTimers();
                    setActiveBookingProf(null);
                    bookingFormHook.resetFormState();
                  }}
                  className="px-4 py-2.5 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0 text-center"
                >
                  Cancel
                </button>
                <div className="flex flex-1 sm:justify-end min-w-0">
                  {billingOption === 'personal' && personalChannel === 'personal_mpesa' && stkStage !== 'confirmed' && (
                    <button
                      type="button"
                      onClick={handleMpesaStkPush}
                      disabled={stkStage === 'sending' || stkStage === 'polling'}
                      className="w-full sm:w-auto py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-600/60 disabled:cursor-not-allowed text-white rounded-lg text-xs sm:text-sm font-bold shadow-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      {stkStage === 'sending' ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                          <span>Sending STK Push... Check Phone</span>
                        </>
                      ) : stkStage === 'polling' ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                          <span>Waiting for M-Pesa confirmation...</span>
                        </>
                      ) : stkStage === 'failed' ? (
                        <>
                          <RefreshCw className="w-4 h-4 shrink-0" />
                          <span>Retry STK Push</span>
                        </>
                      ) : (
                        <>
                          <Smartphone className="w-4 h-4 shrink-0" />
                          <span className="truncate">Pay KES {formatKesDecimals(patientTotalPayableKes)} via M-Pesa STK Push</span>
                        </>
                      )}
                    </button>
                  )}
                  {(billingOption === 'corporate' || personalChannel === 'personal_dtb') && (
                    <FormSubmitButton
                      isSubmitting={bookingFormHook.isSubmitting || isBooking}
                      isSlow={bookingFormHook.isSlow}
                      label="Confirm Consultation Booking"
                      loadingLabel="Booking..."
                      className="w-full sm:w-auto px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
                    />
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PENDING / REJECTED PAYMENT SUBMISSION MODAL */}
      {pendingPayTarget && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/70 backdrop-blur-xs sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden flex flex-col shadow-xl">
            <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-slate-200 shrink-0 bg-white rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
              <h3 className="text-sm font-bold text-slate-900 min-w-0">
                {pendingPayTarget.status === 'payment_rejected'
                  ? 'Resubmit Payment Verification Details'
                  : 'Submit Payment Reference for Verification'}
              </h3>
              <button onClick={() => setPendingPayTarget(null)} className="shrink-0 p-1 text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form ref={pendingPayFormHook.formRef} onSubmit={handlePayPendingAppointment} noValidate className="flex flex-col flex-1 min-h-0 text-xs">
              <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-4 sm:p-5 space-y-3">
              <p className="text-slate-600 break-words">
                Booking <strong className="break-all">{pendingPayTarget.appointment_number}</strong> with{' '}
                {pendingPayTarget.professional_name}. M-Pesa Paybill <strong>756756</strong> · Account <strong>500467</strong> (<strong>Powered by SasaPay</strong>) or DTB{' '}
                <strong>0982834001</strong>.
              </p>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2 w-full font-bold tabular-nums">
                <span className="min-w-0 flex-1">Amount Due:</span>
                <span className="shrink-0 text-right whitespace-nowrap">KES {formatKesDecimals(pendingPayTarget.customer_copay_kes || pendingPayTarget.total_payable_kes || pendingPayTarget.fee_kes)}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPendingPayMethod('personal_mpesa')}
                  className={`py-1.5 rounded-lg border font-semibold cursor-pointer ${
                    pendingPayMethod === 'personal_mpesa' ? 'bg-emerald-50 border-emerald-600 text-emerald-900' : 'border-slate-200'
                  }`}
                >
                  M-Pesa (756756 · SasaPay)
                </button>
                <button
                  type="button"
                  onClick={() => setPendingPayMethod('personal_dtb')}
                  className={`py-1.5 rounded-lg border font-semibold cursor-pointer ${
                    pendingPayMethod === 'personal_dtb' ? 'bg-emerald-50 border-emerald-600 text-emerald-900' : 'border-slate-200'
                  }`}
                >
                  DTB Bank
                </button>
              </div>
              <div>
                <input
                  name="pendingPayRef"
                  type="text"
                  value={pendingPayRef}
                  onChange={(e) => {
                    setPendingPayRef(e.target.value.toUpperCase());
                    pendingPayFormHook.clearFieldError('pendingPayRef');
                  }}
                  placeholder="Transaction Reference Code (min 6 chars)"
                  className={getInputErrorClass(Boolean(pendingPayFormHook.fieldErrors.pendingPayRef), 'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none')}
                />
                <FormFieldError message={pendingPayFormHook.fieldErrors.pendingPayRef} />
              </div>
              <div>
                <input
                  name="pendingPayPhone"
                  type="text"
                  value={pendingPayPhone}
                  onChange={(e) => {
                    setPendingPayPhone(e.target.value);
                    pendingPayFormHook.clearFieldError('pendingPayPhone');
                  }}
                  placeholder="Payment Phone Number (0712 345 678)"
                  className={getInputErrorClass(Boolean(pendingPayFormHook.fieldErrors.pendingPayPhone), 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                />
                <FormFieldError message={pendingPayFormHook.fieldErrors.pendingPayPhone} />
              </div>
              <FormBannerError message={pendingPayFormHook.fieldErrors.form || pendingPayError} />
              </div>
              <div className="sticky bottom-0 z-10 shrink-0 bg-white border-t border-slate-200 p-3 w-full [&>div]:items-stretch">
                <FormSubmitButton
                  isSubmitting={pendingPayFormHook.isSubmitting || payingPending}
                  isSlow={pendingPayFormHook.isSlow}
                  label="Submit for Billing Verification"
                  loadingLabel="Submitting..."
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg cursor-pointer"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ACTIVE CONSULTATION ROOM MODAL */}
      {activeAppt && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/75 backdrop-blur-xs sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-3xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden shadow-xl flex flex-col">
            <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-200 shrink-0 bg-white rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold text-slate-900 break-words">
                  {activeAppt.professional_name} · <span className="break-all">{activeAppt.appointment_number}</span>
                </h3>
                <p className="text-xs text-slate-500 break-words">
                  {activeAppt.professional_category} · {activeAppt.facility_name} ·{' '}
                  {MODE_LABELS[activeAppt.consultation_mode]} · {activeAppt.scheduled_date} {activeAppt.scheduled_time}
                </p>
              </div>
              <button
                onClick={() => setActiveAppt(null)}
                className="shrink-0 p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {loadingSession ? (
              <div className="py-12 text-center text-xs text-slate-500">Loading secure consultation session...</div>
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-4 sm:p-6 space-y-4">
                {/* Channel Specific Panel — Video URL only shown once confirmed & supplied by practitioner */}
                {activeAppt.consultation_mode === 'video' && (
                  ['confirmed', 'awaiting_consultation', 'in_progress', 'completed'].includes(activeAppt.status) &&
                  (activeSession?.video_room_url || activeAppt.video_room_url) ? (
                    <div className="p-4 bg-slate-900 text-white rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1 flex-1">
                        <div className="text-xs font-bold flex items-center gap-1.5">
                          <Video className="w-4 h-4 text-emerald-400 shrink-0" />
                          <span>
                            {activeAppt.video_platform || 'Telehealth Video Consultation'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-300 font-mono break-all">
                          {activeSession?.video_room_url || activeAppt.video_room_url}
                        </div>
                        {activeAppt.video_instructions && (
                          <div className="text-[11px] text-emerald-200">{activeAppt.video_instructions}</div>
                        )}
                      </div>
                      {activeAppt.status !== 'completed' && (
                        <a
                          href={activeSession?.video_room_url || activeAppt.video_room_url}
                          target="_blank"
                          rel="noreferrer"
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          <span>JOIN CONSULTATION</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  ) : (
                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600 flex items-center gap-2">
                      <Video className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>
                        {activeAppt.status === 'pending_payment_verification'
                          ? 'Your video consultation link will be shared by the practitioner after payment verification is complete.'
                          : 'Your practitioner has not posted the external meeting link yet. You will receive a notification as soon as it is ready.'}
                      </span>
                    </div>
                  )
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
                    {Array.isArray(activeSession?.addenda) && activeSession.addenda.length > 0 && (
                      <div className="pt-2 border-t border-emerald-200 space-y-1.5">
                        <div className="font-bold">Dated Clinical Addenda (Append-Only):</div>
                        {activeSession.addenda.map((add) => (
                          <div key={add.id} className="p-2 bg-white border border-emerald-200 rounded-lg space-y-0.5">
                            <div className="text-[11px] font-semibold text-slate-900">
                              {add.author_name} {add.author_reg_number ? `(${add.author_reg_number})` : ''} · {new Date(add.created_at).toLocaleString()}
                            </div>
                            <div className="text-[11px] text-slate-500">Reason: {add.reason_for_correction}</div>
                            <p className="text-xs text-slate-800">{add.addendum_text}</p>
                          </div>
                        ))}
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

            <form ref={chatFormHook.formRef} onSubmit={handleSendMessage} noValidate className="sticky bottom-0 z-10 bg-white border-t border-slate-200 p-3 space-y-1.5 shrink-0">
              <div className="flex gap-2">
                <input
                  name="chatMessage"
                  type="text"
                  value={chatMessage}
                  onChange={(e) => {
                    setChatMessage(e.target.value);
                    chatFormHook.clearFieldError('chatMessage');
                  }}
                  placeholder="Write a message to your clinician..."
                  className={getInputErrorClass(Boolean(chatFormHook.fieldErrors.chatMessage), 'flex-1 min-w-0 px-3.5 py-2 border rounded-lg text-xs focus:outline-none focus:border-emerald-600')}
                />
                <FormSubmitButton
                  isSubmitting={chatFormHook.isSubmitting || isSendingMessage}
                  isSlow={chatFormHook.isSlow}
                  label="Send"
                  loadingLabel="Sending..."
                  icon={<Send className="w-3.5 h-3.5" />}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs cursor-pointer shrink-0"
                />
              </div>
              <FormFieldError message={chatFormHook.fieldErrors.chatMessage || chatFormHook.fieldErrors.form} />
            </form>
          </div>
        </div>
      )}

      {receiptViewerId && (
        <ThreeLayerDocumentViewerModal
          bookingOrReceiptId={receiptViewerId}
          viewerRole="patient"
          onClose={() => setReceiptViewerId(null)}
        />
      )}
    </div>
  );
};
