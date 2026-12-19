import React, { useEffect, useState } from 'react';
import {
  Stethoscope,
  Users,
  Calendar,
  Clock,
  PhoneCall,
  Video,
  MessageSquare,
  MapPin,
  Plus,
  CheckCircle2,
  AlertTriangle,
  FileCheck,
  Upload,
  ShieldCheck,
  Layers,
  CreditCard,
  BarChart3,
  Settings,
  RefreshCw,
  Send,
  XCircle,
  Lock,
  Mail,
  Loader2,
} from 'lucide-react';
import {
  ConsultationAppointment,
  ConsultationMessageRecord,
  ConsultationMode,
  ConsultationRoom,
  ConsultationSessionRecord,
  CorporateClient,
  FacilityConsultationConfig,
  FacilitySubscription,
  FacilitySubscriptionEntitlement,
  PharmacyTenant,
  ProfessionalAvailabilitySlotRule,
  ProfessionalCategory,
  ProfessionalCredential,
  ProfessionalProfile,
  ProfessionalService,
  StaffLinkageSummary,
  UserSession,
} from '../../types';
import { formatAuthoritativeRoleBadge } from '../../utils/identityDisplay';
import { api } from '../../services/api';
import { useCentreRbac } from '../../context/CentreRbacContext';
import { CorporateManagementView } from '../corporate/CorporateManagementView';
import { FacilityFinanceDashboard } from '../finance/FacilityFinanceDashboard';
import { FacilitySubscriptionBillingView } from '../subscription/FacilitySubscriptionBillingView';
import { CentreStaffRbacView } from './CentreStaffRbacView';
import { CentreClinicalWorkspace } from './CentreClinicalWorkspace';
import { MedicalReceptionWorkspace } from './MedicalReceptionWorkspace';
import { ClinicalTriageWorkspace } from './ClinicalTriageWorkspace';
import {
  ConsultationPostIssuanceBuilder,
  PartnerReferralReceivingDesk,
  PractitionerClinicalResultsInbox,
} from './PostConsultationDocumentsPanel';
import { CounsellingManagementWorkspace } from '../counselling/CounsellingManagementWorkspace';
import { ConsultationCrisisToolkit } from '../counselling/ConsultationCrisisToolkit';
import {
  ConsultationAudioScribePanel,
  ReviewedConsultationDraft,
} from '../clinical/ConsultationAudioScribePanel';
import { SharedClientHistoryList } from '../clinical/SharedClientHistoryList';
import { ProviderDpaCompliancePanel } from '../facility/ProviderDpaCompliancePanel';
import { FacilityNotificationSettingsView } from '../notifications/FacilityNotificationSettingsView';
import {
  useCreateForm,
  checkProfileDuplicatesInSupabase,
  phonesMatchKenyan,
  emitAppToast,
  sanitizeFriendlyErrorMessage,
  FRIENDLY_FORM_ERRORS,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface ProfessionalCentreDashboardProps {
  facility: PharmacyTenant;
  currentUser: UserSession;
  activeTab: string;
  onTabChange: (tab: string) => void;
  onFacilityUpdated?: (facility: PharmacyTenant) => void;
}

const WEEK_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const ProfessionalCentreDashboard: React.FC<ProfessionalCentreDashboardProps> = ({
  facility,
  currentUser,
  activeTab,
  onTabChange,
}) => {
  const { context: rbacContext, can, canViewClinicalNotes } = useCentreRbac();

  const addProfHook = useCreateForm<
    'full_name' | 'category_id' | 'registration_number' | 'licensing_body' | 'consultation_fee_kes' | 'email' | 'phone'
  >({ identifierLabel: 'Registration Number' });
  const uploadCredHook = useCreateForm<'document_name' | 'license_number' | 'issuing_body' | 'data_url'>({
    identifierLabel: 'License / Certificate Number',
  });
  const serviceHook = useCreateForm<'name' | 'duration_minutes' | 'fee_kes'>();
  const editProfHook = useCreateForm<'full_name' | 'registration_number' | 'licensing_body'>({
    identifierLabel: 'Registration Number',
  });
  const govHook = useCreateForm<
    'administrator_email' | 'administrator_phone' | 'clinical_director_email' | 'clinical_director_password'
  >();
  const videoLinkHook = useCreateForm<'video_room_url'>();
  const consultRxHook = useCreateForm<'diagnosis_indication' | 'medications'>();
  const consultAddendumHook = useCreateForm<'reason_for_correction' | 'addendum_text'>();

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [upgradePromptMsg, setUpgradePromptMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [facilitySub, setFacilitySub] = useState<FacilitySubscription | null>(null);
  const [subEntitlements, setSubEntitlements] = useState<FacilitySubscriptionEntitlement | null>(null);
  const [corporateClients, setCorporateClients] = useState<CorporateClient[]>([]);

  const [categories, setCategories] = useState<ProfessionalCategory[]>([]);
  const [professionals, setProfessionals] = useState<Array<ProfessionalProfile & { verification_state?: string }>>([]);
  const [credentials, setCredentials] = useState<
    Array<
      ProfessionalCredential & {
        signed_preview_url?: string;
        signed_download_url?: string;
        is_expired?: boolean;
        days_until_expiry?: number | null;
      }
    >
  >([]);
  const [services, setServices] = useState<ProfessionalService[]>([]);
  const [availability, setAvailability] = useState<ProfessionalAvailabilitySlotRule[]>([]);
  const [appointments, setAppointments] = useState<ConsultationAppointment[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [stats, setStats] = useState<any>({});
  const [mgmtMetrics, setMgmtMetrics] = useState<any | null>(null);
  const [consultationConfig, setConsultationConfig] = useState<FacilityConsultationConfig>({
    physical_enabled: true,
    phone_enabled: true,
    video_enabled: true,
    chat_enabled: true,
    operating_days: [1, 2, 3, 4, 5, 6],
    start_time: '08:00',
    end_time: '18:00',
    default_slot_duration_minutes: 30,
    slot_interval_minutes: 30,
    max_appointments_per_day: 24,
    min_booking_notice_hours: 2,
    max_advance_booking_days: 30,
    break_periods: [],
    public_holidays: [],
    temporary_closures: [],
    reschedule_window_hours: 6,
    cancellation_window_hours: 12,
    reschedule_policy: 'Patients may reschedule at least 6 hours prior.',
    cancellation_policy: 'Cancellations permitted up to 12 hours prior.',
  });
  const [rooms, setRooms] = useState<ConsultationRoom[]>([]);
  const [governance, setGovernance] = useState<{
    facility_code?: string;
    subscription_plan?: string;
    status?: string;
    administrator: { name: string; email: string; phone: string; user_id?: string };
    clinical_director: {
      name?: string;
      reg_number?: string;
      licensing_body?: string;
      category_id?: string;
      email?: string;
      phone?: string;
      user_id?: string;
      professional_id?: string;
    };
    staff_accounts_count?: number;
  } | null>(null);
  const [staffAccounts, setStaffAccounts] = useState<
    Array<{ id: string; name: string; email: string; phone: string; role: string; status: string; last_login?: string }>
  >([]);
  const [staffLinkageSummary, setStaffLinkageSummary] = useState<StaffLinkageSummary | null>(null);

  // Organisation filters
  const [profCategoryFilter, setProfCategoryFilter] = useState<string>('all');
  const [profStatusFilter, setProfStatusFilter] = useState<'all' | 'verified' | 'pending_review' | 'rejected'>('all');
  const [serviceProfFilter, setServiceProfFilter] = useState<string>('all');
  const [apptProfFilter, setApptProfFilter] = useState<string>('all');
  const [apptStatusFilter, setApptStatusFilter] = useState<string>('all');
  const [customerProfFilter, setCustomerProfFilter] = useState<string>('all');

  // Modals
  const [showProfModal, setShowProfModal] = useState(false);
  const [editingProf, setEditingProf] = useState<ProfessionalProfile | null>(null);
  const [resendingInvite, setResendingInvite] = useState(false);
  const [newPracPassword, setNewPracPassword] = useState('');
  const [resettingPracPassword, setResettingPracPassword] = useState(false);
  const [editProfForm, setEditProfForm] = useState({
    full_name: '',
    registration_number: '',
    licensing_body: '',
    consultation_fee_kes: '1500',
    years_experience: '5',
    qualifications: '',
    specializations: '',
    bio: '',
    status: 'active' as 'active' | 'inactive' | 'suspended',
  });
  const [showGovModal, setShowGovModal] = useState(false);
  const [govForm, setGovForm] = useState({
    administrator_name: '',
    administrator_email: '',
    administrator_phone: '',
    clinical_director_prof_id: '',
    clinical_director_name: '',
    clinical_director_reg_number: '',
    clinical_director_licensing_body: '',
    clinical_director_email: '',
    clinical_director_phone: '',
    create_clinical_director_login: false,
    clinical_director_password: '',
  });
  const [profForm, setProfForm] = useState({
    full_name: '',
    title: '',
    category_id: '',
    registration_number: '',
    licensing_body: '',
    years_experience: '5',
    consultation_fee_kes: '1500',
    bio: '',
    qualifications: 'MBChB',
    specializations: 'Primary Healthcare',
    languages: 'English, Swahili',
    physical_enabled: true,
    phone_enabled: true,
    video_enabled: true,
    chat_enabled: true,
    email: '',
    phone: '',
    create_login_account: true,
  });

  const [credModalProf, setCredModalProf] = useState<ProfessionalProfile | null>(null);
  const [credForm, setCredForm] = useState({
    credential_type: 'practice_license' as ProfessionalCredential['credential_type'],
    document_name: 'Annual Practice License',
    license_number: '',
    issuing_body: '',
    issue_date: '',
    expiry_date: '',
    file_name: '',
    data_url: '',
  });
  const [credPreviewDoc, setCredPreviewDoc] = useState<{
    title: string;
    url: string;
    downloadUrl: string;
    mime?: string;
  } | null>(null);
  const [activationInviteInfo, setActivationInviteInfo] = useState<{
    practitioner_name: string;
    activation_token: string;
    activation_url: string;
    expires_at: string;
    security_notice: string;
  } | null>(null);
  const [operationalReviewNotes, setOperationalReviewNotes] = useState<Record<string, string>>({});

  const [showServiceModal, setShowServiceModal] = useState(false);
  const [serviceForm, setServiceForm] = useState({
    professional_id: '',
    service_category: 'consultations',
    name: '',
    description: '',
    duration_minutes: '30',
    fee_kes: '1500',
    supported_modes: ['physical', 'phone', 'video', 'chat'] as ConsultationMode[],
  });

  // Availability editor
  const [availProfId, setAvailProfId] = useState<string>('');
  const [availDraft, setAvailDraft] = useState<Partial<ProfessionalAvailabilitySlotRule>[]>([
    { day_of_week: 1, start_time: '08:00', end_time: '17:00', slot_duration_minutes: 30, allowed_modes: ['physical', 'phone', 'video', 'chat'], consultation_room: 'Consultation Room 1', is_active: true },
  ]);
  const [holidayDraft, setHolidayDraft] = useState({ date: '', name: '' });
  const [closureDraft, setClosureDraft] = useState({ start_date: '', end_date: '', reason: '' });

  // Client Clinical History Modal (Module 8)
  const [clientHistoryModal, setClientHistoryModal] = useState<{
    patientId: string;
    apptContext?: ConsultationAppointment;
    loading: boolean;
    error?: string;
    data: any | null;
  } | null>(null);

  // Encounter / Session Workspace Drawer
  const [activeEncounterAppt, setActiveEncounterAppt] = useState<ConsultationAppointment | null>(null);
  const [encounterSession, setEncounterSession] = useState<ConsultationSessionRecord | null>(null);
  const [encounterMessages, setEncounterMessages] = useState<ConsultationMessageRecord[]>([]);
  const [chatDraft, setChatDraft] = useState('');
  const [completionNotes, setCompletionNotes] = useState({
    confidential_clinical_notes: '',
    customer_summary: '',
    recommendations: '',
    follow_up_date: '',
    follow_up_notes: '',
  });
  const [encounterAudioMeta, setEncounterAudioMeta] = useState<{
    audio_transcript?: string;
    ai_generated_summary?: string;
    ai_transcription_model?: string;
    ai_summary_model?: string;
    consultant_reviewed_at?: string;
    consultant_edited?: boolean;
    share_with_care_team?: boolean;
  } | null>(null);
  // External Video Link form (Module 2)
  const [videoForm, setVideoForm] = useState({
    video_platform: 'Google Meet' as 'Microsoft Teams' | 'Google Meet' | 'Zoom' | 'Other',
    video_room_url: '',
    video_instructions: '',
  });
  // Digital Prescription form inside Encounter (Module 3)
  const [showRxBuilder, setShowRxBuilder] = useState(false);
  const [rxBuilder, setRxBuilder] = useState({
    diagnosis_indication: '',
    general_instructions: '',
    medications: [
      {
        medicine_name: '',
        strength: '',
        dosage: '',
        route: 'Oral',
        frequency: '',
        duration: '',
        quantity: '',
        refill_instructions: '',
        additional_instructions: '',
      },
    ],
  });
  const [issuedRxBanner, setIssuedRxBanner] = useState<{ ref: string; code: string; pdfUrl: string } | null>(null);
  // Dated Addendum on completed consultation (Module 9)
  const [consultAddendumForm, setConsultAddendumForm] = useState({
    reason_for_correction: '',
    addendum_text: '',
    diagnosis_update: '',
    treatment_plan_update: '',
  });

  const notifySuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const loadSeqRef = React.useRef(0);

  const loadDashboard = async () => {
    if (!facility?.id) return;
    const reqSeq = ++loadSeqRef.current;
    const targetFacilityId = facility.id;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [dash, catRes] = await Promise.all([
        api.getFacilityDashboard(targetFacilityId),
        api.getPublicFacilityCategories(),
      ]);
      if (loadSeqRef.current !== reqSeq) return;
      setProfessionals(dash.professionals || []);
      setCredentials(dash.credentials || []);
      setServices(dash.services || []);
      setAvailability(dash.availability || []);
      setAppointments(dash.appointments || []);
      setCustomers(dash.customers || []);
      setStats(dash.stats || {});
      if (dash.organisation_governance) {
        setGovernance(dash.organisation_governance);
        setGovForm({
          administrator_name: dash.organisation_governance.administrator?.name || '',
          administrator_email: dash.organisation_governance.administrator?.email || '',
          administrator_phone: dash.organisation_governance.administrator?.phone || '',
          clinical_director_prof_id: dash.organisation_governance.clinical_director?.professional_id || '',
          clinical_director_name: dash.organisation_governance.clinical_director?.name || '',
          clinical_director_reg_number: dash.organisation_governance.clinical_director?.reg_number || '',
          clinical_director_licensing_body: dash.organisation_governance.clinical_director?.licensing_body || '',
          clinical_director_email: dash.organisation_governance.clinical_director?.email || '',
          clinical_director_phone: dash.organisation_governance.clinical_director?.phone || '',
          create_clinical_director_login: false,
          clinical_director_password: '',
        });
      }
      setStaffAccounts(dash.staff_accounts || []);
      setStaffLinkageSummary((dash as any).staff_linkage_summary || null);
      if (dash.subscription) setFacilitySub(dash.subscription);
      if (dash.subscription_entitlements) setSubEntitlements(dash.subscription_entitlements);
      if (dash.consultation_config) setConsultationConfig(dash.consultation_config);
      setRooms(dash.consultation_rooms || []);
      setCategories(catRes.professional_categories || []);
      if (!profForm.category_id && catRes.professional_categories?.length > 0) {
        setProfForm((prev) => ({
          ...prev,
          category_id: catRes.professional_categories[0].id,
          licensing_body: catRes.professional_categories[0].licensing_body,
        }));
      }
      if (!availProfId && dash.professionals?.length > 0) {
        const ownProf = dash.professionals.find((p) => p.user_id === currentUser.id);
        setAvailProfId((ownProf || dash.professionals[0]).id);
      }
      if (can('corporate_clients', 'READ') || can('patient_registration', 'CREATE')) {
        api
          .getCorporateClients(targetFacilityId)
          .then((res) => {
            if (loadSeqRef.current === reqSeq) setCorporateClients(res.clients || []);
          })
          .catch(() => {});
      }
      if (can('reports', 'READ') || ['centre_owner', 'centre_admin', 'admin', 'superadmin', 'clinical_director'].includes(rbacContext?.role_code || '')) {
        api
          .getCentreManagementDashboard(targetFacilityId)
          .then((res) => {
            if (loadSeqRef.current === reqSeq) setMgmtMetrics(res);
          })
          .catch(() => {});
      }
    } catch (err: any) {
      if (loadSeqRef.current !== reqSeq) return;
      setErrorMsg(sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      if (loadSeqRef.current === reqSeq) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    loadDashboard();
    return () => {
      loadSeqRef.current += 1;
    };
  }, [facility.id]);

  // Keep per-practitioner schedule editor synchronized when switching practitioners
  useEffect(() => {
    if (!availProfId) return;
    const saved = availability.filter((r) => r.professional_id === availProfId);
    if (saved.length > 0) {
      setAvailDraft(saved.map((r) => ({ ...r })));
    } else {
      const prof = professionals.find((p) => p.id === availProfId);
      const defaultModes: ConsultationMode[] = (['physical', 'phone', 'video', 'chat'] as ConsultationMode[]).filter((m) =>
        m === 'physical'
          ? prof?.physical_enabled !== false
          : m === 'phone'
            ? prof?.phone_enabled !== false
            : m === 'video'
              ? prof?.video_enabled !== false
              : prof?.chat_enabled !== false
      );
      setAvailDraft([
        {
          day_of_week: 1,
          start_time: consultationConfig.start_time || '08:00',
          end_time: consultationConfig.end_time || '17:00',
          slot_duration_minutes: consultationConfig.default_slot_duration_minutes || 30,
          allowed_modes: defaultModes.length > 0 ? defaultModes : ['physical', 'phone', 'video', 'chat'],
          consultation_room: rooms[0]?.name || 'Consultation Room 1',
          is_active: true,
        },
      ]);
    }
  }, [availProfId, availability]);

  const handleAddProfessional = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const ok = addProfHook.validateFields([
      { field: 'full_name', value: profForm.full_name, required: true },
      { field: 'category_id', value: profForm.category_id, required: true },
      { field: 'registration_number', value: profForm.registration_number, required: true },
      { field: 'licensing_body', value: profForm.licensing_body, required: true },
      {
        field: 'consultation_fee_kes',
        value: profForm.consultation_fee_kes,
        required: true,
        custom: (v) => (Number(v) < 0 || Number.isNaN(Number(v)) ? 'Enter a valid fee amount' : null),
      },
      { field: 'email', value: profForm.email, type: 'email' },
      { field: 'phone', value: profForm.phone, type: 'phone' },
    ]);
    if (!ok) return;

    const cleanReg = profForm.registration_number.trim().toLowerCase();
    if (professionals.some((p) => (p.registration_number || '').trim().toLowerCase() === cleanReg)) {
      addProfHook.failField('registration_number', FRIENDLY_FORM_ERRORS.duplicateIdentifier('Registration Number'));
      return;
    }

    const cleanEmail = profForm.email.trim().toLowerCase();
    if (
      cleanEmail &&
      (professionals.some((p) => (p.email || '').trim().toLowerCase() === cleanEmail) ||
        staffAccounts.some((sa) => (sa.email || '').trim().toLowerCase() === cleanEmail))
    ) {
      addProfHook.failField('email', FRIENDLY_FORM_ERRORS.DUPLICATE_EMAIL);
      return;
    }

    const cleanPhone = profForm.phone.trim();
    if (
      cleanPhone &&
      (professionals.some((p) => phonesMatchKenyan(p.phone, cleanPhone)) ||
        staffAccounts.some((sa) => phonesMatchKenyan(sa.phone, cleanPhone)))
    ) {
      addProfHook.failField('phone', FRIENDLY_FORM_ERRORS.DUPLICATE_PHONE);
      return;
    }

    await addProfHook.runSubmit(
      async () => {
        if (cleanPhone || cleanEmail) {
          const dup = await checkProfileDuplicatesInSupabase({
            phone: cleanPhone || undefined,
            email: cleanEmail || undefined,
          });
          if (dup.duplicateField) {
            addProfHook.setFieldError(dup.duplicateField, dup.message || FRIENDLY_FORM_ERRORS.UNKNOWN);
            addProfHook.focusField(dup.duplicateField);
            emitAppToast(dup.message || FRIENDLY_FORM_ERRORS.UNKNOWN, 'error');
            return;
          }
        }

        const res = await api.createFacilityProfessional(facility.id, {
          ...profForm,
          full_name: profForm.full_name.trim(),
          registration_number: profForm.registration_number.trim(),
          licensing_body: profForm.licensing_body.trim(),
          email: cleanEmail,
          phone: cleanPhone,
          years_experience: Number(profForm.years_experience) || 1,
          consultation_fee_kes: Number(profForm.consultation_fee_kes) || 1000,
        });
        setShowProfModal(false);
        addProfHook.resetFormState();
        setProfForm((prev) => ({
          ...prev,
          full_name: '',
          title: '',
          registration_number: '',
          years_experience: '5',
          consultation_fee_kes: '1500',
          bio: '',
          email: '',
          phone: '',
        }));
        if (res.activation_invite) {
          setActivationInviteInfo({
            practitioner_name: res.professional.full_name,
            ...res.activation_invite,
          });
        }
        emitAppToast(`Practitioner ${res.professional.full_name} created successfully`, 'success');
        notifySuccess(
          `Added ${res.professional.full_name} (${res.professional.category_name}). Activation & verification workflow initialized.`
        );
        loadDashboard();
      },
      {
        showErrorToast: false,
        onError: (mapped) => {
          if (
            mapped.code === 'PRACTITIONER_SEAT_LIMIT_REACHED' ||
            mapped.code === 'SUBSCRIPTION_RESTRICTED' ||
            mapped.message.includes('PRACTITIONER_SEAT_LIMIT_REACHED') ||
            mapped.message.includes('SUBSCRIPTION_RESTRICTED')
          ) {
            setShowProfModal(false);
            setUpgradePromptMsg(mapped.message);
          } else if (mapped.field) {
            addProfHook.setFieldError(mapped.field as any, mapped.message);
            addProfHook.focusField(mapped.field);
            emitAppToast(mapped.message, 'error');
          } else {
            addProfHook.setFieldError('form', mapped.message);
            emitAppToast(mapped.message, 'error');
          }
        },
      }
    );
  };

  const handleUploadCredential = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!credModalProf) return;
    setErrorMsg(null);
    const ok = uploadCredHook.validateFields([
      { field: 'document_name', value: credForm.document_name, required: true },
      { field: 'license_number', value: credForm.license_number, required: true },
      { field: 'issuing_body', value: credForm.issuing_body, required: true },
      {
        field: 'data_url',
        value: credForm.data_url,
        required: true,
        requiredMessage: 'Please select a PDF, PNG, or JPEG file (max 10 MB).',
      },
    ]);
    if (!ok) return;

    await uploadCredHook.runSubmit(async () => {
      await api.uploadProfessionalCredential(facility.id, credModalProf.id, {
        ...credForm,
        file_name: credForm.file_name || 'practitioner_credential.pdf',
      });
      const profName = credModalProf.full_name;
      setCredModalProf(null);
      uploadCredHook.resetFormState();
      emitAppToast(`Credential document for ${profName} uploaded successfully`, 'success');
      notifySuccess(`Uploaded credential document for ${profName}. Submitted for verification.`);
      loadDashboard();
    });
  };

  const handleOperationalReview = async (
    prof: ProfessionalProfile,
    action: 'approve' | 'reject' | 'request_info'
  ) => {
    setErrorMsg(null);
    const notes = (operationalReviewNotes[prof.id] || '').trim();
    if ((action === 'reject' || action === 'request_info') && notes.length < 5) {
      setErrorMsg(`Please enter a clear reason/note (min 5 characters) before ${action.replace('_', ' ')}.`);
      return;
    }
    try {
      await api.operationalReviewProfessional(facility.id, prof.id, {
        action,
        notes: notes || `Operational review (${action}) by ${currentUser.name}`,
      });
      notifySuccess(`Updated practitioner ${prof.full_name}: ${action.replace('_', ' ').toUpperCase()}.`);
      loadDashboard();
    } catch (err: any) {
      setErrorMsg(sanitizeFriendlyErrorMessage(err?.message));
    }
  };

  const handleToggleProfMode = async (prof: ProfessionalProfile, field: 'physical_enabled' | 'phone_enabled' | 'video_enabled' | 'chat_enabled') => {
    try {
      await api.updateFacilityProfessional(facility.id, prof.id, { [field]: !prof[field] });
      loadDashboard();
    } catch (err: any) {
      setErrorMsg(sanitizeFriendlyErrorMessage(err?.message));
    }
  };

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = serviceHook.validateFields([
      { field: 'name', value: serviceForm.name, required: true },
      {
        field: 'duration_minutes',
        value: serviceForm.duration_minutes,
        custom: (v) => (Number(v) < 5 ? 'Duration must be at least 5 minutes' : null),
      },
      {
        field: 'fee_kes',
        value: serviceForm.fee_kes,
        custom: (v) => (Number(v) < 0 ? 'Fee cannot be negative' : null),
      },
    ]);
    if (!ok) return;

    await serviceHook.runSubmit(async () => {
      const savedName = serviceForm.name.trim();
      await api.createFacilityService(facility.id, {
        professional_id: serviceForm.professional_id || undefined,
        service_category: serviceForm.service_category,
        name: savedName,
        description: serviceForm.description,
        duration_minutes: Number(serviceForm.duration_minutes) || 30,
        fee_kes: Number(serviceForm.fee_kes) || 0,
        supported_modes: serviceForm.supported_modes,
      });
      setShowServiceModal(false);
      serviceHook.resetFormState();
      setServiceForm({
        professional_id: '',
        service_category: 'consultations',
        name: '',
        description: '',
        duration_minutes: '30',
        fee_kes: '1500',
        supported_modes: ['physical', 'phone', 'video', 'chat'],
      });
      emitAppToast(`Service ${savedName} created successfully`, 'success');
      notifySuccess('Consultation service saved.');
      loadDashboard();
    });
  };

  const handleSaveFacilityConfig = async () => {
    try {
      await api.updateFacilityConsultationConfig(facility.id, {
        consultation_config: consultationConfig,
        consultation_rooms: rooms,
      });
      notifySuccess('Saved facility physical & virtual consultation settings.');
      loadDashboard();
    } catch (err: any) {
      setErrorMsg(sanitizeFriendlyErrorMessage(err?.message));
    }
  };

  const handleSaveProfAvailability = async () => {
    if (!availProfId) return;
    try {
      await api.saveProfessionalAvailability(facility.id, availProfId, availDraft);
      notifySuccess('Saved practitioner availability schedule slots.');
      loadDashboard();
    } catch (err: any) {
      setErrorMsg(sanitizeFriendlyErrorMessage(err?.message));
    }
  };

  const handleSaveGovernance = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const ok = govHook.validateFields([
      { field: 'administrator_email', value: govForm.administrator_email, type: 'email' },
      { field: 'administrator_phone', value: govForm.administrator_phone, type: 'phone' },
      {
        field: 'clinical_director_email',
        value: govForm.clinical_director_email,
        required: govForm.create_clinical_director_login,
        type: 'email',
      },
      ...(govForm.create_clinical_director_login && govForm.clinical_director_password.trim()
        ? [{ field: 'clinical_director_password' as const, value: govForm.clinical_director_password, type: 'password' as const }]
        : []),
    ]);
    if (!ok) return;

    await govHook.runSubmit(async () => {
      await api.updateFacilityGovernance(facility.id, govForm);
      setShowGovModal(false);
      govHook.resetFormState();
      emitAppToast('Organisation governance updated successfully', 'success');
      notifySuccess('Updated Organisation Governance (Facility Administrator & Clinical Director).');
      loadDashboard();
    });
  };

  const handleResendPractitionerInvite = async () => {
    if (!editingProf) return;
    setResendingInvite(true);
    try {
      const res = await api.resendPractitionerInvite(facility.id, editingProf.id);
      emitAppToast(res.message || 'Activation invite resent successfully.', 'success');
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message) || 'Failed to resend invite.', 'error');
    } finally {
      setResendingInvite(false);
    }
  };

  const handleQuickResendInvite = async (prof: ProfessionalProfile) => {
    setResendingInvite(true);
    try {
      const res = await api.resendPractitionerInvite(facility.id, prof.id);
      emitAppToast(res.message || `Activation invite resent to ${prof.email || prof.full_name}.`, 'success');
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message) || 'Failed to resend invite.', 'error');
    } finally {
      setResendingInvite(false);
    }
  };

  const handleResetPractitionerPassword = async () => {
    if (!editingProf || !newPracPassword || newPracPassword.length < 6) {
      emitAppToast('Please enter a valid new password (min 6 characters).', 'error');
      return;
    }
    setResettingPracPassword(true);
    try {
      const res = await api.resetPractitionerPassword(facility.id, editingProf.id, newPracPassword);
      emitAppToast(res.message || 'Practitioner password reset successfully.', 'success');
      setNewPracPassword('');
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message) || 'Failed to reset password.', 'error');
    } finally {
      setResettingPracPassword(false);
    }
  };

  const handleUpdatePractitioner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProf) return;
    setErrorMsg(null);
    const ok = editProfHook.validateFields([
      { field: 'full_name', value: editProfForm.full_name, required: true },
      { field: 'registration_number', value: editProfForm.registration_number, required: true },
      { field: 'licensing_body', value: editProfForm.licensing_body, required: true },
    ]);
    if (!ok) return;

    const cleanReg = editProfForm.registration_number.trim().toLowerCase();
    if (
      professionals.some(
        (p) => p.id !== editingProf.id && (p.registration_number || '').trim().toLowerCase() === cleanReg
      )
    ) {
      editProfHook.failField('registration_number', FRIENDLY_FORM_ERRORS.duplicateIdentifier('Registration Number'));
      return;
    }

    await editProfHook.runSubmit(async () => {
      const updatedName = editProfForm.full_name.trim();
      await api.updateFacilityProfessional(facility.id, editingProf.id, {
        full_name: updatedName,
        registration_number: editProfForm.registration_number.trim(),
        licensing_body: editProfForm.licensing_body.trim(),
        consultation_fee_kes: Math.max(0, Number(editProfForm.consultation_fee_kes) || 0),
        years_experience: Math.max(0, Number(editProfForm.years_experience) || 0),
        qualifications: editProfForm.qualifications
          .split(',')
          .map((q) => q.trim())
          .filter(Boolean),
        specializations: editProfForm.specializations
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        bio: editProfForm.bio.trim(),
        status: editProfForm.status,
      });
      setEditingProf(null);
      editProfHook.resetFormState();
      emitAppToast(`Practitioner ${updatedName} updated successfully`, 'success');
      notifySuccess(`Updated profile for ${updatedName}.`);
      loadDashboard();
    });
  };

  const handleAppointClinicalDirector = async (prof: ProfessionalProfile) => {
    setErrorMsg(null);
    try {
      await api.updateFacilityGovernance(facility.id, { clinical_director_prof_id: prof.id });
      notifySuccess(`Appointed ${prof.full_name} as Clinical Director for ${facility.name}.`);
      loadDashboard();
    } catch (err: any) {
      setErrorMsg(sanitizeFriendlyErrorMessage(err?.message));
    }
  };

  const handleToggleServiceActive = async (svc: ProfessionalService) => {
    try {
      await api.updateFacilityService(facility.id, svc.id, { is_active: !svc.is_active });
      loadDashboard();
    } catch (err: any) {
      setErrorMsg(sanitizeFriendlyErrorMessage(err?.message));
    }
  };

  const handleDeleteService = async (svc: ProfessionalService) => {
    try {
      await api.deleteFacilityService(facility.id, svc.id);
      notifySuccess(`Removed service "${svc.name}".`);
      loadDashboard();
    } catch (err: any) {
      setErrorMsg(sanitizeFriendlyErrorMessage(err?.message));
    }
  };

  const openClientHistory = async (patientId: string, apptContext?: ConsultationAppointment) => {
    setClientHistoryModal({ patientId, apptContext, loading: true, data: null });
    try {
      const res = await api.getClientClinicalHistory(facility.id, patientId);
      setClientHistoryModal({ patientId, apptContext, loading: false, data: res });
    } catch (err: any) {
      setClientHistoryModal({
        patientId,
        apptContext,
        loading: false,
        error: sanitizeFriendlyErrorMessage(err?.message),
        data: null,
      });
    }
  };

  const openEncounter = async (appt: ConsultationAppointment) => {
    setActiveEncounterAppt(appt);
    setShowRxBuilder(false);
    setIssuedRxBanner(null);
    videoLinkHook.resetFormState();
    consultRxHook.resetFormState();
    consultAddendumHook.resetFormState();
    setConsultAddendumForm({
      reason_for_correction: '',
      addendum_text: '',
      diagnosis_update: '',
      treatment_plan_update: '',
    });
    setVideoForm({
      video_platform: (appt.video_platform as any) || 'Google Meet',
      video_room_url: appt.video_room_url || '',
      video_instructions: appt.video_instructions || '',
    });
    try {
      const res = await api.getConsultationSession(appt.id);
      setEncounterSession(res.session);
      setEncounterMessages(res.messages || []);
      setEncounterAudioMeta(
        res.session?.audio_transcript
          ? {
              audio_transcript: res.session.audio_transcript,
              ai_generated_summary: res.session.ai_generated_summary,
              ai_transcription_model: res.session.ai_transcription_model,
              ai_summary_model: res.session.ai_summary_model,
              consultant_reviewed_at: res.session.consultant_reviewed_at,
              consultant_edited: res.session.consultant_edited,
              share_with_care_team: res.session.share_with_care_team,
            }
          : null
      );
      setCompletionNotes({
        confidential_clinical_notes: res.session?.confidential_clinical_notes || '',
        customer_summary: res.session?.customer_summary || appt.customer_summary || '',
        recommendations: (res.session?.recommendations || []).join(', '),
        follow_up_date: res.session?.follow_up_date || appt.follow_up_date || '',
        follow_up_notes: res.session?.follow_up_notes || appt.follow_up_notes || '',
      });
    } catch (err: any) {
      setErrorMsg(sanitizeFriendlyErrorMessage(err?.message));
    }
  };

  const handleSaveVideoLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEncounterAppt) return;
    setErrorMsg(null);
    const ok = videoLinkHook.validateFields([
      {
        field: 'video_room_url',
        value: videoForm.video_room_url,
        required: true,
        custom: (v) =>
          /^https?:\/\/\S+/i.test(String(v || '').trim())
            ? null
            : 'Enter a valid meeting link starting with https:// or http://',
      },
    ]);
    if (!ok) return;

    await videoLinkHook.runSubmit(async () => {
      const res = await api.putVideoLink(activeEncounterAppt.id, {
        video_platform: videoForm.video_platform,
        video_room_url: videoForm.video_room_url.trim(),
        video_instructions: videoForm.video_instructions.trim() || undefined,
      });
      setActiveEncounterAppt(res.appointment);
      emitAppToast('Video meeting link saved successfully', 'success');
      notifySuccess(`Saved ${videoForm.video_platform} meeting link for ${activeEncounterAppt.customer_name}.`);
      loadDashboard();
    });
  };

  const handleIssueConsultationRx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEncounterAppt) return;
    setErrorMsg(null);
    const hasValidMedication = rxBuilder.medications.every(
      (m) =>
        m.medicine_name.trim() &&
        m.strength.trim() &&
        m.dosage.trim() &&
        m.frequency.trim() &&
        m.duration.trim() &&
        m.quantity.trim()
    );
    const ok = consultRxHook.validateFields([
      { field: 'diagnosis_indication', value: rxBuilder.diagnosis_indication, required: true },
      {
        field: 'medications',
        value: hasValidMedication ? 'ok' : '',
        custom: () =>
          hasValidMedication
            ? null
            : 'Please complete medicine name, strength, dosage, frequency, duration, and quantity for all items.',
      },
    ]);
    if (!ok) return;

    await consultRxHook.runSubmit(async () => {
      const res = await api.issueConsultationPrescription(activeEncounterAppt.id, {
        diagnosis_indication: rxBuilder.diagnosis_indication.trim() || 'Clinical consultation evaluation',
        general_instructions: rxBuilder.general_instructions.trim() || undefined,
        medications: rxBuilder.medications,
      });
      setIssuedRxBanner({
        ref: res.prescription.prescription_reference,
        code: res.prescription.verification_code,
        pdfUrl: res.pdf_download_url || api.getPrescriptionPdfUrl(res.prescription.id),
      });
      setShowRxBuilder(false);
      consultRxHook.resetFormState();
      emitAppToast(`Digital Prescription ${res.prescription.prescription_reference} issued successfully`, 'success');
      notifySuccess(`Digital Prescription ${res.prescription.prescription_reference} issued & PDF generated.`);
      openEncounter(activeEncounterAppt);
      loadDashboard();
    });
  };

  const handleAppendConsultAddendum = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEncounterAppt) return;
    setErrorMsg(null);
    const ok = consultAddendumHook.validateFields([
      {
        field: 'reason_for_correction',
        value: consultAddendumForm.reason_for_correction,
        required: true,
        custom: (v) =>
          String(v || '').trim().length < 5 ? 'Please enter at least 5 characters explaining the reason.' : null,
      },
      {
        field: 'addendum_text',
        value: consultAddendumForm.addendum_text,
        required: true,
        custom: (v) =>
          String(v || '').trim().length < 5 ? 'Please enter at least 5 characters of clinical addendum details.' : null,
      },
    ]);
    if (!ok) return;

    await consultAddendumHook.runSubmit(async () => {
      const res = await api.appendConsultationAddendum(activeEncounterAppt.id, {
        reason_for_correction: consultAddendumForm.reason_for_correction.trim(),
        addendum_text: consultAddendumForm.addendum_text.trim(),
        diagnosis_update: consultAddendumForm.diagnosis_update.trim() || undefined,
        treatment_plan_update: consultAddendumForm.treatment_plan_update.trim() || undefined,
      });
      if (res.session) setEncounterSession(res.session);
      setConsultAddendumForm({
        reason_for_correction: '',
        addendum_text: '',
        diagnosis_update: '',
        treatment_plan_update: '',
      });
      consultAddendumHook.resetFormState();
      emitAppToast('Clinical addendum saved successfully', 'success');
      notifySuccess('Timestamped clinical addendum permanently appended.');
    });
  };

  const handleSendEncounterMessage = async () => {
    if (!activeEncounterAppt || !chatDraft.trim()) return;
    try {
      const res = await api.sendConsultationMessage(activeEncounterAppt.id, chatDraft.trim());
      setEncounterMessages((prev) => [...prev, res.message]);
      setChatDraft('');
      loadDashboard();
    } catch (err: any) {
      setErrorMsg(sanitizeFriendlyErrorMessage(err?.message));
    }
  };

  const handleTriggerPhone = async (appt: ConsultationAppointment) => {
    try {
      const res = await api.triggerConsultationPhoneCall(appt.id);
      notifySuccess(res.message);
      loadDashboard();
      if (activeEncounterAppt?.id === appt.id) openEncounter(res.appointment);
    } catch (err: any) {
      setErrorMsg(sanitizeFriendlyErrorMessage(err?.message));
    }
  };

  const handleCompleteConsultation = async () => {
    if (!activeEncounterAppt) return;
    if (completionNotes.confidential_clinical_notes.trim().length < 5) {
      setErrorMsg('Confidential clinical notes (min 5 characters) are mandatory before completing consultation.');
      return;
    }
    if (completionNotes.customer_summary.trim().length < 5) {
      setErrorMsg('Patient-facing consultation summary (min 5 characters) is mandatory before completing consultation.');
      return;
    }
    try {
      await api.updateConsultationStatus(activeEncounterAppt.id, {
        status: 'completed',
        confidential_clinical_notes: completionNotes.confidential_clinical_notes.trim(),
        customer_summary: completionNotes.customer_summary.trim(),
        recommendations: completionNotes.recommendations
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        follow_up_date: completionNotes.follow_up_date || undefined,
        follow_up_notes: completionNotes.follow_up_notes || undefined,
        ...(encounterAudioMeta || {}),
      });
      notifySuccess(`Consultation ${activeEncounterAppt.appointment_number} completed, locked, and summary published.`);
      setActiveEncounterAppt(null);
      setEncounterAudioMeta(null);
      loadDashboard();
    } catch (err: any) {
      setErrorMsg(sanitizeFriendlyErrorMessage(err?.message));
    }
  };

  const handleNonClinicalAppointmentStatus = async (
    appt: ConsultationAppointment,
    status: 'confirmed' | 'in_progress' | 'cancelled'
  ) => {
    setErrorMsg(null);
    try {
      await api.updateConsultationStatus(appt.id, { status });
      const label =
        status === 'in_progress'
          ? `Patient checked in and consultation started (${appt.appointment_number}).`
          : `Appointment ${appt.appointment_number} marked ${status.toUpperCase()}.`;
      notifySuccess(label);
      loadDashboard();
    } catch (err: any) {
      setErrorMsg(sanitizeFriendlyErrorMessage(err?.message));
    }
  };

  const handleCheckInAndStartConsultation = async (appt: ConsultationAppointment) => {
    if (canViewClinicalNotes && can('clinical_consultations', 'READ')) {
      await openEncounter(appt);
      return;
    }
    await handleNonClinicalAppointmentStatus(appt, 'in_progress');
  };

  // Delegate Subscription & Billing tab directly
  if (activeTab === 'settings:subscription' || activeTab === 'subscription') {
    if (!can('settings', 'READ') && !can('billing', 'READ')) {
      return (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-600 space-y-2">
          <Lock className="w-7 h-7 text-rose-600 mx-auto" />
          <p className="font-bold text-slate-900">Subscription Settings Restricted</p>
          <p>Your assigned role ({rbacContext?.role_display_name || currentUser.role}) does not include subscription administration rights.</p>
        </div>
      );
    }
    return (
      <FacilitySubscriptionBillingView
        facilityId={facility.id}
        facilityName={facility.name}
        onSubscriptionUpdated={loadDashboard}
      />
    );
  }

  // Delegate Finance tabs directly to reusable FacilityFinanceDashboard
  if (activeTab.startsWith('finance')) {
    if (!can('billing', 'READ') && !can('payments', 'READ')) {
      return (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-600 space-y-2">
          <Lock className="w-7 h-7 text-rose-600 mx-auto" />
          <p className="font-bold text-slate-900">Financial Workspace Restricted</p>
          <p>Your assigned role ({rbacContext?.role_display_name || currentUser.role}) does not permit access to billing or treasury modules.</p>
        </div>
      );
    }
    return (
      <FacilityFinanceDashboard
        facilityId={facility.id}
        facilityName={facility.name}
        activeSubTab={activeTab}
        onSubTabChange={onTabChange}
      />
    );
  }

  // Delegate Corporate tabs directly to reusable CorporateManagementView
  if (activeTab.startsWith('corporate')) {
    if (
      !can('corporate_clients', 'READ') &&
      !can('employee_enrolment', 'READ') &&
      !can('corporate_wellness', 'READ')
    ) {
      return (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-600 space-y-2">
          <Lock className="w-7 h-7 text-rose-600 mx-auto" />
          <p className="font-bold text-slate-900">Corporate Accounts Restricted</p>
          <p>Your assigned role ({rbacContext?.role_display_name || currentUser.role}) cannot access corporate accounts or benefit reports.</p>
        </div>
      );
    }
    const initialSub =
      activeTab === 'corporate:members'
        ? 'members'
        : activeTab === 'corporate:billing'
          ? 'billing'
          : activeTab === 'corporate:analytics'
            ? 'analytics'
            : activeTab === 'corporate:wellness'
              ? 'wellness'
              : 'clients';
    return (
      <CorporateManagementView
        facilityId={facility.id}
        facilityName={facility.name}
        facilityType="professional_centre"
        initialSubTab={initialSub}
        onOpenSubscription={() => onTabChange('settings:subscription')}
      />
    );
  }

  // Delegate Centre RBAC, Departments & Immutable Audit Logs
  if (
    activeTab === 'centre:staff_rbac' ||
    activeTab === 'centre:departments' ||
    activeTab === 'centre:audit_logs'
  ) {
    const initialView =
      activeTab === 'centre:departments'
        ? 'departments'
        : activeTab === 'centre:audit_logs'
          ? 'audit_logs'
          : 'staff';
    return (
      <CentreStaffRbacView
        facilityId={facility.id}
        facilityName={facility.name}
        initialView={initialView}
      />
    );
  }

  // Medical Reception & Duplicate-Safe Unified Intake
  if (activeTab === 'centre:reception') {
    return (
      <MedicalReceptionWorkspace
        facility={facility}
        currentUser={currentUser}
        professionals={professionals}
        onNavigateTab={onTabChange}
      />
    );
  }

  // Dedicated Clinical Triage Desk (§4.1 - §4.8)
  if (activeTab === 'centre:triage') {
    return (
      <ClinicalTriageWorkspace
        facility={facility}
        professionals={professionals}
      />
    );
  }

  // Delegate Patients / Intake Triage & Clinical Workspace
  if (activeTab === 'centre:patients' || activeTab === 'centre:clinical') {
    return (
      <CentreClinicalWorkspace
        facilityId={facility.id}
        facilityName={facility.name}
        mode={activeTab === 'centre:patients' ? 'patients' : 'clinical'}
        professionals={professionals}
        corporateClients={corporateClients}
        onCheckInAndStartConsultation={async (appointmentId) => {
          setErrorMsg(null);
          await api.updateConsultationStatus(appointmentId, { status: 'in_progress' });
          await loadDashboard();
        }}
      />
    );
  }

  if (activeTab === 'clinical_results_inbox') {
    return <PractitionerClinicalResultsInbox facilityId={facility.id} />;
  }

  if (activeTab === 'referrals_receiving') {
    return <PartnerReferralReceivingDesk facilityId={facility.id} />;
  }

  if (activeTab === 'centre:compliance_dpa') {
    return (
      <ProviderDpaCompliancePanel
        facilityId={facility.id}
        facilityName={facility.name}
        currentUser={currentUser}
        onUpdated={loadDashboard}
      />
    );
  }

  const facilityServiceCategories = (facility as any)?.service_categories || (facility as any)?.service_entitlements || [];
  const hasCounsellingEntitlement =
    (facility as any)?.facility_category === 'counselling_therapy' ||
    facilityServiceCategories.includes('counselling') ||
    facilityServiceCategories.includes('counselling_therapy') ||
    facilityServiceCategories.includes('psychology') ||
    (/counsell|psycholog|therapy|mental health/i.test(facility?.name || ''));

  if (activeTab.startsWith('counselling:')) {
    if (!hasCounsellingEntitlement) {
      return (
        <div className="bg-white rounded-xl border border-rose-200 p-8 text-center space-y-3">
          <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
          <h3 className="text-sm font-bold text-slate-900">Access Denied: Counselling Management Entitlement Required</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            This facility ({facility.name}) does not have Counselling Services enabled in its approved onboarding service categories. Please contact SuperAdmin to request an additional service entitlement.
          </p>
        </div>
      );
    }
    return (
      <CounsellingManagementWorkspace
        facility={facility}
        currentUser={currentUser}
        activeTab={activeTab}
        onTabChange={onTabChange}
        professionals={professionals}
        corporateClients={corporateClients}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Professional Centre / Organisation · {facility.pharmacy_code} · {facility.practice_mode === 'individual' ? 'Individual Practice' : 'Corporate /Multi-Professional Centre'} · {facility.county}
          </p>
          <h1 className="text-xl font-bold text-slate-900 mt-0.5">{facility.name}</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Signed in as <strong className="text-slate-800">{currentUser.name}</strong> (
            {currentUser.role_display ||
              formatAuthoritativeRoleBadge({
                role: rbacContext?.role_code || currentUser.role,
                practitionerSubtype: rbacContext?.practitioner_subtype || currentUser.clinical_discipline || currentUser.practitioner_subtype,
                facilityType: facility.facility_type,
              })}
            ) · Email: <span className="font-mono">{currentUser.email}</span> · Unified Subscription:{' '}
            <strong className="uppercase text-emerald-700">{facility.subscription_plan || 'STANDARD'}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadDashboard}
            className="px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync</span>
          </button>
          {can('staff_management', 'READ') && (
            <button
              type="button"
              onClick={() => onTabChange('centre:staff_rbac')}
              className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-slate-700" />
              <span>Staff &amp; RBAC</span>
            </button>
          )}
          {can('facility_management', 'UPDATE') && (
            <button
              type="button"
              onClick={() => {
                govHook.resetFormState();
                setShowGovModal(true);
              }}
              className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Governance</span>
            </button>
          )}
          {can('practitioner_management', 'CREATE') && (
            <button
              type="button"
              onClick={() => {
                addProfHook.resetFormState();
                setShowProfModal(true);
              }}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Practitioner</span>
            </button>
          )}
        </div>
      </div>

      {upgradePromptMsg && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Subscription Upgrade or Extra Seat Required</p>
              <p className="mt-0.5">{upgradePromptMsg}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setUpgradePromptMsg(null)}
              className="px-3 py-1.5 border border-amber-300 rounded-lg font-semibold cursor-pointer"
            >
              Dismiss
            </button>
            <button
              type="button"
              onClick={() => {
                setUpgradePromptMsg(null);
                onTabChange('settings:subscription');
              }}
              className="px-3.5 py-1.5 bg-slate-900 text-white rounded-lg font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Manage Subscription &amp; Seats
            </button>
          </div>
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="font-semibold cursor-pointer">
            Dismiss
          </button>
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* OVERVIEW */}
      {(activeTab === 'dashboard' || activeTab === 'centre:overview') && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Verified Practitioners', value: `${stats.verified_professionals || 0} / ${stats.total_professionals || 0}`, sub: `${stats.pending_verification || 0} pending credential review` },
              { label: 'Upcoming Consultations', value: String(stats.upcoming_appointments || 0), sub: `${stats.completed_consultations || 0} completed · ${stats.follow_ups_scheduled || 0} follow-ups` },
              { label: 'Active Clinical Services', value: String(stats.active_services || 0), sub: 'Physical & Virtual modes enabled' },
              ...(can('billing', 'READ') || can('reports', 'READ')
                ? [
                    {
                      label: 'Consultation Revenue',
                      value: `KES ${(stats.consultation_revenue_kes || 0).toLocaleString()}`,
                      sub: `${stats.active_corporate_clients || 0} active corporate accounts`,
                    },
                  ]
                : [
                    {
                      label: 'Operational Scope',
                      value: rbacContext?.role_display_name || 'Centre Staff',
                      sub: canViewClinicalNotes ? 'Clinical clearance active' : 'Non-clinical privacy mode',
                    },
                  ]),
            ].map((card) => (
              <div key={card.label} className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{card.label}</p>
                <p className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-1">{card.value}</p>
                <p className="text-[11px] text-slate-500 mt-1">{card.sub}</p>
              </div>
            ))}
          </div>

          {/* Organisation Structure & Multi-Practitioner Roster Overview */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Organisation Governance &amp; Multi-Specialty Structure
                </h3>
                <p className="text-xs text-slate-500">
                  One facility account and subscription governing independently licensed practitioners, credentials, schedules, services, and patient care.
                </p>
              </div>
              {can('facility_management', 'UPDATE') && (
                <button
                  type="button"
                  onClick={() => {
                    govHook.resetFormState();
                    setShowGovModal(true);
                  }}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Assign Roles &amp; Governance
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  One Facility Account &amp; Subscription
                </p>
                <p className="font-bold text-slate-900 text-sm">{facility.name}</p>
                <p className="font-mono text-[11px] text-slate-600">
                  {facility.pharmacy_code} · Plan: {(facility.subscription_plan || 'standard').toUpperCase()}
                </p>
                <p className="text-[11px] text-emerald-700 font-medium">
                  {staffLinkageSummary?.linked_auth_accounts ?? staffAccounts.length} linked login account(s) under{' '}
                  {staffLinkageSummary?.subscription_count ?? 1} subscription
                </p>
                {staffLinkageSummary && (
                  <p className="text-[10px] text-slate-500">
                    {staffLinkageSummary.active_accounts} active · {staffLinkageSummary.pending_invitations} pending invitation
                  </p>
                )}
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Administrator · Facility Management
                </p>
                <p className="font-bold text-slate-900 text-sm">
                  {governance?.administrator?.name || facility.administrator_name || 'Centre Administrator'}
                </p>
                <p className="text-[11px] text-slate-600">
                  {governance?.administrator?.email || facility.email}
                </p>
                <p className="text-[11px] text-slate-500">
                  Manages subscription, rooms, corporate wellness &amp; staff accounts
                </p>
              </div>

              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                  Clinical Director · Clinical Oversight
                </p>
                <p className="font-bold text-slate-900 text-sm">
                  {governance?.clinical_director?.name || facility.clinical_director_name || facility.superintendent_name || 'Unassigned'}
                </p>
                <p className="text-[11px] font-mono text-slate-700">
                  {governance?.clinical_director?.licensing_body || facility.licensing_body || 'Council'} ·{' '}
                  {governance?.clinical_director?.reg_number || facility.clinical_director_reg_number || facility.superintendent_reg_number || 'Pending'}
                </p>
                <p className="text-[11px] text-emerald-800">
                  Oversees practitioner licensing, quality &amp; patient follow-ups
                </p>
              </div>
            </div>

            {/* Discipline Breakdown */}
            <div className="pt-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                Practitioner Profiles by Clinical Discipline
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                {categories.map((cat) => {
                  const inCat = professionals.filter((p) => p.category_id === cat.id);
                  const verifiedInCat = inCat.filter((p) => p.verification_status === 'verified').length;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setProfCategoryFilter(cat.id);
                        onTabChange('centre:professionals');
                      }}
                      className="p-3 rounded-xl border border-slate-200 hover:border-slate-400 bg-white text-left transition-colors cursor-pointer space-y-1"
                    >
                      <p className="font-bold text-slate-900 truncate" title={cat.name}>
                        {cat.name}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500">{cat.licensing_body}</p>
                      <p className="text-[11px] font-semibold text-emerald-700 tabular-nums">
                        {inCat.length} profile{inCat.length === 1 ? '' : 's'} ({verifiedInCat} verified)
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {professionals.some((p) => p.verification_status !== 'verified') && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <strong>Credential Verification Gate Active:</strong>{' '}
                  {professionals.filter((p) => p.verification_status !== 'verified').length} practitioner(s) at your organisation are awaiting SuperAdmin verification and are hidden from public bookings until approved.
                </div>
              </div>
              <button
                type="button"
                onClick={() => onTabChange('centre:professionals')}
                className="px-3 py-1.5 bg-amber-900 text-white rounded-lg font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Inspect Credentials
              </button>
            </div>
          )}

          {/* Appointments Preview */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Recent &amp; Active Consultation Queue</h3>
              <button
                type="button"
                onClick={() => onTabChange('centre:appointments')}
                className="text-xs font-semibold text-[#00A3FF] hover:underline cursor-pointer"
              >
                Manage All Appointments →
              </button>
            </div>
            {appointments.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No consultations recorded yet. Once practitioners are verified by SuperAdmin, customers can discover and book slots.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {appointments.slice(0, 6).map((a) => (
                  <div key={a.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-bold text-slate-900">
                        {a.appointment_number} · {a.customer_name} ({a.consultation_mode.toUpperCase()})
                      </p>
                      <p className="text-[11px] text-slate-500">
                        With {a.professional_name} · {a.scheduled_date} at {a.scheduled_time} · Payment: {a.payment_status.toUpperCase()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold uppercase text-slate-700">{a.status}</span>
                      {a.status === 'confirmed' &&
                      (a.payment_status === 'paid' || a.payment_status === 'partial_paid' || a.payment_status === 'corporate_billed') ? (
                        <button
                          type="button"
                          onClick={() => handleCheckInAndStartConsultation(a)}
                          className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Check-In → Start Consultation
                        </button>
                      ) : canViewClinicalNotes && can('clinical_consultations', 'READ') ? (
                        <button
                          type="button"
                          onClick={() => openEncounter(a)}
                          className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Open Encounter
                        </button>
                      ) : can('appointments', 'UPDATE') && a.status !== 'completed' && a.status !== 'cancelled' && a.status !== 'in_progress' ? (
                        <button
                          type="button"
                          onClick={() => handleNonClinicalAppointmentStatus(a, 'confirmed')}
                          className="px-3 py-1.5 border border-slate-300 text-slate-800 hover:bg-slate-50 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Check-In / Confirm
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* PROFESSIONALS DIRECTORY */}
      {activeTab === 'centre:professionals' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Independently Licensed Practitioners ({professionals.length}
                {subEntitlements ? ` / ${subEntitlements.practitioners_limit} seats` : ''})
              </h3>
              <p className="text-xs text-slate-500">
                Manage Doctors, Clinical Officers, Counsellors, Psychologists, Nutritionists &amp; Clinical Pharmacists under {facility.name}. Each practitioner holds individual credentials verified by SuperAdmin.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={profCategoryFilter}
                onChange={(e) => setProfCategoryFilter(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
              >
                <option value="all">All Disciplines</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={profStatusFilter}
                onChange={(e) => setProfStatusFilter(e.target.value as any)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
              >
                <option value="all">All Verification States</option>
                <option value="verified">Verified</option>
                <option value="pending_review">Pending Review</option>
                <option value="rejected">Rejected</option>
              </select>
              {can('practitioner_management', 'CREATE') && (
                <button
                  type="button"
                  onClick={() => {
                    addProfHook.resetFormState();
                    setShowProfModal(true);
                  }}
                  className="px-3.5 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Practitioner</span>
                </button>
              )}
            </div>
          </div>

          {professionals.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
              No professionals added yet. Click "Add Practitioner" to onboard doctors, clinical officers, pharmacists, nutritionists, counsellors or psychologists.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {professionals
                .filter((p) => (profCategoryFilter === 'all' ? true : p.category_id === profCategoryFilter))
                .filter((p) => (profStatusFilter === 'all' ? true : p.verification_status === profStatusFilter))
                .map((p) => {
                  const profCreds = credentials.filter((c) => c.professional_id === p.id);
                  const profServicesCount = services.filter(
                    (s) => s.is_active && (!s.professional_id || s.professional_id === p.id)
                  ).length;
                  const profApptsCount = appointments.filter((a) => a.professional_id === p.id).length;
                  const lifecycleState =
                    p.verification_state ||
                    (p.verification_status === 'verified'
                      ? 'APPROVED'
                      : p.verification_status === 'rejected'
                      ? 'REJECTED'
                      : 'PENDING_REVIEW');
                  const isApproved = lifecycleState === 'APPROVED' || p.verification_status === 'verified';
                  const otherVerifiedCount = professionals.filter(
                    (op) => op.id !== p.id && (op.verification_status === 'verified' || op.verification_state === 'APPROVED')
                  ).length;
                  const requiresSuperAdminFirst = Boolean(p.is_first_practitioner) || otherVerifiedCount === 0;
                  const canManagePractitioners = can('practitioner_management', 'UPDATE');
                  const isOwnProfile = p.user_id === currentUser.id;
                  const canUploadCredHere = isOwnProfile || can('credential_review', 'APPROVE') || canManagePractitioners;

                  return (
                    <div key={p.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                              {p.category_name} · {p.licensing_body} {p.registration_number}
                            </p>
                            {p.is_clinical_director && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[11px] font-bold uppercase text-emerald-700">Clinical Director</span>
                              </>
                            )}
                          </div>
                          <h4 className="text-sm font-bold text-slate-900 mt-0.5">{p.full_name}</h4>
                          <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {p.years_experience} yrs exp · Fee KES {p.consultation_fee_kes.toLocaleString()} · {profServicesCount} service(s) · {profApptsCount} booking(s)
                          </p>
                        </div>
                        <span
                          className={`text-[11px] font-bold uppercase shrink-0 ${
                            isApproved
                              ? 'text-emerald-700'
                              : lifecycleState === 'REJECTED' || lifecycleState === 'SUSPENDED' || lifecycleState === 'EXPIRED_CREDENTIALS'
                                ? 'text-rose-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {lifecycleState.replace(/_/g, ' ')}
                        </span>
                      </div>

                      <p className="text-slate-600 leading-relaxed">{p.bio || 'No bio entered.'}</p>

                      {p.qualifications && p.qualifications.length > 0 && (
                        <p className="text-[11px] text-slate-500">
                          <strong className="text-slate-700">Qualifications:</strong> {p.qualifications.join(', ')}
                        </p>
                      )}

                      {canManagePractitioners ? (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-2 border-t border-slate-100">
                          {([
                            ['physical_enabled', 'Physical'],
                            ['phone_enabled', 'Phone'],
                            ['video_enabled', 'Video'],
                            ['chat_enabled', 'Chat'],
                          ] as const).map(([key, label]) => (
                            <button
                              key={key}
                              type="button"
                              onClick={() => handleToggleProfMode(p, key)}
                              className={`py-1.5 px-2 border rounded text-[11px] font-semibold cursor-pointer ${
                                p[key]
                                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                  : 'bg-slate-50 border-slate-200 text-slate-400'
                              }`}
                            >
                              {label}: {p[key] ? 'ON' : 'OFF'}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                          Enabled Channels:{' '}
                          {(
                            [
                              ['physical_enabled', 'Physical'],
                              ['phone_enabled', 'Phone'],
                              ['video_enabled', 'Video'],
                              ['chat_enabled', 'Chat'],
                            ] as Array<[keyof Pick<ProfessionalProfile, 'physical_enabled' | 'phone_enabled' | 'video_enabled' | 'chat_enabled'>, string]>
                          )
                            .filter(([k]) => Boolean(p[k]))
                            .map(([, l]) => l)
                            .join(' · ') || 'None'}
                        </div>
                      )}

                      {/* Individual Credentials Status List */}
                      <div className="pt-2 border-t border-slate-100 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-slate-700">
                            Individual Credentials ({profCreds.length})
                          </span>
                          {canUploadCredHere && (
                            <button
                              type="button"
                              onClick={() => {
                                uploadCredHook.resetFormState();
                                setCredModalProf(p);
                                setCredForm({
                                  credential_type: 'practice_license',
                                  document_name: 'Annual Practice License',
                                  license_number: p.registration_number,
                                  issuing_body: p.licensing_body,
                                  issue_date: '',
                                  expiry_date: '',
                                  file_name: '',
                                  data_url: '',
                                });
                              }}
                              className="text-[11px] font-semibold text-[#00A3FF] hover:underline cursor-pointer"
                            >
                              + Upload Credential
                            </button>
                          )}
                        </div>
                        {profCreds.length === 0 ? (
                          <p className="text-[11px] text-amber-700">
                            No license or qualification file uploaded yet.
                          </p>
                        ) : (
                          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                            {profCreds.map((c) => (
                              <div
                                key={c.id}
                                className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                              >
                                <div className="min-w-0">
                                  <span className="font-semibold text-slate-800">{c.document_name}</span>
                                  <span className="text-slate-500"> · {c.file_name}</span>
                                  {c.expiry_date && (
                                    <span
                                      className={`ml-1.5 font-mono tabular-nums ${
                                        c.is_expired ? 'text-rose-700 font-bold' : 'text-slate-500'
                                      }`}
                                    >
                                      {c.is_expired
                                        ? `EXPIRED (${c.expiry_date})`
                                        : `Exp ${c.expiry_date}${typeof c.days_until_expiry === 'number' && c.days_until_expiry <= 30 ? ` (${c.days_until_expiry}d left)` : ''}`}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span
                                    className={`font-bold uppercase text-[10px] ${
                                      c.review_status === 'verified'
                                        ? 'text-emerald-700'
                                        : c.review_status === 'rejected'
                                          ? 'text-rose-700'
                                          : 'text-amber-700'
                                    }`}
                                  >
                                    {c.review_status.replace('_', ' ')}
                                  </span>
                                  {c.signed_preview_url && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setCredPreviewDoc({
                                          title: `${p.full_name} · ${c.document_name}`,
                                          url: c.signed_preview_url!,
                                          downloadUrl: c.signed_download_url || c.signed_preview_url!,
                                          mime: c.mime_type,
                                        })
                                      }
                                      className="font-semibold text-slate-700 hover:text-slate-900 underline cursor-pointer"
                                    >
                                      Preview
                                    </button>
                                  )}
                                  {c.signed_download_url && (
                                    <a
                                      href={c.signed_download_url}
                                      download={c.file_name}
                                      className="font-semibold text-slate-700 hover:text-slate-900 underline"
                                    >
                                      Download
                                    </a>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Two-Tier Operational Review (Company Admin / Clinical Director for subsequent practitioners) */}
                      {can('credential_review', 'APPROVE') && (
                        <div className="pt-2 border-t border-slate-100 space-y-2">
                          {isApproved ? (
                            <div className="text-[11px] font-bold text-emerald-700 font-mono tabular-nums">
                              ✓ APPROVED · {p.verified_by || 'Verifier'}{' '}
                              {p.verified_at ? `(${p.verified_at.slice(0, 10)})` : ''}
                            </div>
                          ) : requiresSuperAdminFirst ? (
                            <p className="text-[11px] text-amber-800">
                              First organisation practitioner requires SuperAdmin approval before activation.
                            </p>
                          ) : (
                            <div className="space-y-1.5">
                              <input
                                type="text"
                                value={operationalReviewNotes[p.id] || ''}
                                onChange={(e) =>
                                  setOperationalReviewNotes((prev) => ({ ...prev, [p.id]: e.target.value }))
                                }
                                placeholder="Operational review / info request / rejection note..."
                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-[11px]"
                              />
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleOperationalReview(p, 'approve')}
                                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                                >
                                  Approve Practitioner
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOperationalReview(p, 'request_info')}
                                  className="px-2.5 py-1 border border-amber-300 text-amber-800 hover:bg-amber-50 rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                                >
                                  Request Info
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOperationalReview(p, 'reject')}
                                  className="px-2.5 py-1 border border-rose-300 text-rose-700 hover:bg-rose-50 rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                                >
                                  Reject
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Practitioner Operations (Strictly Role-Guarded) */}
                      {(canManagePractitioners || isOwnProfile || can('facility_management', 'UPDATE')) && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {canManagePractitioners && (
                              <button
                                type="button"
                                onClick={() => {
                                  editProfHook.resetFormState();
                                  setNewPracPassword('');
                                  setEditingProf(p);
                                  setEditProfForm({
                                    full_name: p.full_name,
                                    registration_number: p.registration_number,
                                    licensing_body: p.licensing_body,
                                    consultation_fee_kes: String(p.consultation_fee_kes || 1500),
                                    years_experience: String(p.years_experience || 0),
                                    qualifications: (p.qualifications || []).join(', '),
                                    specializations: (p.specializations || []).join(', '),
                                    bio: p.bio || '',
                                    status: p.status,
                                  });
                                }}
                                className="px-2.5 py-1 border border-slate-300 rounded text-[11px] font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                              >
                                Edit Profile &amp; Fee
                              </button>
                            )}
                            {canManagePractitioners && p.email && (
                              <button
                                type="button"
                                disabled={resendingInvite}
                                onClick={() => handleQuickResendInvite(p)}
                                className="px-2.5 py-1 border border-sky-300 bg-sky-50 hover:bg-sky-100 disabled:opacity-50 rounded text-[11px] font-semibold text-sky-800 flex items-center gap-1 cursor-pointer"
                              >
                                <Mail className="w-3 h-3" />
                                <span>Resend Invite</span>
                              </button>
                            )}
                            {canManagePractitioners && (
                              <button
                                type="button"
                                onClick={() => {
                                  editProfHook.resetFormState();
                                  setNewPracPassword('');
                                  setEditingProf(p);
                                  setEditProfForm({
                                    full_name: p.full_name,
                                    registration_number: p.registration_number,
                                    licensing_body: p.licensing_body,
                                    consultation_fee_kes: String(p.consultation_fee_kes || 1500),
                                    years_experience: String(p.years_experience || 0),
                                    qualifications: (p.qualifications || []).join(', '),
                                    specializations: (p.specializations || []).join(', '),
                                    bio: p.bio || '',
                                    status: p.status,
                                  });
                                }}
                                className="px-2.5 py-1 border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 rounded text-[11px] font-semibold text-emerald-800 flex items-center gap-1 cursor-pointer"
                              >
                                <Lock className="w-3 h-3" />
                                <span>Reset Password</span>
                              </button>
                            )}
                            {(isOwnProfile || canManagePractitioners) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setAvailProfId(p.id);
                                  onTabChange('centre:availability');
                                }}
                                className="px-2.5 py-1 border border-slate-300 rounded text-[11px] font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                              >
                                Schedule
                              </button>
                            )}
                          </div>
                          {!p.is_clinical_director && can('facility_management', 'UPDATE') && (
                            <button
                              type="button"
                              onClick={() => handleAppointClinicalDirector(p)}
                              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 rounded text-[11px] font-semibold text-slate-800 cursor-pointer"
                            >
                              Appoint Clinical Director
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          )}

          {/* Unified Facility Login Accounts Roster */}
          {staffAccounts.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Organisation Staff &amp; Role Assignments ({staffLinkageSummary?.linked_auth_accounts ?? staffAccounts.length} under {staffLinkageSummary?.subscription_count ?? 1} subscription)
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Staff login accounts and distinct identities linked to {facility.name}.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    govHook.resetFormState();
                    setShowGovModal(true);
                  }}
                  className="text-xs font-semibold text-[#00A3FF] hover:underline cursor-pointer"
                >
                  Manage Governance
                </button>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {staffAccounts.map((sa) => (
                  <div key={sa.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900">{sa.name}</p>
                      <p className="text-[11px] text-slate-500 font-mono">
                        {sa.email} · {sa.phone}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold uppercase text-[10px]">
                        {(sa as any).role_display ||
                          formatAuthoritativeRoleBadge({
                            role: sa.role,
                            practitionerSubtype: (sa as any).clinical_discipline || (sa as any).practitioner_subtype,
                            facilityType: facility.facility_type,
                          })}
                      </span>
                      <span
                        className={`text-[11px] font-bold uppercase ${
                          sa.status === 'active' ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {sa.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SERVICES CATALOG */}
      {activeTab === 'centre:services' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Clinical Services &amp; Consultation Packages</h3>
              <p className="text-xs text-slate-500">Define specific billable services, session durations, fees and modes per practitioner or clinic-wide.</p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={serviceProfFilter}
                onChange={(e) => setServiceProfFilter(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
              >
                <option value="all">All Practitioners</option>
                {professionals.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  serviceHook.resetFormState();
                  setShowServiceModal(true);
                }}
                className="px-3.5 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Service</span>
              </button>
            </div>
          </div>

          {services.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
              No custom clinical services added yet. Standard consultation fees configured per practitioner will be used until services are added.
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Service Name</th>
                    <th className="py-3 px-4">Practitioner</th>
                    <th className="py-3 px-4">Modes</th>
                    <th className="py-3 px-4 text-right">Duration</th>
                    <th className="py-3 px-4 text-right">Fee (KES)</th>
                    <th className="py-3 px-4 text-right">Status / Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {services
                    .filter((s) => (serviceProfFilter === 'all' ? true : !s.professional_id || s.professional_id === serviceProfFilter))
                    .map((s) => (
                      <tr key={s.id}>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{s.name}</p>
                          <p className="text-[11px] text-slate-500">{s.description}</p>
                        </td>
                        <td className="py-3 px-4 text-slate-700">{s.professional_name || 'All Centre Practitioners'}</td>
                        <td className="py-3 px-4 text-[11px] text-slate-600">{s.supported_modes.join(', ')}</td>
                        <td className="py-3 px-4 text-right font-mono">{s.duration_minutes} min</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                          KES {s.fee_kes.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleServiceActive(s)}
                              className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                                s.is_active
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-500 border border-slate-200'
                              }`}
                            >
                              {s.is_active ? 'Active' : 'Paused'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteService(s)}
                              className="px-2 py-1 border border-rose-200 text-rose-700 hover:bg-rose-50 rounded text-[11px] font-semibold cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* AVAILABILITY, TWO-LEVEL CALENDARS, ROOMS & VIRTUAL CHANNELS */}
      {activeTab === 'centre:availability' && (() => {
        const canEditOrgCalendar = can('settings', 'UPDATE');
        const canEditAllPractitioners = can('practitioner_management', 'UPDATE');
        const selectablePractitioners = canEditAllPractitioners
          ? professionals
          : professionals.filter((p) => p.user_id === currentUser.id);
        return (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* LEVEL 1: ORGANISATION CALENDAR RULES */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Level 1 · Organisation Calendar &amp; Rules</h3>
                  <p className="text-[11px] text-slate-500">
                    {canEditOrgCalendar
                      ? 'Configure clinic-wide operating hours, slot intervals, public holidays & temporary closures.'
                      : 'Read-only clinic schedule bounds. Practitioner slots must stay within these hours.'}
                  </p>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1.5">Operating Days</label>
                <div className="flex flex-wrap gap-1.5">
                  {WEEK_DAYS.map((dayName, di) => {
                    const active = (consultationConfig.operating_days || []).includes(di);
                    return (
                      <label
                        key={dayName}
                        className={`px-2.5 py-1 border rounded cursor-pointer flex items-center gap-1 ${
                          active ? 'border-slate-900 bg-slate-900 text-white font-semibold' : 'border-slate-200 text-slate-600'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={!canEditOrgCalendar}
                          checked={active}
                          onChange={(e) => {
                            const curr = consultationConfig.operating_days || [];
                            const next = e.target.checked ? Array.from(new Set([...curr, di])).sort() : curr.filter((x) => x !== di);
                            setConsultationConfig({ ...consultationConfig, operating_days: next });
                          }}
                          className="sr-only"
                        />
                        <span>{dayName.slice(0, 3)}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {([
                  ['physical_enabled', 'Physical In-Clinic Visits'],
                  ['phone_enabled', 'Virtual Phone Consultations'],
                  ['video_enabled', 'Virtual Video Consultations'],
                  ['chat_enabled', 'Virtual Chat Consultations'],
                ] as const).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 p-2.5 border border-slate-200 rounded-lg">
                    <input
                      type="checkbox"
                      disabled={!canEditOrgCalendar}
                      checked={Boolean(consultationConfig[key])}
                      onChange={(e) => setConsultationConfig({ ...consultationConfig, [key]: e.target.checked })}
                    />
                    <span className="font-semibold text-slate-800">{label}</span>
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Opening Time</label>
                  <input
                    type="time"
                    disabled={!canEditOrgCalendar}
                    value={consultationConfig.start_time}
                    onChange={(e) => setConsultationConfig({ ...consultationConfig, start_time: e.target.value })}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Closing Time</label>
                  <input
                    type="time"
                    disabled={!canEditOrgCalendar}
                    value={consultationConfig.end_time}
                    onChange={(e) => setConsultationConfig({ ...consultationConfig, end_time: e.target.value })}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Slot Interval</label>
                  <select
                    disabled={!canEditOrgCalendar}
                    value={consultationConfig.slot_interval_minutes || consultationConfig.default_slot_duration_minutes || 30}
                    onChange={(e) => {
                      const v = Number(e.target.value) || 30;
                      setConsultationConfig({
                        ...consultationConfig,
                        slot_interval_minutes: v,
                        default_slot_duration_minutes: v,
                      });
                    }}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-50 font-mono"
                  >
                    {[15, 20, 30, 45, 60].map((m) => (
                      <option key={m} value={m}>
                        {m} min
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Max Appts / Day</label>
                  <input
                    type="number"
                    min="1"
                    disabled={!canEditOrgCalendar}
                    value={consultationConfig.max_appointments_per_day ?? 24}
                    onChange={(e) =>
                      setConsultationConfig({ ...consultationConfig, max_appointments_per_day: Number(e.target.value) || 24 })
                    }
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Min Notice (hrs)</label>
                  <input
                    type="number"
                    min="0"
                    disabled={!canEditOrgCalendar}
                    value={consultationConfig.min_booking_notice_hours ?? 2}
                    onChange={(e) =>
                      setConsultationConfig({ ...consultationConfig, min_booking_notice_hours: Number(e.target.value) || 0 })
                    }
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Advance (days)</label>
                  <input
                    type="number"
                    min="1"
                    disabled={!canEditOrgCalendar}
                    value={consultationConfig.max_advance_booking_days ?? 30}
                    onChange={(e) =>
                      setConsultationConfig({ ...consultationConfig, max_advance_booking_days: Number(e.target.value) || 30 })
                    }
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono disabled:bg-slate-50"
                  />
                </div>
              </div>

              {/* Public Holidays */}
              <div className="border-t border-slate-100 pt-3 space-y-2">
                <label className="font-semibold text-slate-800 block">Public Holidays &amp; Clinic Closures</label>
                {(consultationConfig.public_holidays || []).map((h, hi) => (
                  <div key={hi} className="flex items-center justify-between px-2.5 py-1.5 border border-slate-200 rounded">
                    <span className="font-mono">
                      {h.date} — {h.name}
                    </span>
                    {canEditOrgCalendar && (
                      <button
                        type="button"
                        onClick={() =>
                          setConsultationConfig({
                            ...consultationConfig,
                            public_holidays: (consultationConfig.public_holidays || []).filter((_, i) => i !== hi),
                          })
                        }
                        className="text-rose-600 font-semibold cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))}
                {canEditOrgCalendar && (
                  <div className="flex gap-2">
                    <input
                      type="date"
                      value={holidayDraft.date}
                      onChange={(e) => setHolidayDraft({ ...holidayDraft, date: e.target.value })}
                      className="px-2 py-1 border border-slate-300 rounded"
                    />
                    <input
                      value={holidayDraft.name}
                      onChange={(e) => setHolidayDraft({ ...holidayDraft, name: e.target.value })}
                      placeholder="Holiday name..."
                      className="flex-1 px-2 py-1 border border-slate-300 rounded"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!holidayDraft.date || !holidayDraft.name.trim()) return;
                        setConsultationConfig({
                          ...consultationConfig,
                          public_holidays: [...(consultationConfig.public_holidays || []), { ...holidayDraft }],
                        });
                        setHolidayDraft({ date: '', name: '' });
                      }}
                      className="px-2.5 py-1 border border-slate-300 rounded font-semibold cursor-pointer"
                    >
                      + Holiday
                    </button>
                  </div>
                )}

                {(consultationConfig.temporary_closures || []).map((cl, ci) => (
                  <div key={ci} className="flex items-center justify-between px-2.5 py-1.5 border border-amber-200 bg-amber-50 rounded">
                    <span className="font-mono text-amber-900">
                      Closure {cl.start_date} to {cl.end_date}: {cl.reason}
                    </span>
                    {canEditOrgCalendar && (
                      <button
                        type="button"
                        onClick={() =>
                          setConsultationConfig({
                            ...consultationConfig,
                            temporary_closures: (consultationConfig.temporary_closures || []).filter((_, i) => i !== ci),
                          })
                        }
                        className="text-rose-600 font-semibold cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))}
                {canEditOrgCalendar && (
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="date"
                      value={closureDraft.start_date}
                      onChange={(e) => setClosureDraft({ ...closureDraft, start_date: e.target.value })}
                      className="px-2 py-1 border border-slate-300 rounded"
                    />
                    <input
                      type="date"
                      value={closureDraft.end_date}
                      onChange={(e) => setClosureDraft({ ...closureDraft, end_date: e.target.value })}
                      className="px-2 py-1 border border-slate-300 rounded"
                    />
                    <input
                      value={closureDraft.reason}
                      onChange={(e) => setClosureDraft({ ...closureDraft, reason: e.target.value })}
                      placeholder="Temporary closure reason..."
                      className="flex-1 px-2 py-1 border border-slate-300 rounded"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!closureDraft.start_date || !closureDraft.end_date || !closureDraft.reason.trim()) return;
                        setConsultationConfig({
                          ...consultationConfig,
                          temporary_closures: [...(consultationConfig.temporary_closures || []), { ...closureDraft }],
                        });
                        setClosureDraft({ start_date: '', end_date: '', reason: '' });
                      }}
                      className="px-2.5 py-1 border border-slate-300 rounded font-semibold cursor-pointer"
                    >
                      + Closure
                    </button>
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-800">Physical Consultation Rooms</label>
                  {canEditOrgCalendar && (
                    <button
                      type="button"
                      onClick={() =>
                        setRooms([
                          ...rooms,
                          { id: `room-${Date.now()}`, name: `Consultation Room ${rooms.length + 1}`, is_active: true },
                        ])
                      }
                      className="text-[#00A3FF] font-semibold cursor-pointer"
                    >
                      + Add Room
                    </button>
                  )}
                </div>
                <div className="space-y-1.5">
                  {rooms.map((r, i) => (
                    <input
                      key={r.id}
                      disabled={!canEditOrgCalendar}
                      value={r.name}
                      onChange={(e) => {
                        const copy = [...rooms];
                        copy[i] = { ...copy[i], name: e.target.value };
                        setRooms(copy);
                      }}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg disabled:bg-slate-50"
                    />
                  ))}
                </div>
              </div>

              {canEditOrgCalendar && (
                <button
                  type="button"
                  onClick={handleSaveFacilityConfig}
                  className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer"
                >
                  Save Organisation Calendar Rules
                </button>
              )}
            </div>

            {/* LEVEL 2: PER-PRACTITIONER WEEKLY AVAILABILITY */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Level 2 · Practitioner Availability Slots</h3>
                <p className="text-[11px] text-slate-500">
                  Must fall within Organisation hours ({consultationConfig.start_time} – {consultationConfig.end_time}).
                </p>
              </div>
              <select
                value={availProfId}
                onChange={(e) => setAvailProfId(e.target.value)}
                disabled={!canEditAllPractitioners && selectablePractitioners.length <= 1}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold disabled:bg-slate-50"
              >
                <option value="">-- Select Practitioner --</option>
                {selectablePractitioners.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.category_name})
                  </option>
                ))}
              </select>

              <div className="space-y-2 max-h-96 overflow-y-auto">
                {availDraft.map((rule, idx) => (
                  <div key={idx} className="p-3 border border-slate-200 rounded-lg space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <select
                        value={rule.day_of_week ?? 1}
                        onChange={(e) => {
                          const copy = [...availDraft];
                          copy[idx] = { ...copy[idx], day_of_week: Number(e.target.value) };
                          setAvailDraft(copy);
                        }}
                        className="px-2 py-1.5 border border-slate-300 rounded bg-white"
                      >
                        {WEEK_DAYS.map((d, di) => (
                          <option key={d} value={di}>
                            {d}
                          </option>
                        ))}
                      </select>
                      <input
                        type="time"
                        value={rule.start_time || '08:00'}
                        onChange={(e) => {
                          const copy = [...availDraft];
                          copy[idx] = { ...copy[idx], start_time: e.target.value };
                          setAvailDraft(copy);
                        }}
                        className="px-2 py-1.5 border border-slate-300 rounded"
                      />
                      <input
                        type="time"
                        value={rule.end_time || '17:00'}
                        onChange={(e) => {
                          const copy = [...availDraft];
                          copy[idx] = { ...copy[idx], end_time: e.target.value };
                          setAvailDraft(copy);
                        }}
                        className="px-2 py-1.5 border border-slate-300 rounded"
                      />
                      <input
                        type="number"
                        min="10"
                        value={rule.slot_duration_minutes || 30}
                        onChange={(e) => {
                          const copy = [...availDraft];
                          copy[idx] = { ...copy[idx], slot_duration_minutes: Number(e.target.value) || 30 };
                          setAvailDraft(copy);
                        }}
                        className="px-2 py-1.5 border border-slate-300 rounded font-mono"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        value={(rule.leave_dates || []).join(', ')}
                        onChange={(e) => {
                          const copy = [...availDraft];
                          copy[idx] = {
                            ...copy[idx],
                            leave_dates: e.target.value
                              .split(',')
                              .map((x) => x.trim())
                              .filter(Boolean),
                          };
                          setAvailDraft(copy);
                        }}
                        placeholder="Leave dates (YYYY-MM-DD, comma separated)"
                        className="px-2 py-1 border border-slate-300 rounded text-[11px] font-mono"
                      />
                      <input
                        value={rule.consultation_room || ''}
                        onChange={(e) => {
                          const copy = [...availDraft];
                          copy[idx] = { ...copy[idx], consultation_room: e.target.value };
                          setAvailDraft(copy);
                        }}
                        placeholder="Consultation room..."
                        className="px-2 py-1 border border-slate-300 rounded text-[11px]"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-2">
                        {(['physical', 'phone', 'video', 'chat'] as ConsultationMode[]).map((m) => {
                          const activeModes = rule.allowed_modes || ['physical', 'phone', 'video', 'chat'];
                          const checked = activeModes.includes(m);
                          return (
                            <label key={m} className="inline-flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  const copy = [...availDraft];
                                  const nextModes = e.target.checked
                                    ? Array.from(new Set([...activeModes, m]))
                                    : activeModes.filter((x) => x !== m);
                                  copy[idx] = { ...copy[idx], allowed_modes: nextModes };
                                  setAvailDraft(copy);
                                }}
                              />
                              <span className="capitalize">{m}</span>
                            </label>
                          );
                        })}
                      </div>
                      {availDraft.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setAvailDraft(availDraft.filter((_, i) => i !== idx))}
                          className="text-rose-600 hover:underline font-semibold cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() =>
                    setAvailDraft([
                      ...availDraft,
                      {
                        day_of_week: ((availDraft[availDraft.length - 1]?.day_of_week ?? 1) + 1) % 7,
                        start_time: consultationConfig.start_time || '08:00',
                        end_time: consultationConfig.end_time || '17:00',
                        slot_duration_minutes: consultationConfig.default_slot_duration_minutes || 30,
                        allowed_modes: ['physical', 'phone', 'video', 'chat'],
                        consultation_room: rooms[0]?.name || 'Consultation Room 1',
                        is_active: true,
                      },
                    ])
                  }
                  className="text-xs font-semibold text-slate-700 hover:underline cursor-pointer"
                >
                  + Add Day Window
                </button>
                <button
                  type="button"
                  disabled={!availProfId}
                  onClick={handleSaveProfAvailability}
                  className="px-4 py-2 bg-slate-900 disabled:opacity-50 text-white rounded-lg font-semibold cursor-pointer"
                >
                  Save Practitioner Slots
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* APPOINTMENTS & CLINICAL CONSULTATION WORKSPACE */}
      {activeTab === 'centre:appointments' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Appointments &amp; Consultations ({appointments.length})</h3>
              <p className="text-slate-500">Filter bookings across practitioners and manage encounters or follow-up plans.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={apptProfFilter}
                onChange={(e) => setApptProfFilter(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">All Practitioners</option>
                {professionals.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name}
                  </option>
                ))}
              </select>
              <select
                value={apptStatusFilter}
                onChange={(e) => setApptStatusFilter(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">All Statuses</option>
                <option value="confirmed">Confirmed</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
                <option value="pending_payment">Pending Payment</option>
              </select>
            </div>
          </div>

          {appointments.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
              No appointments scheduled yet.
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Appointment</th>
                    <th className="py-3 px-4">Patient</th>
                    <th className="py-3 px-4">Practitioner</th>
                    <th className="py-3 px-4">Mode &amp; Schedule</th>
                    <th className="py-3 px-4">Payment</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {appointments
                    .filter((a) => (apptProfFilter === 'all' ? true : a.professional_id === apptProfFilter))
                    .filter((a) => (apptStatusFilter === 'all' ? true : a.status === apptStatusFilter))
                    .map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono font-semibold text-slate-900">{a.appointment_number}</td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{a.customer_name}</p>
                          <p className="text-[11px] text-slate-500 font-mono">{a.customer_phone}</p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-800">{a.professional_name}</p>
                          <p className="text-[11px] text-slate-500">{a.professional_category}</p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-800">{a.consultation_mode.toUpperCase()}</p>
                          <p className="text-[11px] text-slate-500 font-mono">
                            {a.scheduled_date} · {a.scheduled_time}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-mono tabular-nums font-bold text-slate-900">
                            KES {a.fee_kes.toLocaleString()}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {a.payment_status.toUpperCase()}
                            {a.corporate_client_name ? ` (${a.corporate_client_name})` : ''}
                          </p>
                        </td>
                        <td className="py-3 px-4 font-semibold uppercase text-[11px] text-slate-800">{a.status}</td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                            {canViewClinicalNotes && (
                              <button
                                type="button"
                                onClick={() => openClientHistory(a.customer_id, a)}
                                className="px-2.5 py-1 border border-slate-300 rounded text-[11px] font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                View Client History
                              </button>
                            )}
                            {canViewClinicalNotes && a.consultation_mode === 'phone' && a.status !== 'completed' && (
                              <button
                                type="button"
                                onClick={() => handleTriggerPhone(a)}
                                className="px-2.5 py-1 border border-slate-300 rounded text-[11px] font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                Call Patient
                              </button>
                            )}
                            {a.status === 'confirmed' &&
                            (a.payment_status === 'paid' ||
                              a.payment_status === 'partial_paid' ||
                              a.payment_status === 'corporate_billed') ? (
                              <button
                                type="button"
                                onClick={() => handleCheckInAndStartConsultation(a)}
                                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                              >
                                Check-In → Start Consultation
                              </button>
                            ) : canViewClinicalNotes && can('clinical_consultations', 'READ') ? (
                              <button
                                type="button"
                                onClick={() => openEncounter(a)}
                                className="px-2.5 py-1 bg-slate-900 text-white rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                              >
                                {a.status === 'completed' ? 'View Immutable Record' : 'Conduct & Complete'}
                              </button>
                            ) : can('appointments', 'UPDATE') && a.status !== 'completed' && a.status !== 'in_progress' && a.status !== 'cancelled' ? (
                              <button
                                type="button"
                                onClick={() => handleNonClinicalAppointmentStatus(a, 'confirmed')}
                                className="px-2.5 py-1 border border-emerald-300 text-emerald-700 hover:bg-emerald-50 rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                              >
                                Confirm Booking
                              </button>
                            ) : a.status === 'in_progress' ? (
                              <span className="px-2.5 py-1 border border-emerald-300 bg-emerald-50 text-emerald-700 rounded text-[11px] font-semibold whitespace-nowrap shrink-0">
                                Consultation Active
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400">Clinical notes masked</span>
                            )}
                            {a.status !== 'completed' &&
                              a.status !== 'cancelled' &&
                              !(canViewClinicalNotes && can('clinical_consultations', 'READ')) &&
                              can('appointments', 'UPDATE') && (
                                <button
                                  type="button"
                                  onClick={() => handleNonClinicalAppointmentStatus(a, 'cancelled')}
                                  className="px-2.5 py-1 border border-rose-300 text-rose-700 hover:bg-rose-50 rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                                >
                                  Cancel
                                </button>
                              )}
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* CUSTOMERS & PATIENT RELATIONSHIPS */}
      {activeTab === 'centre:customers' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Patient Relationships &amp; Continuity of Care ({customers.length})
              </h3>
              <p className="text-[11px] text-slate-500">
                Track patient relationships across practitioners, corporate accounts, and scheduled follow-ups under {facility.name}.
              </p>
            </div>
            <select
              value={customerProfFilter}
              onChange={(e) => setCustomerProfFilter(e.target.value)}
              className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
            >
              <option value="all">All Practitioners</option>
              {professionals.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name}
                </option>
              ))}
            </select>
          </div>
          {customers.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">No patient encounters recorded yet.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {customers
                .filter((c) =>
                  customerProfFilter === 'all'
                    ? true
                    : Array.isArray(c.practitioners) &&
                      c.practitioners.some((p: any) => p.professional_id === customerProfFilter)
                )
                .map((c) => (
                  <div key={c.customer_id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-slate-900">{c.customer_name}</p>
                        {c.corporate_client_name && (
                          <span className="px-2 py-0.5 bg-cyan-50 text-cyan-800 border border-cyan-200 rounded text-[10px] font-semibold">
                            {c.corporate_client_name}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 font-mono">
                        {c.customer_phone} · {c.customer_email || 'No email'}
                      </p>
                      {Array.isArray(c.practitioners) && c.practitioners.length > 0 && (
                        <p className="text-[11px] text-slate-600">
                          <strong className="text-slate-700">Practitioner(s):</strong>{' '}
                          {c.practitioners.map((pr: any) => `${pr.professional_name} (${pr.visits})`).join(', ')}
                        </p>
                      )}
                      {c.next_follow_up_date && (
                        <p className="text-[11px] text-emerald-700 font-semibold">
                          Follow-Up Scheduled: {c.next_follow_up_date}
                          {c.next_follow_up_notes ? ` — ${c.next_follow_up_notes}` : ''}
                        </p>
                      )}
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <p className="font-bold text-slate-900">{c.appointments_count} Visit(s)</p>
                      <p className="text-[11px] text-slate-500">
                        Last: {c.last_visit} {c.last_mode ? `(${String(c.last_mode).toUpperCase()})` : ''}
                      </p>
                      {typeof c.total_spend_kes === 'number' && (
                        <p className="text-[11px] text-slate-600 font-semibold">
                          KES {c.total_spend_kes.toLocaleString()}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* REPORTS & MANAGEMENT DASHBOARD (§19) */}
      {activeTab === 'reports' && (
        <div className="space-y-4 text-xs">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Consultation Mode &amp; Financial Breakdown</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {(['physical', 'phone', 'video', 'chat'] as ConsultationMode[]).map((mode) => {
                const count = appointments.filter((a) => a.consultation_mode === mode).length;
                const rev = appointments
                  .filter((a) => a.consultation_mode === mode && a.payment_status !== 'pending')
                  .reduce((s, a) => s + a.fee_kes, 0);
                return (
                  <div key={mode} className="p-4 border border-slate-200 rounded-xl">
                    <p className="text-[11px] font-semibold uppercase text-slate-500">{mode} Consultations</p>
                    <p className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-1">{count}</p>
                    <p className="text-[11px] text-slate-500 font-mono">KES {rev.toLocaleString()}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {mgmtMetrics?.facility_admin_dashboard && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Aggregated Facility Operations &amp; Clinical Triage Metrics</h3>
                  <p className="text-[11px] text-slate-500">
                    De-identified operational totals only — confidential clinical and counselling narratives are excluded.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                  { label: 'Registrations', value: mgmtMetrics.facility_admin_dashboard.patient_registrations },
                  { label: 'New vs Returning', value: `${mgmtMetrics.facility_admin_dashboard.new_patients}/${mgmtMetrics.facility_admin_dashboard.returning_patients}` },
                  { label: 'Triage Assessments', value: mgmtMetrics.facility_admin_dashboard.triage_volumes },
                  { label: 'Emergency Escalations', value: mgmtMetrics.facility_admin_dashboard.emergency_escalations },
                  { label: 'Completed Consults', value: mgmtMetrics.facility_admin_dashboard.consultation_completion },
                  { label: 'No-Show Rate', value: `${mgmtMetrics.facility_admin_dashboard.no_show_rate_pct}%` },
                  { label: 'SOAP Notes Signed', value: mgmtMetrics.facility_admin_dashboard.soap_notes_signed ?? 0 },
                  { label: 'Counselling Sessions', value: mgmtMetrics.facility_admin_dashboard.counselling_sessions ?? 0 },
                  { label: 'Physical Intake', value: mgmtMetrics.facility_admin_dashboard.physical_consultations },
                  { label: 'Remote Consults', value: mgmtMetrics.facility_admin_dashboard.remote_consultations },
                  { label: 'Awaiting Triage', value: mgmtMetrics.triage_dashboard?.patients_awaiting_triage ?? 0 },
                  { label: 'Payments Cleared', value: mgmtMetrics.facility_admin_dashboard.payments_cleared ?? 0 },
                ].map((item) => (
                  <div key={item.label} className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <p className="text-[10px] font-semibold uppercase text-slate-500">{item.label}</p>
                    <p className="text-base font-bold font-mono text-slate-900 mt-1">{item.value ?? 0}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SETTINGS / ORGANISATION GOVERNANCE */}
      {activeTab === 'settings' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 text-xs">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Organisation Profile &amp; Governance</h3>
              <p className="text-slate-500">
                Single facility account &amp; subscription governing facility administration and clinical director oversight.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onTabChange('settings:notifications')}
                className="px-3.5 py-2 border border-slate-300 rounded-lg font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                Notifications &amp; SMS
              </button>
              <button
                type="button"
                onClick={() => onTabChange('settings:subscription')}
                className="px-3.5 py-2 border border-slate-300 rounded-lg font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                Subscription &amp; Billing
              </button>
              <button
                type="button"
                onClick={() => {
                  govHook.resetFormState();
                  setShowGovModal(true);
                }}
                className="px-3.5 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer"
              >
                Update Governance
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <p className="text-slate-500">Facility Account Code</p>
              <p className="font-mono font-bold text-slate-900">{facility.pharmacy_code}</p>
            </div>
            <div>
              <p className="text-slate-500">Registration Model</p>
              <p className="font-semibold text-slate-900">
                {facility.practice_mode === 'individual' ? 'Individual Practitioner Practice' : 'Corporate /Multi-Professional Centre'}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Active Subscription</p>
              <p className="font-semibold uppercase text-emerald-700">{facility.subscription_plan || 'standard'}</p>
            </div>
            <div>
              <p className="text-slate-500">Administrator (Facility Management)</p>
              <p className="font-semibold text-slate-900">
                {governance?.administrator?.name || facility.administrator_name || 'N/A'}
              </p>
              <p className="text-[11px] text-slate-500">{governance?.administrator?.email || facility.email}</p>
            </div>
            <div>
              <p className="text-slate-500">Clinical Director (Clinical Oversight)</p>
              <p className="font-semibold text-slate-900">
                {governance?.clinical_director?.name || facility.clinical_director_name || facility.superintendent_name || 'Unassigned'}
              </p>
              <p className="text-[11px] text-slate-500 font-mono">
                {governance?.clinical_director?.licensing_body || facility.licensing_body} ·{' '}
                {governance?.clinical_director?.reg_number || facility.clinical_director_reg_number || facility.superintendent_reg_number}
              </p>
            </div>
            <div>
              <p className="text-slate-500">County &amp; Address</p>
              <p className="font-semibold text-slate-900">
                {facility.county} · {facility.address}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* FACILITY NOTIFICATIONS & MOBILESASA SMS SETTINGS */}
      {activeTab === 'settings:notifications' && (
        <FacilityNotificationSettingsView
          facilityId={facility.id}
          facilityName={facility.name}
          onBack={() => onTabChange('settings')}
        />
      )}

      {/* MODAL: ADD PRACTITIONER */}
      {showProfModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Add Healthcare Professional to Centre</h3>
              <button type="button" onClick={() => setShowProfModal(false)} className="text-slate-500 cursor-pointer">
                Close
              </button>
            </div>
            <form ref={addProfHook.formRef} onSubmit={handleAddProfessional} noValidate className="space-y-3">
              <FormBannerError message={addProfHook.fieldErrors.form} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Full Name *</label>
                  <input
                    name="full_name"
                    value={profForm.full_name}
                    onChange={(e) => {
                      addProfHook.clearFieldError('full_name');
                      setProfForm({ ...profForm, full_name: e.target.value });
                    }}
                    placeholder="e.g. Dr. Jane Njeri"
                    className={getInputErrorClass(addProfHook.fieldErrors.full_name, 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                  />
                  <FormFieldError message={addProfHook.fieldErrors.full_name} />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Professional Category *</label>
                  <select
                    name="category_id"
                    value={profForm.category_id}
                    onChange={(e) => {
                      addProfHook.clearFieldError('category_id');
                      const cat = categories.find((c) => c.id === e.target.value);
                      setProfForm({
                        ...profForm,
                        category_id: e.target.value,
                        licensing_body: cat?.licensing_body || profForm.licensing_body,
                      });
                    }}
                    className={getInputErrorClass(addProfHook.fieldErrors.category_id, 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.licensing_body})
                      </option>
                    ))}
                  </select>
                  <FormFieldError message={addProfHook.fieldErrors.category_id} />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Registration / License Number *</label>
                  <input
                    name="registration_number"
                    value={profForm.registration_number}
                    onChange={(e) => {
                      addProfHook.clearFieldError('registration_number');
                      setProfForm({ ...profForm, registration_number: e.target.value });
                    }}
                    placeholder="e.g. KMPDC/A/9021"
                    className={getInputErrorClass(addProfHook.fieldErrors.registration_number, 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                  />
                  <FormFieldError message={addProfHook.fieldErrors.registration_number} />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Licensing Body *</label>
                  <input
                    name="licensing_body"
                    value={profForm.licensing_body}
                    onChange={(e) => {
                      addProfHook.clearFieldError('licensing_body');
                      setProfForm({ ...profForm, licensing_body: e.target.value });
                    }}
                    className={getInputErrorClass(addProfHook.fieldErrors.licensing_body, 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                  />
                  <FormFieldError message={addProfHook.fieldErrors.licensing_body} />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Consultation Fee (KES) *</label>
                  <input
                    name="consultation_fee_kes"
                    type="number"
                    min="0"
                    value={profForm.consultation_fee_kes}
                    onChange={(e) => {
                      addProfHook.clearFieldError('consultation_fee_kes');
                      setProfForm({ ...profForm, consultation_fee_kes: e.target.value });
                    }}
                    className={getInputErrorClass(addProfHook.fieldErrors.consultation_fee_kes, 'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none')}
                  />
                  <FormFieldError message={addProfHook.fieldErrors.consultation_fee_kes} />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Years of Experience</label>
                  <input
                    type="number"
                    min="0"
                    value={profForm.years_experience}
                    onChange={(e) => setProfForm({ ...profForm, years_experience: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Qualifications (comma-separated)</label>
                  <input
                    value={profForm.qualifications}
                    onChange={(e) => setProfForm({ ...profForm, qualifications: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Specializations (comma-separated)</label>
                  <input
                    value={profForm.specializations}
                    onChange={(e) => setProfForm({ ...profForm, specializations: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Practitioner Work Email (for login)</label>
                  <input
                    name="email"
                    type="email"
                    value={profForm.email}
                    onChange={(e) => {
                      addProfHook.clearFieldError('email');
                      setProfForm({ ...profForm, email: e.target.value });
                    }}
                    className={getInputErrorClass(addProfHook.fieldErrors.email, 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                  />
                  <FormFieldError message={addProfHook.fieldErrors.email} />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Phone Number</label>
                  <input
                    name="phone"
                    value={profForm.phone}
                    onChange={(e) => {
                      addProfHook.clearFieldError('phone');
                      setProfForm({ ...profForm, phone: e.target.value });
                    }}
                    placeholder="0712 345 678"
                    className={getInputErrorClass(addProfHook.fieldErrors.phone, 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                  />
                  <FormFieldError message={addProfHook.fieldErrors.phone} />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Professional Bio</label>
                <textarea
                  rows={2}
                  value={profForm.bio}
                  onChange={(e) => setProfForm({ ...profForm, bio: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {([
                  ['physical_enabled', 'Physical'],
                  ['phone_enabled', 'Phone'],
                  ['video_enabled', 'Video'],
                  ['chat_enabled', 'Chat'],
                ] as const).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 p-2 border border-slate-200 rounded-lg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(profForm[key])}
                      onChange={(e) => setProfForm({ ...profForm, [key]: e.target.checked })}
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-900">
                Note: New practitioner profiles enter <strong>pending_review</strong> status and cannot accept bookings until SuperAdmin verifies uploaded credentials.
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowProfModal(false)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={addProfHook.isSubmitting}
                  isSlow={addProfHook.isSlow}
                  label="Save Practitioner"
                  loadingLabel="Creating..."
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: UPLOAD CREDENTIAL */}
      {credModalProf && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Upload Credential · {credModalProf.full_name}</h3>
              <button type="button" onClick={() => setCredModalProf(null)} className="text-slate-500 cursor-pointer">
                Close
              </button>
            </div>
            <form ref={uploadCredHook.formRef} onSubmit={handleUploadCredential} noValidate className="space-y-3">
              <FormBannerError message={uploadCredHook.fieldErrors.form} />
              <div>
                <label className="block font-semibold mb-1">Credential Type</label>
                <select
                  value={credForm.credential_type}
                  onChange={(e) => setCredForm({ ...credForm, credential_type: e.target.value as any })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="practice_license">Annual Practice License</option>
                  <option value="registration_cert">Registration Certificate</option>
                  <option value="degree_certificate">Degree / Qualification Certificate</option>
                  <option value="specialist_certificate">Specialist Recognition</option>
                  <option value="indemnity_cover">Professional Indemnity Cover</option>
                  <option value="national_id">National ID / Passport</option>
                  <option value="other">Other Supporting Document</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Document Title *</label>
                <input
                  name="document_name"
                  value={credForm.document_name}
                  onChange={(e) => {
                    uploadCredHook.clearFieldError('document_name');
                    setCredForm({ ...credForm, document_name: e.target.value });
                  }}
                  className={getInputErrorClass(uploadCredHook.fieldErrors.document_name, 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                />
                <FormFieldError message={uploadCredHook.fieldErrors.document_name} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">License / Certificate Number *</label>
                  <input
                    name="license_number"
                    value={credForm.license_number}
                    onChange={(e) => {
                      uploadCredHook.clearFieldError('license_number');
                      setCredForm({ ...credForm, license_number: e.target.value });
                    }}
                    className={getInputErrorClass(uploadCredHook.fieldErrors.license_number, 'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none')}
                  />
                  <FormFieldError message={uploadCredHook.fieldErrors.license_number} />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Issuing Regulatory Body *</label>
                  <input
                    name="issuing_body"
                    value={credForm.issuing_body}
                    onChange={(e) => {
                      uploadCredHook.clearFieldError('issuing_body');
                      setCredForm({ ...credForm, issuing_body: e.target.value });
                    }}
                    className={getInputErrorClass(uploadCredHook.fieldErrors.issuing_body, 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                  />
                  <FormFieldError message={uploadCredHook.fieldErrors.issuing_body} />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Issue Date</label>
                  <input
                    type="date"
                    value={credForm.issue_date}
                    onChange={(e) => setCredForm({ ...credForm, issue_date: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Expiry Date</label>
                  <input
                    type="date"
                    value={credForm.expiry_date}
                    onChange={(e) => setCredForm({ ...credForm, expiry_date: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Upload File (PDF, PNG, JPEG · Max 10 MB) *</label>
                <input
                  name="data_url"
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                  onChange={(e) => {
                    uploadCredHook.clearFieldError('data_url');
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (file.size > 10 * 1024 * 1024) {
                      uploadCredHook.setFieldError('data_url', 'File exceeds 10 MB maximum allowed credential size.');
                      return;
                    }
                    const extOk = /\.(pdf|png|jpe?g)$/i.test(file.name) || ['application/pdf', 'image/png', 'image/jpeg'].includes(file.type);
                    if (!extOk) {
                      uploadCredHook.setFieldError('data_url', 'Only PDF, PNG, and JPEG credential documents are accepted.');
                      return;
                    }
                    const reader = new FileReader();
                    reader.onload = () =>
                      setCredForm({ ...credForm, file_name: file.name, data_url: String(reader.result || '') });
                    reader.readAsDataURL(file);
                  }}
                  className="w-full text-xs"
                />
                {credForm.file_name && (
                  <p className="text-[11px] text-emerald-700 mt-1 font-mono">Selected: {credForm.file_name}</p>
                )}
                <FormFieldError message={uploadCredHook.fieldErrors.data_url} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setCredModalProf(null)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={uploadCredHook.isSubmitting}
                  isSlow={uploadCredHook.isSlow}
                  label="Submit for Verification"
                  loadingLabel="Uploading..."
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD SERVICE */}
      {showServiceModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Add Clinical Service</h3>
              <button type="button" onClick={() => setShowServiceModal(false)} className="text-slate-500 cursor-pointer">
                Close
              </button>
            </div>
            <form ref={serviceHook.formRef} onSubmit={handleCreateService} noValidate className="space-y-3">
              <FormBannerError message={serviceHook.fieldErrors.form} />
              <div>
                <label className="block font-semibold mb-1">Service Name *</label>
                <input
                  name="name"
                  value={serviceForm.name}
                  onChange={(e) => {
                    serviceHook.clearFieldError('name');
                    setServiceForm({ ...serviceForm, name: e.target.value });
                  }}
                  placeholder="e.g. Comprehensive Diabetes Review"
                  className={getInputErrorClass(serviceHook.fieldErrors.name, 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                />
                <FormFieldError message={serviceHook.fieldErrors.name} />
              </div>
              <div>
                <label className="block font-semibold mb-1">Assigned Professional (Optional)</label>
                <select
                  value={serviceForm.professional_id}
                  onChange={(e) => setServiceForm({ ...serviceForm, professional_id: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">All Practitioners in Centre</option>
                  {professionals.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Duration (minutes)</label>
                  <input
                    name="duration_minutes"
                    type="number"
                    min="5"
                    value={serviceForm.duration_minutes}
                    onChange={(e) => {
                      serviceHook.clearFieldError('duration_minutes');
                      setServiceForm({ ...serviceForm, duration_minutes: e.target.value });
                    }}
                    className={getInputErrorClass(serviceHook.fieldErrors.duration_minutes, 'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none')}
                  />
                  <FormFieldError message={serviceHook.fieldErrors.duration_minutes} />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Fee (KES)</label>
                  <input
                    name="fee_kes"
                    type="number"
                    min="0"
                    value={serviceForm.fee_kes}
                    onChange={(e) => {
                      serviceHook.clearFieldError('fee_kes');
                      setServiceForm({ ...serviceForm, fee_kes: e.target.value });
                    }}
                    className={getInputErrorClass(serviceHook.fieldErrors.fee_kes, 'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none')}
                  />
                  <FormFieldError message={serviceHook.fieldErrors.fee_kes} />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Description</label>
                <textarea
                  rows={2}
                  value={serviceForm.description}
                  onChange={(e) => setServiceForm({ ...serviceForm, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowServiceModal(false)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={serviceHook.isSubmitting}
                  isSlow={serviceHook.isSlow}
                  label="Save Service"
                  loadingLabel="Saving..."
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CONSULTATION ENCOUNTER WORKSPACE (Clinical Roles Only) */}
      {activeEncounterAppt && canViewClinicalNotes && can('clinical_consultations', 'READ') && (() => {
        const isLockedCompleted =
          activeEncounterAppt.status === 'completed' || Boolean(activeEncounterAppt.is_clinical_record_locked);
        const canSendVideoLink = ['confirmed', 'awaiting_consultation', 'in_progress'].includes(activeEncounterAppt.status);
        const disciplineName =
          rbacContext?.practitioner_subtype || activeEncounterAppt.professional_category || '';
        const isPrescribingDenied = ['Counsellor', 'Psychologist', 'Nutritionist & Dietitian'].includes(disciplineName);

        return (
          <div className="fixed inset-0 z-50 bg-slate-950/75 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
            <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-3xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {activeEncounterAppt.appointment_number} · {activeEncounterAppt.consultation_mode.toUpperCase()} CONSULTATION ·{' '}
                    <span className="font-mono text-slate-800">{activeEncounterAppt.status.toUpperCase()}</span>
                  </p>
                  <h3 className="text-base font-bold text-slate-900">
                    {activeEncounterAppt.customer_name} with {activeEncounterAppt.professional_name}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {activeEncounterAppt.scheduled_date} at {activeEncounterAppt.scheduled_time}
                    {activeEncounterAppt.consultation_room ? ` · ${activeEncounterAppt.consultation_room}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openClientHistory(activeEncounterAppt.customer_id, activeEncounterAppt)}
                    className="px-3 py-1.5 border border-slate-300 text-slate-800 hover:bg-slate-50 rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                  >
                    View Client History
                  </button>
                  <button type="button" onClick={() => setActiveEncounterAppt(null)} className="text-slate-500 cursor-pointer font-semibold">
                    Close
                  </button>
                </div>
              </div>

              {isLockedCompleted && (
                <div className="p-3 bg-slate-100 border border-slate-300 rounded-lg text-slate-900 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-slate-700 shrink-0" />
                  <span>
                    <strong>Immutable Completed Clinical Record:</strong> Original clinical notes, diagnosis, and patient summary are permanently locked. Any clinical correction requires an appended dated addendum below.
                  </span>
                </div>
              )}

              {/* Always-Visible Clinical SOS & Suicide Risk Assessment Bar */}
              <ConsultationCrisisToolkit
                facilityId={facility.id}
                facilityName={facility.name}
                consultationId={activeEncounterAppt.id}
                clientName={activeEncounterAppt.customer_name}
                clientPhone={activeEncounterAppt.customer_phone}
                consultationMode={activeEncounterAppt.consultation_mode as any}
              />

              {/* External Video Link Management (Module 2) */}
              {activeEncounterAppt.consultation_mode === 'video' && (
                <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Video className="w-4 h-4 text-cyan-700" />
                      <span>External Video Consultation Link</span>
                    </h4>
                    {activeEncounterAppt.video_room_url && (
                      <span className="text-[11px] font-semibold text-emerald-700">
                        {activeEncounterAppt.video_platform || 'External'} Link Ready
                      </span>
                    )}
                  </div>
                  {!canSendVideoLink && !isLockedCompleted ? (
                    <p className="text-[11px] text-amber-800">
                      Video meeting links can only be added or sent once payment is verified and booking is confirmed (current status: {activeEncounterAppt.status}).
                    </p>
                  ) : !isLockedCompleted ? (
                    <form ref={videoLinkHook.formRef} onSubmit={handleSaveVideoLink} noValidate className="space-y-2.5">
                      <FormBannerError message={videoLinkHook.fieldErrors.form} />
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <label className="block font-semibold mb-1">Video Platform</label>
                          <select
                            value={videoForm.video_platform}
                            onChange={(e) => setVideoForm({ ...videoForm, video_platform: e.target.value as any })}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="Microsoft Teams">Microsoft Teams</option>
                            <option value="Google Meet">Google Meet</option>
                            <option value="Zoom">Zoom</option>
                            <option value="Other">Other</option>
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block font-semibold mb-1">Meeting Room URL (https://) *</label>
                          <input
                            name="video_room_url"
                            type="url"
                            value={videoForm.video_room_url}
                            onChange={(e) => {
                              videoLinkHook.clearFieldError('video_room_url');
                              setVideoForm({ ...videoForm, video_room_url: e.target.value });
                            }}
                            placeholder="https://meet.google.com/... or https://teams.microsoft.com/..."
                            className={getInputErrorClass(videoLinkHook.fieldErrors.video_room_url, 'w-full px-2.5 py-1.5 border rounded-lg font-mono focus:outline-none')}
                          />
                          <FormFieldError message={videoLinkHook.fieldErrors.video_room_url} />
                        </div>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          value={videoForm.video_instructions}
                          onChange={(e) => setVideoForm({ ...videoForm, video_instructions: e.target.value })}
                          placeholder="Optional join instructions or passcode..."
                          className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg"
                        />
                        <FormSubmitButton
                          isSubmitting={videoLinkHook.isSubmitting}
                          isSlow={videoLinkHook.isSlow}
                          label={activeEncounterAppt.video_room_url ? 'Update Video Link' : 'Save & Notify Client'}
                          loadingLabel="Saving..."
                          className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold whitespace-nowrap"
                        />
                      </div>
                    </form>
                  ) : activeEncounterAppt.video_room_url ? (
                    <p className="font-mono text-[11px] text-slate-700">
                      {activeEncounterAppt.video_platform}: {activeEncounterAppt.video_room_url}
                    </p>
                  ) : null}
                </div>
              )}

              {/* Messages */}
              <div className="border border-slate-200 rounded-lg p-3 space-y-2 max-h-40 overflow-y-auto bg-slate-50">
                {encounterMessages.map((m) => (
                  <div key={m.id} className="p-2 bg-white border border-slate-200 rounded">
                    <p className="text-[10px] font-bold text-slate-500 uppercase">
                      {m.sender_name} · {m.sent_at.slice(11, 16)}
                    </p>
                    <p className="text-slate-800 mt-0.5">{m.message_text}</p>
                  </div>
                ))}
              </div>

              {!isLockedCompleted && (
                <div className="flex gap-2">
                  <input
                    value={chatDraft}
                    onChange={(e) => setChatDraft(e.target.value)}
                    placeholder="Write confidential clinical message to patient..."
                    className="flex-1 px-3 py-2 border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={handleSendEncounterMessage}
                    className="px-3.5 py-2 bg-slate-900 text-white rounded-lg font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send</span>
                  </button>
                </div>
              )}

              {/* Digital Prescription Writer inside Consultation (Module 3) */}
              {!isLockedCompleted && (
                <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="font-bold text-slate-900">Digital Prescription (Optional Before Closure)</h4>
                      <p className="text-[11px] text-slate-500">
                        Generates an immutable signed Rx PDF for client download and pharmacy sharing.
                      </p>
                    </div>
                    {!isPrescribingDenied && (
                      <button
                        type="button"
                        onClick={() => setShowRxBuilder((v) => !v)}
                        className="px-3 py-1.5 border border-slate-300 text-slate-800 hover:bg-slate-50 rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                      >
                        {showRxBuilder ? 'Hide Prescription Form' : 'Write Prescription'}
                      </button>
                    )}
                  </div>

                  {isPrescribingDenied && (
                    <p className="text-[11px] text-amber-800">
                      Prescribing Scope Enforced: Practitioners under "{disciplineName}" are not authorised to issue medication prescriptions.
                    </p>
                  )}

                  {issuedRxBanner && (
                    <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between gap-2 text-emerald-900">
                      <span>
                        Issued <strong>{issuedRxBanner.ref}</strong> (Code: <span className="font-mono">{issuedRxBanner.code}</span>)
                      </span>
                      <a
                        href={issuedRxBanner.pdfUrl}
                        download={`${issuedRxBanner.ref}.pdf`}
                        className="px-2.5 py-1 bg-emerald-700 text-white rounded font-semibold"
                      >
                        Download Rx PDF
                      </a>
                    </div>
                  )}

                  {showRxBuilder && !isPrescribingDenied && (
                    <form ref={consultRxHook.formRef} onSubmit={handleIssueConsultationRx} noValidate className="space-y-3 border-t border-slate-100 pt-3">
                      <FormBannerError message={consultRxHook.fieldErrors.form} />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block font-semibold mb-1">Diagnosis / Clinical Indication *</label>
                          <input
                            name="diagnosis_indication"
                            value={rxBuilder.diagnosis_indication}
                            onChange={(e) => {
                              consultRxHook.clearFieldError('diagnosis_indication');
                              setRxBuilder({ ...rxBuilder, diagnosis_indication: e.target.value });
                            }}
                            placeholder="e.g. Acute bacterial pharyngitis"
                            className={getInputErrorClass(consultRxHook.fieldErrors.diagnosis_indication, 'w-full px-2.5 py-1.5 border rounded-lg focus:outline-none')}
                          />
                          <FormFieldError message={consultRxHook.fieldErrors.diagnosis_indication} />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">General Patient Instructions</label>
                          <input
                            value={rxBuilder.general_instructions}
                            onChange={(e) => setRxBuilder({ ...rxBuilder, general_instructions: e.target.value })}
                            placeholder="e.g. Complete full antibiotic course"
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                          />
                        </div>
                      </div>

                      <div className="space-y-2" data-field="medications">
                        {rxBuilder.medications.map((med, mi) => (
                          <div key={mi} className="p-2.5 border border-slate-200 rounded-lg space-y-2">
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                              <input
                                placeholder="Medicine name *"
                                value={med.medicine_name}
                                onChange={(e) => {
                                  consultRxHook.clearFieldError('medications');
                                  const meds = [...rxBuilder.medications];
                                  meds[mi] = { ...meds[mi], medicine_name: e.target.value };
                                  setRxBuilder({ ...rxBuilder, medications: meds });
                                }}
                                className="px-2 py-1 border border-slate-300 rounded"
                              />
                              <input
                                placeholder="Strength (500mg) *"
                                value={med.strength}
                                onChange={(e) => {
                                  consultRxHook.clearFieldError('medications');
                                  const meds = [...rxBuilder.medications];
                                  meds[mi] = { ...meds[mi], strength: e.target.value };
                                  setRxBuilder({ ...rxBuilder, medications: meds });
                                }}
                                className="px-2 py-1 border border-slate-300 rounded"
                              />
                              <input
                                placeholder="Dosage (1 tab) *"
                                value={med.dosage}
                                onChange={(e) => {
                                  consultRxHook.clearFieldError('medications');
                                  const meds = [...rxBuilder.medications];
                                  meds[mi] = { ...meds[mi], dosage: e.target.value };
                                  setRxBuilder({ ...rxBuilder, medications: meds });
                                }}
                                className="px-2 py-1 border border-slate-300 rounded"
                              />
                              <input
                                placeholder="Frequency (BD/TDS) *"
                                value={med.frequency}
                                onChange={(e) => {
                                  consultRxHook.clearFieldError('medications');
                                  const meds = [...rxBuilder.medications];
                                  meds[mi] = { ...meds[mi], frequency: e.target.value };
                                  setRxBuilder({ ...rxBuilder, medications: meds });
                                }}
                                className="px-2 py-1 border border-slate-300 rounded"
                              />
                              <input
                                placeholder="Duration (5 days) *"
                                value={med.duration}
                                onChange={(e) => {
                                  consultRxHook.clearFieldError('medications');
                                  const meds = [...rxBuilder.medications];
                                  meds[mi] = { ...meds[mi], duration: e.target.value };
                                  setRxBuilder({ ...rxBuilder, medications: meds });
                                }}
                                className="px-2 py-1 border border-slate-300 rounded"
                              />
                              <input
                                placeholder="Quantity (10 tabs) *"
                                value={med.quantity}
                                onChange={(e) => {
                                  consultRxHook.clearFieldError('medications');
                                  const meds = [...rxBuilder.medications];
                                  meds[mi] = { ...meds[mi], quantity: e.target.value };
                                  setRxBuilder({ ...rxBuilder, medications: meds });
                                }}
                                className="px-2 py-1 border border-slate-300 rounded"
                              />
                              <input
                                placeholder="Route (Oral)"
                                value={med.route}
                                onChange={(e) => {
                                  const meds = [...rxBuilder.medications];
                                  meds[mi] = { ...meds[mi], route: e.target.value };
                                  setRxBuilder({ ...rxBuilder, medications: meds });
                                }}
                                className="px-2 py-1 border border-slate-300 rounded"
                              />
                              <input
                                placeholder="Extra notes / refills"
                                value={med.additional_instructions}
                                onChange={(e) => {
                                  const meds = [...rxBuilder.medications];
                                  meds[mi] = { ...meds[mi], additional_instructions: e.target.value };
                                  setRxBuilder({ ...rxBuilder, medications: meds });
                                }}
                                className="px-2 py-1 border border-slate-300 rounded"
                              />
                            </div>
                          </div>
                        ))}
                        <FormFieldError message={consultRxHook.fieldErrors.medications} />
                      </div>

                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() =>
                            setRxBuilder({
                              ...rxBuilder,
                              medications: [
                                ...rxBuilder.medications,
                                {
                                  medicine_name: '',
                                  strength: '',
                                  dosage: '',
                                  route: 'Oral',
                                  frequency: '',
                                  duration: '',
                                  quantity: '',
                                  refill_instructions: '',
                                  additional_instructions: '',
                                },
                              ],
                            })
                          }
                          className="font-semibold text-slate-700 hover:underline cursor-pointer"
                        >
                          + Add Medication Row
                        </button>
                        <FormSubmitButton
                          isSubmitting={consultRxHook.isSubmitting}
                          isSlow={consultRxHook.isSlow}
                          label="Issue Digital Rx PDF"
                          loadingLabel="Generating Rx PDF..."
                          className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold"
                        />
                      </div>
                    </form>
                  )}
                </div>
              )}

              {/* Post-Consultation Multi-Document Prescriptions, Labs & Referrals Builder */}
              {activeEncounterAppt && (
                <ConsultationPostIssuanceBuilder
                  consultationId={activeEncounterAppt.id}
                  appointmentNumber={activeEncounterAppt.appointment_number}
                  patientName={activeEncounterAppt.customer_name}
                  defaultDiagnosis={completionNotes.customer_summary || ''}
                  sourceContext="consultation"
                />
              )}

              {/* Live Consultation Audio Scribe & Consultant-Reviewed Notes */}
              {!isLockedCompleted && (
                <ConsultationAudioScribePanel
                  consultationType={/psycholog|counsell|mental|therap/i.test(disciplineName) ? 'counselling' : 'medical'}
                  facilityId={facility.id}
                  patientId={activeEncounterAppt.customer_id}
                  patientName={activeEncounterAppt.customer_name}
                  patientPhone={activeEncounterAppt.customer_phone}
                  appointmentId={activeEncounterAppt.id}
                  modality={activeEncounterAppt.consultation_mode}
                  allowDirectSave={false}
                  applyButtonLabel="Apply Reviewed Notes to Encounter Form"
                  onApplyToForm={(draft: ReviewedConsultationDraft) => {
                    const clinicalText = [
                      draft.chiefComplaint ? `Presenting Concern: ${draft.chiefComplaint}` : '',
                      draft.diagnosisOrFormulation ? `Assessment / Formulation: ${draft.diagnosisOrFormulation}` : '',
                      draft.summaryNotes,
                      draft.treatmentOrActionPlan ? `Plan: ${draft.treatmentOrActionPlan}` : '',
                    ]
                      .filter(Boolean)
                      .join('\n\n');
                    setCompletionNotes((prev) => ({
                      ...prev,
                      confidential_clinical_notes: clinicalText,
                      customer_summary: draft.patientFriendlySummary || draft.summaryNotes,
                      recommendations: draft.recommendationsText || prev.recommendations,
                    }));
                    setEncounterAudioMeta({
                      audio_transcript: draft.transcript,
                      ai_generated_summary: draft.aiGeneratedSummary,
                      ai_transcription_model: draft.aiTranscriptionModel,
                      ai_summary_model: draft.aiSummaryModel,
                      consultant_reviewed_at: draft.consultantReviewedAt,
                      consultant_edited: draft.consultantEdited,
                      share_with_care_team: draft.shareWithCareTeam,
                    });
                    notifySuccess('Reviewed transcript and summary notes applied to encounter completion form.');
                  }}
                />
              )}

              {isLockedCompleted && encounterSession?.audio_transcript && (
                <details className="border border-slate-200 rounded-xl p-3 bg-slate-50 text-xs">
                  <summary className="font-semibold text-slate-800 cursor-pointer">
                    View Saved Consultation Audio Transcript (Consultant Reviewed{encounterSession.consultant_edited ? ' & Edited' : ''})
                  </summary>
                  <p className="mt-2 text-slate-700 whitespace-pre-line leading-relaxed">
                    {encounterSession.audio_transcript}
                  </p>
                </details>
              )}

              {/* Clinical Documentation & Completion (Strictly Read-Only after Completion) */}
              <div className="space-y-2.5 pt-2 border-t border-slate-200">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Confidential Practitioner Clinical Notes * (Strictly Private — Hidden from SuperAdmin)
                  </label>
                  <textarea
                    rows={2}
                    readOnly={isLockedCompleted}
                    value={completionNotes.confidential_clinical_notes}
                    onChange={(e) =>
                      setCompletionNotes({ ...completionNotes, confidential_clinical_notes: e.target.value })
                    }
                    className={`w-full px-3 py-2 border border-slate-300 rounded-lg ${isLockedCompleted ? 'bg-slate-50 text-slate-700' : ''}`}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Patient-Facing Consultation Summary &amp; Guidance *
                  </label>
                  <textarea
                    rows={2}
                    readOnly={isLockedCompleted}
                    value={completionNotes.customer_summary}
                    onChange={(e) => setCompletionNotes({ ...completionNotes, customer_summary: e.target.value })}
                    className={`w-full px-3 py-2 border border-slate-300 rounded-lg ${isLockedCompleted ? 'bg-slate-50 text-slate-700' : ''}`}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      Recommendations (comma-separated)
                    </label>
                    <input
                      readOnly={isLockedCompleted}
                      value={completionNotes.recommendations}
                      onChange={(e) => setCompletionNotes({ ...completionNotes, recommendations: e.target.value })}
                      placeholder="e.g. Daily BP log, Low-sodium diet"
                      className={`w-full px-3 py-2 border border-slate-300 rounded-lg ${isLockedCompleted ? 'bg-slate-50 text-slate-700' : ''}`}
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">Follow-Up Date</label>
                    <input
                      type="date"
                      readOnly={isLockedCompleted}
                      disabled={isLockedCompleted}
                      value={completionNotes.follow_up_date}
                      onChange={(e) => setCompletionNotes({ ...completionNotes, follow_up_date: e.target.value })}
                      className={`w-full px-3 py-2 border border-slate-300 rounded-lg ${isLockedCompleted ? 'bg-slate-50 text-slate-700' : ''}`}
                    />
                  </div>
                </div>
                {!isLockedCompleted ? (
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={handleCompleteConsultation}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold cursor-pointer"
                    >
                      Mark Consultation Completed &amp; Lock Clinical Notes
                    </button>
                  </div>
                ) : (
                  <div className="border-t border-slate-200 pt-3 space-y-3">
                    {activeEncounterAppt.prescription_ids && activeEncounterAppt.prescription_ids.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-700">Issued Prescriptions:</span>
                        {activeEncounterAppt.prescription_ids.map((rxId, ridx) => (
                          <button
                            key={rxId}
                            type="button"
                            onClick={async () => {
                              try {
                                await api.downloadPrescriptionPdf(rxId, `DOC-RX-2026-0101.pdf`);
                                emitAppToast(`Successfully downloaded prescription #${ridx + 1} PDF`, 'success');
                              } catch (err: any) {
                                emitAppToast(sanitizeFriendlyErrorMessage(err?.message) || 'Authentication required / download failed', 'error');
                              }
                            }}
                            className="px-2.5 py-1 border border-emerald-300 bg-emerald-50 text-emerald-800 rounded font-semibold cursor-pointer text-xs hover:bg-emerald-100 transition-colors"
                          >
                            Download Rx #{ridx + 1} PDF
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="space-y-2">
                      <h4 className="font-bold text-slate-900">
                        Dated Clinical Addenda ({(encounterSession?.addenda || []).length})
                      </h4>
                      {(encounterSession?.addenda || []).length > 0 && (
                        <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                          {(encounterSession?.addenda || []).map((ad) => (
                            <div key={ad.id} className="p-2.5 space-y-1 text-[11px]">
                              <div className="flex justify-between font-mono text-slate-500">
                                <span>
                                  {ad.author_name} {ad.author_reg_number ? `(${ad.author_reg_number})` : ''}
                                </span>
                                <span>{ad.created_at.slice(0, 16).replace('T', ' ')}</span>
                              </div>
                              <p className="text-slate-700">
                                <strong>Reason:</strong> {ad.reason_for_correction}
                              </p>
                              <p className="text-slate-900">{ad.addendum_text}</p>
                            </div>
                          ))}
                        </div>
                      )}
                      <form ref={consultAddendumHook.formRef} onSubmit={handleAppendConsultAddendum} noValidate className="space-y-2 border border-slate-200 rounded-lg p-3">
                        <p className="font-semibold text-slate-800">Append Timestamped Addendum</p>
                        <FormBannerError message={consultAddendumHook.fieldErrors.form} />
                        <div>
                          <input
                            name="reason_for_correction"
                            value={consultAddendumForm.reason_for_correction}
                            onChange={(e) => {
                              consultAddendumHook.clearFieldError('reason_for_correction');
                              setConsultAddendumForm({ ...consultAddendumForm, reason_for_correction: e.target.value });
                            }}
                            placeholder="Reason for correction / follow-up update *"
                            className={getInputErrorClass(consultAddendumHook.fieldErrors.reason_for_correction, 'w-full px-2.5 py-1.5 border rounded focus:outline-none')}
                          />
                          <FormFieldError message={consultAddendumHook.fieldErrors.reason_for_correction} />
                        </div>
                        <div>
                          <textarea
                            name="addendum_text"
                            rows={2}
                            value={consultAddendumForm.addendum_text}
                            onChange={(e) => {
                              consultAddendumHook.clearFieldError('addendum_text');
                              setConsultAddendumForm({ ...consultAddendumForm, addendum_text: e.target.value });
                            }}
                            placeholder="Enter addendum clinical details *"
                            className={getInputErrorClass(consultAddendumHook.fieldErrors.addendum_text, 'w-full px-2.5 py-1.5 border rounded focus:outline-none')}
                          />
                          <FormFieldError message={consultAddendumHook.fieldErrors.addendum_text} />
                        </div>
                        <div className="flex justify-end">
                          <FormSubmitButton
                            isSubmitting={consultAddendumHook.isSubmitting}
                            isSlow={consultAddendumHook.isSlow}
                            label="Append Signed Addendum"
                            loadingLabel="Saving..."
                            className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded font-semibold"
                          />
                        </div>
                      </form>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: EDIT PRACTITIONER PROFILE */}
      {editingProf && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Edit Practitioner Profile · {editingProf.full_name}</h3>
              <button type="button" onClick={() => setEditingProf(null)} className="text-slate-500 cursor-pointer">
                Close
              </button>
            </div>
            <form ref={editProfHook.formRef} onSubmit={handleUpdatePractitioner} noValidate className="space-y-3">
              <FormBannerError message={editProfHook.fieldErrors.form} />

              <div className="space-y-3 bg-slate-50 border border-slate-200 p-3.5 rounded-xl">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-slate-900">Account Access, Activation &amp; Password Reset</p>
                  <button
                    type="button"
                    disabled={resendingInvite || !editingProf.email}
                    onClick={handleResendPractitionerInvite}
                    className="px-3 py-1.5 bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer text-xs shrink-0"
                  >
                    {resendingInvite ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                    <span>Resend Invite</span>
                  </button>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-200">
                  <label className="block font-semibold text-slate-700">Reset Practitioner Password (Admin Direct)</label>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={newPracPassword}
                      onChange={(e) => setNewPracPassword(e.target.value)}
                      placeholder="New password (min 6 chars)"
                      className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg bg-white text-sm"
                    />
                    <button
                      type="button"
                      disabled={resettingPracPassword || newPracPassword.length < 6}
                      onClick={handleResetPractitionerPassword}
                      className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-semibold rounded-lg text-xs cursor-pointer"
                    >
                      {resettingPracPassword ? 'Resetting...' : 'Reset Password'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Full Name *</label>
                  <input
                    name="full_name"
                    value={editProfForm.full_name}
                    onChange={(e) => {
                      editProfHook.clearFieldError('full_name');
                      setEditProfForm({ ...editProfForm, full_name: e.target.value });
                    }}
                    className={getInputErrorClass(editProfHook.fieldErrors.full_name, 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                  />
                  <FormFieldError message={editProfHook.fieldErrors.full_name} />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Account Status</label>
                  <select
                    value={editProfForm.status}
                    onChange={(e) => setEditProfForm({ ...editProfForm, status: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Registration / License Number *</label>
                  <input
                    name="registration_number"
                    value={editProfForm.registration_number}
                    onChange={(e) => {
                      editProfHook.clearFieldError('registration_number');
                      setEditProfForm({ ...editProfForm, registration_number: e.target.value });
                    }}
                    className={getInputErrorClass(editProfHook.fieldErrors.registration_number, 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                  />
                  <FormFieldError message={editProfHook.fieldErrors.registration_number} />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Licensing Body *</label>
                  <input
                    name="licensing_body"
                    value={editProfForm.licensing_body}
                    onChange={(e) => {
                      editProfHook.clearFieldError('licensing_body');
                      setEditProfForm({ ...editProfForm, licensing_body: e.target.value });
                    }}
                    className={getInputErrorClass(editProfHook.fieldErrors.licensing_body, 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                  />
                  <FormFieldError message={editProfHook.fieldErrors.licensing_body} />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Consultation Fee (KES)</label>
                  <input
                    type="number"
                    min="0"
                    value={editProfForm.consultation_fee_kes}
                    onChange={(e) => setEditProfForm({ ...editProfForm, consultation_fee_kes: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Years Experience</label>
                  <input
                    type="number"
                    min="0"
                    value={editProfForm.years_experience}
                    onChange={(e) => setEditProfForm({ ...editProfForm, years_experience: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Qualifications (comma-separated)</label>
                <input
                  value={editProfForm.qualifications}
                  onChange={(e) => setEditProfForm({ ...editProfForm, qualifications: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Specializations (comma-separated)</label>
                <input
                  value={editProfForm.specializations}
                  onChange={(e) => setEditProfForm({ ...editProfForm, specializations: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Clinical Bio</label>
                <textarea
                  rows={2}
                  value={editProfForm.bio}
                  onChange={(e) => setEditProfForm({ ...editProfForm, bio: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingProf(null)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={editProfHook.isSubmitting}
                  isSlow={editProfHook.isSlow}
                  label="Save Changes"
                  loadingLabel="Saving..."
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ORGANISATION GOVERNANCE (ADMINISTRATOR & CLINICAL DIRECTOR) */}
      {showGovModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Organisation Governance &amp; Clinical Oversight</h3>
                <p className="text-[11px] text-slate-500">
                  Assign Facility Management (Administrator) and Clinical Oversight (Clinical Director) under {facility.name}.
                </p>
              </div>
              <button type="button" onClick={() => setShowGovModal(false)} className="text-slate-500 cursor-pointer">
                Close
              </button>
            </div>
            <form ref={govHook.formRef} onSubmit={handleSaveGovernance} noValidate className="space-y-4">
              <FormBannerError message={govHook.fieldErrors.form} />
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                <p className="font-bold text-slate-900">1. Administrator (Facility Management)</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Administrator Name</label>
                    <input
                      value={govForm.administrator_name}
                      onChange={(e) => setGovForm({ ...govForm, administrator_name: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Administrator Email</label>
                    <input
                      name="administrator_email"
                      type="email"
                      value={govForm.administrator_email}
                      onChange={(e) => {
                        govHook.clearFieldError('administrator_email');
                        setGovForm({ ...govForm, administrator_email: e.target.value });
                      }}
                      className={getInputErrorClass(govHook.fieldErrors.administrator_email, 'w-full px-3 py-2 border rounded-lg bg-white focus:outline-none')}
                    />
                    <FormFieldError message={govHook.fieldErrors.administrator_email} />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Administrator Phone</label>
                    <input
                      name="administrator_phone"
                      value={govForm.administrator_phone}
                      onChange={(e) => {
                        govHook.clearFieldError('administrator_phone');
                        setGovForm({ ...govForm, administrator_phone: e.target.value });
                      }}
                      placeholder="0712 345 678"
                      className={getInputErrorClass(govHook.fieldErrors.administrator_phone, 'w-full px-3 py-2 border rounded-lg bg-white focus:outline-none')}
                    />
                    <FormFieldError message={govHook.fieldErrors.administrator_phone} />
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-3">
                <p className="font-bold text-slate-900">2. Clinical Director (Clinical Oversight)</p>
                {professionals.length > 0 && (
                  <div>
                    <label className="block font-semibold mb-1">Quick-Assign from Existing Practitioners (Optional)</label>
                    <select
                      value={govForm.clinical_director_prof_id}
                      onChange={(e) => {
                        const profId = e.target.value;
                        const matched = professionals.find((p) => p.id === profId);
                        setGovForm({
                          ...govForm,
                          clinical_director_prof_id: profId,
                          clinical_director_name: matched?.full_name || govForm.clinical_director_name,
                          clinical_director_reg_number: matched?.registration_number || govForm.clinical_director_reg_number,
                          clinical_director_licensing_body: matched?.licensing_body || govForm.clinical_director_licensing_body,
                          clinical_director_email: matched?.email || govForm.clinical_director_email,
                          clinical_director_phone: matched?.phone || govForm.clinical_director_phone,
                        });
                      }}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="">-- Enter manually or select a practitioner --</option>
                      {professionals.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.full_name} ({p.category_name} · {p.licensing_body} {p.registration_number})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Clinical Director Full Name</label>
                    <input
                      value={govForm.clinical_director_name}
                      onChange={(e) => setGovForm({ ...govForm, clinical_director_name: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">License / Registration No.</label>
                    <input
                      value={govForm.clinical_director_reg_number}
                      onChange={(e) => setGovForm({ ...govForm, clinical_director_reg_number: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Licensing Body</label>
                    <input
                      value={govForm.clinical_director_licensing_body}
                      onChange={(e) => setGovForm({ ...govForm, clinical_director_licensing_body: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Clinical Director Email</label>
                    <input
                      name="clinical_director_email"
                      type="email"
                      value={govForm.clinical_director_email}
                      onChange={(e) => {
                        govHook.clearFieldError('clinical_director_email');
                        setGovForm({ ...govForm, clinical_director_email: e.target.value });
                      }}
                      className={getInputErrorClass(govHook.fieldErrors.clinical_director_email, 'w-full px-3 py-2 border rounded-lg bg-white focus:outline-none')}
                    />
                    <FormFieldError message={govHook.fieldErrors.clinical_director_email} />
                  </div>
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={govForm.create_clinical_director_login}
                    onChange={(e) =>
                      setGovForm({ ...govForm, create_clinical_director_login: e.target.checked })
                    }
                  />
                  <span className="font-semibold text-slate-800">
                    Provision / assign a dedicated Clinical Director sign-in account under {facility.name}
                  </span>
                </label>
                {govForm.create_clinical_director_login && (
                  <div>
                    <label className="block font-semibold mb-1">Initial Password (optional, defaults to Afya#2026)</label>
                    <input
                      name="clinical_director_password"
                      type="password"
                      value={govForm.clinical_director_password}
                      onChange={(e) => {
                        govHook.clearFieldError('clinical_director_password');
                        setGovForm({ ...govForm, clinical_director_password: e.target.value });
                      }}
                      className={getInputErrorClass(govHook.fieldErrors.clinical_director_password, 'w-full px-3 py-2 border rounded-lg bg-white focus:outline-none')}
                    />
                    <FormFieldError message={govHook.fieldErrors.clinical_director_password} />
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowGovModal(false)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={govHook.isSubmitting}
                  isSlow={govHook.isSlow}
                  label="Save Governance"
                  loadingLabel="Saving..."
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PRACTITIONER ACTIVATION INVITE (MODULE 4 — NO PLAINTEXT PASSWORDS) */}
      {activationInviteInfo && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Practitioner Activation Invite · {activationInviteInfo.practitioner_name}
              </h3>
              <button type="button" onClick={() => setActivationInviteInfo(null)} className="text-slate-500 cursor-pointer">
                Close
              </button>
            </div>
            <p className="text-slate-600">{activationInviteInfo.security_notice}</p>
            <div className="p-3 border border-slate-200 rounded-lg bg-slate-50 space-y-1 font-mono text-[11px] break-all">
              <p>
                <strong>Activation URL:</strong> {activationInviteInfo.activation_url}
              </p>
              <p>
                <strong>One-Time Token:</strong> {activationInviteInfo.activation_token}
              </p>
              <p>
                <strong>Expires At:</strong> {activationInviteInfo.expires_at.slice(0, 16).replace('T', ' ')}
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(activationInviteInfo.activation_token).catch(() => {});
                  notifySuccess('Activation token copied to clipboard.');
                }}
                className="px-3.5 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
              >
                Copy Token
              </button>
              <button
                type="button"
                onClick={() => setActivationInviteInfo(null)}
                className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CREDENTIAL PREVIEW (SIGNED URL) */}
      {credPreviewDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-5 space-y-3 text-xs max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-3xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900">{credPreviewDoc.title}</h3>
              <div className="flex items-center gap-2">
                <a
                  href={credPreviewDoc.downloadUrl}
                  download
                  className="px-3 py-1 bg-slate-900 text-white rounded font-semibold"
                >
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => setCredPreviewDoc(null)}
                  className="px-3 py-1 border border-slate-300 rounded font-semibold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
            {credPreviewDoc.mime && credPreviewDoc.mime.startsWith('image/') ? (
              <div className="flex justify-center bg-slate-100 rounded-lg p-3 max-h-[70dvh] overflow-auto">
                <img src={credPreviewDoc.url} alt={credPreviewDoc.title} loading="lazy" decoding="async" className="max-h-[65dvh] object-contain" />
              </div>
            ) : (
              <iframe
                title={credPreviewDoc.title}
                src={credPreviewDoc.url}
                className="w-full h-[70vh] border border-slate-200 rounded-lg"
              />
            )}
          </div>
        </div>
      )}

      {/* MODAL: READ-ONLY CLIENT CLINICAL HISTORY (MODULE 8) */}
      {clientHistoryModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-3xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Client Clinical History (Read-Only Pre-Consultation Review)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Strictly restricted to licensed practitioners with clinical access clearance.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setClientHistoryModal(null)}
                className="text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>

            {clientHistoryModal.loading ? (
              <div className="py-10 text-center text-slate-500">Loading client clinical record...</div>
            ) : clientHistoryModal.error ? (
              <div className="p-4 bg-rose-50 border border-rose-200 rounded-lg text-rose-800">
                {clientHistoryModal.error}
              </div>
            ) : clientHistoryModal.data ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-b border-slate-200 pb-3">
                  <div>
                    <span className="text-slate-500">Client Name</span>
                    <p className="font-bold text-slate-900">
                      {clientHistoryModal.data.patient_summary?.full_name || clientHistoryModal.data.patient_summary?.name || 'Client'}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Phone</span>
                    <p className="font-mono text-slate-900">{clientHistoryModal.data.patient_summary?.phone || '—'}</p>
                  </div>
                  <div>
                    <span className="text-slate-500">Allergies / Conditions</span>
                    <p className="text-slate-900">{clientHistoryModal.data.patient_summary?.allergies || 'None recorded'}</p>
                  </div>
                  <div>
                    <span className="text-slate-500">Total Prior Visits</span>
                    <p className="font-mono font-bold text-slate-900">
                      {(clientHistoryModal.data.consultation_history || []).length}
                    </p>
                  </div>
                </div>

                {clientHistoryModal.data.counselling_access_notice && (
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-700">
                    {clientHistoryModal.data.counselling_access_notice}
                  </div>
                )}

                <div className="space-y-2">
                  <h4 className="font-bold text-slate-900">
                    Cross-Professional Consultation History &amp; Transcripts ({(clientHistoryModal.data.shared_consultation_history || []).length})
                  </h4>
                  <SharedClientHistoryList
                    records={clientHistoryModal.data.shared_consultation_history || []}
                    emptyMessage="No cross-professional consultation notes or transcripts recorded for this client yet."
                  />
                </div>

                <div className="space-y-2">
                  <h4 className="font-bold text-slate-900">Prior Consultations ({(clientHistoryModal.data.consultation_history || []).length})</h4>
                  {(clientHistoryModal.data.consultation_history || []).length === 0 ? (
                    <p className="text-slate-500">No prior completed consultations recorded at this centre.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                      {(clientHistoryModal.data.consultation_history || []).map((c: any) => (
                        <div key={c.id} className="p-2.5 space-y-0.5">
                          <div className="flex justify-between font-mono text-[11px] text-slate-500">
                            <span>
                              {c.appointment_number} · {c.scheduled_date} · {c.professional_name}
                            </span>
                            <span className="uppercase">{c.status}</span>
                          </div>
                          {c.customer_summary && <p className="text-slate-800">{c.customer_summary}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <h4 className="font-bold text-slate-900">Clinical Encounter Notes ({(clientHistoryModal.data.clinical_records || []).length})</h4>
                  {(clientHistoryModal.data.clinical_records || []).length === 0 ? (
                    <p className="text-slate-500">No encounter notes recorded.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                      {(clientHistoryModal.data.clinical_records || []).map((r: any) => (
                        <div key={r.id} className="p-2.5 space-y-1">
                          <p className="font-semibold text-slate-900">
                            {r.diagnosis_summary} · <span className="font-mono text-[11px]">{r.created_at?.slice(0, 10)}</span>
                          </p>
                          <p className="text-slate-700">{r.confidential_clinical_notes}</p>
                          {r.audio_transcript && (
                            <details className="text-[11px] text-slate-600">
                              <summary className="cursor-pointer font-semibold">View Consultation Transcript</summary>
                              <p className="mt-1 p-2 bg-slate-50 rounded border border-slate-200 whitespace-pre-line">{r.audio_transcript}</p>
                            </details>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {(clientHistoryModal.data.counselling_records || []).length > 0 && (
                  <div className="space-y-2">
                    <h4 className="font-bold text-slate-900">
                      Counselling &amp; Therapy Notes ({(clientHistoryModal.data.counselling_records || []).length})
                    </h4>
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                      {(clientHistoryModal.data.counselling_records || []).map((cr: any) => (
                        <div key={cr.id} className="p-2.5 space-y-1">
                          <p className="font-semibold text-slate-900">
                            {cr.session_theme} · Session #{cr.session_number} ({cr.clinician_name})
                          </p>
                          <p className="text-slate-700">{cr.confidential_therapy_notes}</p>
                          {cr.audio_transcript && (
                            <details className="text-[11px] text-slate-600">
                              <summary className="cursor-pointer font-semibold">View Therapy Transcript</summary>
                              <p className="mt-1 p-2 bg-slate-50 rounded border border-slate-200 whitespace-pre-line">{cr.audio_transcript}</p>
                            </details>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <h4 className="font-bold text-slate-900">Issued Prescriptions ({(clientHistoryModal.data.prescriptions || []).length})</h4>
                  {(clientHistoryModal.data.prescriptions || []).length === 0 ? (
                    <p className="text-slate-500">No prescriptions recorded.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                      {(clientHistoryModal.data.prescriptions || []).map((rx: any) => (
                        <div key={rx.id} className="p-2.5">
                          <p className="font-mono font-semibold text-slate-900">
                            {rx.prescription_reference || rx.id} · {rx.diagnosis_indication || rx.clinical_indication || 'Rx'}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {clientHistoryModal.apptContext && can('clinical_consultations', 'READ') && (
                  <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        const targetAppt = clientHistoryModal.apptContext!;
                        setClientHistoryModal(null);
                        openEncounter(targetAppt);
                      }}
                      className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer"
                    >
                      Proceed to Start Consultation
                    </button>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};
