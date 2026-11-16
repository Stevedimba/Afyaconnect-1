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
} from 'lucide-react';
import {
  ConsultationAppointment,
  ConsultationMessageRecord,
  ConsultationMode,
  ConsultationRoom,
  ConsultationSessionRecord,
  FacilityConsultationConfig,
  PharmacyTenant,
  ProfessionalAvailabilitySlotRule,
  ProfessionalCategory,
  ProfessionalCredential,
  ProfessionalProfile,
  ProfessionalService,
  UserSession,
} from '../../types';
import { api } from '../../services/api';
import { CorporateManagementView } from '../corporate/CorporateManagementView';
import { FacilityFinanceDashboard } from '../finance/FacilityFinanceDashboard';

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
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [categories, setCategories] = useState<ProfessionalCategory[]>([]);
  const [professionals, setProfessionals] = useState<ProfessionalProfile[]>([]);
  const [credentials, setCredentials] = useState<ProfessionalCredential[]>([]);
  const [services, setServices] = useState<ProfessionalService[]>([]);
  const [availability, setAvailability] = useState<ProfessionalAvailabilitySlotRule[]>([]);
  const [appointments, setAppointments] = useState<ConsultationAppointment[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [stats, setStats] = useState<any>({});
  const [consultationConfig, setConsultationConfig] = useState<FacilityConsultationConfig>({
    physical_enabled: true,
    phone_enabled: true,
    video_enabled: true,
    chat_enabled: true,
    operating_days: [1, 2, 3, 4, 5, 6],
    start_time: '08:00',
    end_time: '18:00',
    default_slot_duration_minutes: 30,
    reschedule_window_hours: 6,
    cancellation_window_hours: 12,
    reschedule_policy: 'Patients may reschedule at least 6 hours prior.',
    cancellation_policy: 'Cancellations permitted up to 12 hours prior.',
  });
  const [rooms, setRooms] = useState<ConsultationRoom[]>([]);

  // Modals
  const [showProfModal, setShowProfModal] = useState(false);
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
    expiry_date: '',
    file_name: '',
    data_url: '',
  });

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

  const notifySuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const loadDashboard = async () => {
    if (!facility?.id) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [dash, catRes] = await Promise.all([
        api.getFacilityDashboard(facility.id),
        api.getPublicFacilityCategories(),
      ]);
      setProfessionals(dash.professionals || []);
      setCredentials(dash.credentials || []);
      setServices(dash.services || []);
      setAvailability(dash.availability || []);
      setAppointments(dash.appointments || []);
      setCustomers(dash.customers || []);
      setStats(dash.stats || {});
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
        setAvailProfId(dash.professionals[0].id);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load Professional Centre dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [facility.id]);

  const handleAddProfessional = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      const res = await api.createFacilityProfessional(facility.id, {
        ...profForm,
        years_experience: Number(profForm.years_experience) || 1,
        consultation_fee_kes: Number(profForm.consultation_fee_kes) || 1000,
      });
      setShowProfModal(false);
      notifySuccess(
        `Added ${res.professional.full_name} (${res.professional.category_name}). Submitted to SuperAdmin for credential verification.`
      );
      loadDashboard();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleUploadCredential = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!credModalProf) return;
    setErrorMsg(null);
    try {
      await api.uploadProfessionalCredential(facility.id, credModalProf.id, {
        ...credForm,
        file_name: credForm.file_name || 'practitioner_credential.pdf',
      });
      setCredModalProf(null);
      notifySuccess(`Uploaded credential document for ${credModalProf.full_name}. Pending SuperAdmin verification.`);
      loadDashboard();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleToggleProfMode = async (prof: ProfessionalProfile, field: 'physical_enabled' | 'phone_enabled' | 'video_enabled' | 'chat_enabled') => {
    try {
      await api.updateFacilityProfessional(facility.id, prof.id, { [field]: !prof[field] });
      loadDashboard();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createFacilityService(facility.id, {
        professional_id: serviceForm.professional_id || undefined,
        service_category: serviceForm.service_category,
        name: serviceForm.name,
        description: serviceForm.description,
        duration_minutes: Number(serviceForm.duration_minutes) || 30,
        fee_kes: Number(serviceForm.fee_kes) || 0,
        supported_modes: serviceForm.supported_modes,
      });
      setShowServiceModal(false);
      setServiceForm({
        professional_id: '',
        service_category: 'consultations',
        name: '',
        description: '',
        duration_minutes: '30',
        fee_kes: '1500',
        supported_modes: ['physical', 'phone', 'video', 'chat'],
      });
      notifySuccess('Consultation service saved.');
      loadDashboard();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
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
      setErrorMsg(err.message);
    }
  };

  const handleSaveProfAvailability = async () => {
    if (!availProfId) return;
    try {
      await api.saveProfessionalAvailability(facility.id, availProfId, availDraft);
      notifySuccess('Saved practitioner availability schedule slots.');
      loadDashboard();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const openEncounter = async (appt: ConsultationAppointment) => {
    setActiveEncounterAppt(appt);
    try {
      const res = await api.getConsultationSession(appt.id);
      setEncounterSession(res.session);
      setEncounterMessages(res.messages || []);
      setCompletionNotes({
        confidential_clinical_notes: res.session?.confidential_clinical_notes || '',
        customer_summary: res.session?.customer_summary || appt.customer_summary || '',
        recommendations: (res.session?.recommendations || []).join(', '),
        follow_up_date: res.session?.follow_up_date || appt.follow_up_date || '',
        follow_up_notes: res.session?.follow_up_notes || appt.follow_up_notes || '',
      });
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleSendEncounterMessage = async () => {
    if (!activeEncounterAppt || !chatDraft.trim()) return;
    try {
      const res = await api.sendConsultationMessage(activeEncounterAppt.id, chatDraft.trim());
      setEncounterMessages((prev) => [...prev, res.message]);
      setChatDraft('');
      loadDashboard();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleTriggerPhone = async (appt: ConsultationAppointment) => {
    try {
      const res = await api.triggerConsultationPhoneCall(appt.id);
      notifySuccess(res.message);
      loadDashboard();
      if (activeEncounterAppt?.id === appt.id) openEncounter(res.appointment);
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleCompleteConsultation = async () => {
    if (!activeEncounterAppt) return;
    try {
      await api.updateConsultationStatus(activeEncounterAppt.id, {
        status: 'completed',
        confidential_clinical_notes: completionNotes.confidential_clinical_notes,
        customer_summary: completionNotes.customer_summary,
        recommendations: completionNotes.recommendations
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        follow_up_date: completionNotes.follow_up_date || undefined,
        follow_up_notes: completionNotes.follow_up_notes || undefined,
      });
      notifySuccess(`Consultation ${activeEncounterAppt.appointment_number} completed & summary shared with customer.`);
      setActiveEncounterAppt(null);
      loadDashboard();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  // Delegate Finance tabs directly to reusable FacilityFinanceDashboard
  if (activeTab.startsWith('finance')) {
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
    const initialSub =
      activeTab === 'corporate:members'
        ? 'members'
        : activeTab === 'corporate:billing'
          ? 'billing'
          : activeTab === 'corporate:analytics'
            ? 'analytics'
            : 'clients';
    return (
      <CorporateManagementView
        facilityId={facility.id}
        facilityName={facility.name}
        facilityType="professional_centre"
        initialSubTab={initialSub}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Professional Healthcare Centre · {facility.practice_mode === 'individual' ? 'Individual Practice' : 'Multi-Professional Practice'} · {facility.county}
          </p>
          <h1 className="text-xl font-bold text-slate-900 mt-0.5">{facility.name}</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Signed in as <strong className="text-slate-800">{currentUser.name}</strong> · Physical &amp; Virtual Consultation Operations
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
          <button
            type="button"
            onClick={() => setShowProfModal(true)}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Professional</span>
          </button>
        </div>
      </div>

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
              { label: 'Upcoming Consultations', value: String(stats.upcoming_appointments || 0), sub: `${stats.completed_consultations || 0} completed sessions` },
              { label: 'Active Clinical Services', value: String(stats.active_services || 0), sub: 'Physical & Virtual modes enabled' },
              { label: 'Consultation Revenue', value: `KES ${(stats.consultation_revenue_kes || 0).toLocaleString()}`, sub: `${stats.active_corporate_clients || 0} active corporate accounts` },
            ].map((card) => (
              <div key={card.label} className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{card.label}</p>
                <p className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-1">{card.value}</p>
                <p className="text-[11px] text-slate-500 mt-1">{card.sub}</p>
              </div>
            ))}
          </div>

          {professionals.some((p) => p.verification_status !== 'verified') && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <strong>Credential Verification Gate Active:</strong>{' '}
                  {professionals.filter((p) => p.verification_status !== 'verified').length} practitioner(s) at your centre are awaiting SuperAdmin verification and are hidden from public bookings until approved.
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
                No consultations booked yet. Once practitioners are verified by SuperAdmin, customers can discover and book slots.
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
                      <button
                        type="button"
                        onClick={() => openEncounter(a)}
                        className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Open Encounter
                      </button>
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
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Healthcare Professionals ({professionals.length})</h3>
              <p className="text-xs text-slate-500">
                Every practitioner must have qualifications verified by SuperAdmin before appearing to patients.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowProfModal(true)}
              className="px-3.5 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Practitioner</span>
            </button>
          </div>

          {professionals.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
              No professionals added yet. Click "Add Practitioner" to onboard doctors, clinical officers, pharmacists, nutritionists, counsellors or psychologists.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {professionals.map((p) => {
                const profCreds = credentials.filter((c) => c.professional_id === p.id);
                return (
                  <div key={p.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          {p.category_name} · {p.licensing_body} {p.registration_number}
                        </p>
                        <h4 className="text-sm font-bold text-slate-900 mt-0.5">{p.full_name}</h4>
                        <p className="text-[11px] text-slate-500">
                          {p.years_experience} yrs exp · Fee KES {p.consultation_fee_kes.toLocaleString()}
                        </p>
                      </div>
                      <span
                        className={`text-[11px] font-bold uppercase ${
                          p.verification_status === 'verified'
                            ? 'text-emerald-700'
                            : p.verification_status === 'rejected'
                              ? 'text-rose-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {p.verification_status.replace('_', ' ')}
                      </span>
                    </div>

                    <p className="text-slate-600 leading-relaxed">{p.bio || 'No bio entered.'}</p>

                    <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-slate-100">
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

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                      <span className="text-[11px] text-slate-500">
                        Credentials uploaded: <strong className="text-slate-800">{profCreds.length}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setCredModalProf(p);
                          setCredForm({
                            credential_type: 'practice_license',
                            document_name: 'Annual Practice License',
                            license_number: p.registration_number,
                            issuing_body: p.licensing_body,
                            expiry_date: '',
                            file_name: '',
                            data_url: '',
                          });
                        }}
                        className="px-3 py-1.5 border border-slate-300 rounded-lg text-[11px] font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                      >
                        Upload Qualification / License
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SERVICES CATALOG */}
      {activeTab === 'centre:services' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Clinical Services &amp; Consultation Packages</h3>
              <p className="text-xs text-slate-500">Define specific billable services, session durations, fees and modes.</p>
            </div>
            <button
              type="button"
              onClick={() => setShowServiceModal(true)}
              className="px-3.5 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Service</span>
            </button>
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
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {services.map((s) => (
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
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* AVAILABILITY, ROOMS & VIRTUAL CHANNELS */}
      {activeTab === 'centre:availability' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Facility Channels & Rooms */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
            <h3 className="text-sm font-bold text-slate-900">Facility Consultation Modes, Rooms &amp; Policies</h3>
            <div className="grid grid-cols-2 gap-2">
              {([
                ['physical_enabled', 'Physical In-Clinic Visits'],
                ['phone_enabled', 'Virtual Phone Consultations'],
                ['video_enabled', 'Virtual Video Consultations'],
                ['chat_enabled', 'Virtual Chat Consultations'],
              ] as const).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 p-2.5 border border-slate-200 rounded-lg cursor-pointer">
                  <input
                    type="checkbox"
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
                  value={consultationConfig.start_time}
                  onChange={(e) => setConsultationConfig({ ...consultationConfig, start_time: e.target.value })}
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Closing Time</label>
                <input
                  type="time"
                  value={consultationConfig.end_time}
                  onChange={(e) => setConsultationConfig({ ...consultationConfig, end_time: e.target.value })}
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Slot Minutes</label>
                <input
                  type="number"
                  min="10"
                  value={consultationConfig.default_slot_duration_minutes}
                  onChange={(e) =>
                    setConsultationConfig({
                      ...consultationConfig,
                      default_slot_duration_minutes: Number(e.target.value) || 30,
                    })
                  }
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-800">Physical Consultation Rooms</label>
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
              </div>
              <div className="space-y-1.5">
                {rooms.map((r, i) => (
                  <input
                    key={r.id}
                    value={r.name}
                    onChange={(e) => {
                      const copy = [...rooms];
                      copy[i] = { ...copy[i], name: e.target.value };
                      setRooms(copy);
                    }}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                  />
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleSaveFacilityConfig}
              className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer"
            >
              Save Consultation Settings
            </button>
          </div>

          {/* Per-Practitioner Weekly Availability */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
            <h3 className="text-sm font-bold text-slate-900">Practitioner Slot Schedule Rules</h3>
            <select
              value={availProfId}
              onChange={(e) => setAvailProfId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
            >
              <option value="">-- Select Practitioner --</option>
              {professionals.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name} ({p.category_name})
                </option>
              ))}
            </select>

            <div className="space-y-2 max-h-64 overflow-y-auto">
              {availDraft.map((rule, idx) => (
                <div key={idx} className="p-3 border border-slate-200 rounded-lg grid grid-cols-4 gap-2">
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
                      start_time: '08:00',
                      end_time: '17:00',
                      slot_duration_minutes: 30,
                      allowed_modes: ['physical', 'phone', 'video', 'chat'],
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
      )}

      {/* APPOINTMENTS & CLINICAL CONSULTATION WORKSPACE */}
      {activeTab === 'centre:appointments' && (
        <div className="space-y-4">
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
                  {appointments.map((a) => (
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
                        <div className="inline-flex items-center gap-1.5">
                          {a.consultation_mode === 'phone' && a.status !== 'completed' && (
                            <button
                              type="button"
                              onClick={() => handleTriggerPhone(a)}
                              className="px-2.5 py-1 border border-slate-300 rounded text-[11px] font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Call Patient
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEncounter(a)}
                            className="px-2.5 py-1 bg-slate-900 text-white rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                          >
                            {a.status === 'completed' ? 'View Summary' : 'Conduct & Complete'}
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

      {/* CUSTOMERS */}
      {activeTab === 'centre:customers' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Centre Patient &amp; Client Directory ({customers.length})
            </h3>
          </div>
          {customers.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">No patient encounters recorded yet.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {customers.map((c) => (
                <div key={c.customer_id} className="p-4 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold text-slate-900">{c.customer_name}</p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      {c.customer_phone} · {c.customer_email || 'No email'}
                    </p>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <p className="font-bold text-slate-900">{c.appointments_count} Visits</p>
                    <p className="text-[11px] text-slate-500">Last visit: {c.last_visit}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* REPORTS */}
      {activeTab === 'reports' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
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
      )}

      {/* SETTINGS */}
      {activeTab === 'settings' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 text-xs">
          <h3 className="text-sm font-bold text-slate-900">Facility Profile &amp; Governance</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <p className="text-slate-500">Facility Code</p>
              <p className="font-mono font-bold text-slate-900">{facility.pharmacy_code}</p>
            </div>
            <div>
              <p className="text-slate-500">Practice Mode</p>
              <p className="font-semibold text-slate-900">
                {facility.practice_mode === 'individual' ? 'Individual Practitioner Practice' : 'Corporate /Multi-Professional Centre'}
              </p>
            </div>
            <div>
              <p className="text-slate-500">County &amp; Address</p>
              <p className="font-semibold text-slate-900">
                {facility.county} · {facility.address}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Approval Status</p>
              <p className="font-semibold text-emerald-700 uppercase">{facility.status}</p>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD PRACTITIONER */}
      {showProfModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Add Healthcare Professional to Centre</h3>
              <button type="button" onClick={() => setShowProfModal(false)} className="text-slate-500 cursor-pointer">
                Close
              </button>
            </div>
            <form onSubmit={handleAddProfessional} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Full Name *</label>
                  <input
                    required
                    value={profForm.full_name}
                    onChange={(e) => setProfForm({ ...profForm, full_name: e.target.value })}
                    placeholder="e.g. Dr. Jane Njeri"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Professional Category *</label>
                  <select
                    required
                    value={profForm.category_id}
                    onChange={(e) => {
                      const cat = categories.find((c) => c.id === e.target.value);
                      setProfForm({
                        ...profForm,
                        category_id: e.target.value,
                        licensing_body: cat?.licensing_body || profForm.licensing_body,
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.licensing_body})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Registration / License Number *</label>
                  <input
                    required
                    value={profForm.registration_number}
                    onChange={(e) => setProfForm({ ...profForm, registration_number: e.target.value })}
                    placeholder="e.g. KMPDC/A/9021"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Licensing Body *</label>
                  <input
                    required
                    value={profForm.licensing_body}
                    onChange={(e) => setProfForm({ ...profForm, licensing_body: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Consultation Fee (KES) *</label>
                  <input
                    required
                    type="number"
                    min="0"
                    value={profForm.consultation_fee_kes}
                    onChange={(e) => setProfForm({ ...profForm, consultation_fee_kes: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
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
                    type="email"
                    value={profForm.email}
                    onChange={(e) => setProfForm({ ...profForm, email: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Phone Number</label>
                  <input
                    value={profForm.phone}
                    onChange={(e) => setProfForm({ ...profForm, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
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
              <div className="grid grid-cols-4 gap-2">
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
                <button type="submit" className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer">
                  Save Practitioner
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: UPLOAD CREDENTIAL */}
      {credModalProf && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Upload Credential · {credModalProf.full_name}</h3>
              <button type="button" onClick={() => setCredModalProf(null)} className="text-slate-500 cursor-pointer">
                Close
              </button>
            </div>
            <form onSubmit={handleUploadCredential} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">Credential Type</label>
                <select
                  value={credForm.credential_type}
                  onChange={(e) => setCredForm({ ...credForm, credential_type: e.target.value as any })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="practice_license">Annual Practice License</option>
                  <option value="degree_certificate">Degree / Qualification Certificate</option>
                  <option value="specialist_certificate">Specialist Recognition</option>
                  <option value="indemnity_cover">Professional Indemnity Cover</option>
                  <option value="national_id">National ID / Passport</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Document Title *</label>
                <input
                  required
                  value={credForm.document_name}
                  onChange={(e) => setCredForm({ ...credForm, document_name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Upload File (PDF / Image) *</label>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () =>
                      setCredForm({ ...credForm, file_name: file.name, data_url: String(reader.result || '') });
                    reader.readAsDataURL(file);
                  }}
                  className="w-full text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setCredModalProf(null)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer">
                  Submit for Verification
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD SERVICE */}
      {showServiceModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Add Clinical Service</h3>
              <button type="button" onClick={() => setShowServiceModal(false)} className="text-slate-500 cursor-pointer">
                Close
              </button>
            </div>
            <form onSubmit={handleCreateService} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">Service Name *</label>
                <input
                  required
                  value={serviceForm.name}
                  onChange={(e) => setServiceForm({ ...serviceForm, name: e.target.value })}
                  placeholder="e.g. Comprehensive Diabetes Review"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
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
                    type="number"
                    min="5"
                    value={serviceForm.duration_minutes}
                    onChange={(e) => setServiceForm({ ...serviceForm, duration_minutes: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Fee (KES)</label>
                  <input
                    type="number"
                    min="0"
                    value={serviceForm.fee_kes}
                    onChange={(e) => setServiceForm({ ...serviceForm, fee_kes: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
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
                <button type="submit" className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer">
                  Save Service
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CONSULTATION ENCOUNTER WORKSPACE */}
      {activeEncounterAppt && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full p-6 space-y-4 max-h-[92vh] overflow-y-auto text-xs">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {activeEncounterAppt.appointment_number} · {activeEncounterAppt.consultation_mode.toUpperCase()} CONSULTATION
                </p>
                <h3 className="text-base font-bold text-slate-900">
                  {activeEncounterAppt.customer_name} with {activeEncounterAppt.professional_name}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {activeEncounterAppt.scheduled_date} at {activeEncounterAppt.scheduled_time}
                  {activeEncounterAppt.consultation_room ? ` · ${activeEncounterAppt.consultation_room}` : ''}
                </p>
              </div>
              <button type="button" onClick={() => setActiveEncounterAppt(null)} className="text-slate-500 cursor-pointer">
                Close
              </button>
            </div>

            {activeEncounterAppt.video_room_url && (
              <div className="p-3 bg-cyan-50 border border-cyan-200 rounded-lg flex items-center justify-between">
                <div>
                  <p className="font-bold text-slate-900">Authorized Video Consultation Room</p>
                  <p className="font-mono text-[11px] text-slate-600">{activeEncounterAppt.video_room_url}</p>
                </div>
                <span className="text-[11px] font-semibold text-cyan-800">Encrypted Session Ready</span>
              </div>
            )}

            {/* Messages */}
            <div className="border border-slate-200 rounded-lg p-3 space-y-2 max-h-48 overflow-y-auto bg-slate-50">
              {encounterMessages.map((m) => (
                <div key={m.id} className="p-2 bg-white border border-slate-200 rounded">
                  <p className="text-[10px] font-bold text-slate-500 uppercase">
                    {m.sender_name} · {m.sent_at.slice(11, 16)}
                  </p>
                  <p className="text-slate-800 mt-0.5">{m.message_text}</p>
                </div>
              ))}
            </div>

            {activeEncounterAppt.status !== 'completed' && (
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

            {/* Clinical Documentation & Completion */}
            <div className="space-y-2.5 pt-2 border-t border-slate-200">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Confidential Practitioner Clinical Notes (Strictly Private — Hidden from SuperAdmin)
                </label>
                <textarea
                  rows={2}
                  value={completionNotes.confidential_clinical_notes}
                  onChange={(e) =>
                    setCompletionNotes({ ...completionNotes, confidential_clinical_notes: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Patient-Facing Consultation Summary &amp; Guidance *
                </label>
                <textarea
                  rows={2}
                  value={completionNotes.customer_summary}
                  onChange={(e) => setCompletionNotes({ ...completionNotes, customer_summary: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Recommendations (comma-separated)
                  </label>
                  <input
                    value={completionNotes.recommendations}
                    onChange={(e) => setCompletionNotes({ ...completionNotes, recommendations: e.target.value })}
                    placeholder="e.g. Daily BP log, Low-sodium diet"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Follow-Up Date</label>
                  <input
                    type="date"
                    value={completionNotes.follow_up_date}
                    onChange={(e) => setCompletionNotes({ ...completionNotes, follow_up_date: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              {activeEncounterAppt.status !== 'completed' && (
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={handleCompleteConsultation}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold cursor-pointer"
                  >
                    Mark Consultation Completed &amp; Publish Summary
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
