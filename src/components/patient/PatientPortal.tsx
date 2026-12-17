import React, { useState, useEffect } from 'react';
import {
  HeartPulse,
  Activity,
  Calendar,
  Pill,
  Send,
  ShieldCheck,
  Plus,
  RefreshCw,
  CheckCircle2,
  Clock,
  FileText,
  UserCheck,
  Sparkles,
  MessageSquare,
  AlertCircle,
  ExternalLink,
  BarChart3,
} from 'lucide-react';
import { PatientRecord, VitalSign, Prescription, RenewalAlert, CommunicationEvent } from '../../types';
import { api } from '../../services/api';
import { VitalsTracking } from './VitalsTracking';
import { RoleReportsView } from '../reports/RoleReportsView';
import { useCreateForm, emitAppToast, sanitizeFriendlyErrorMessage } from '../../hooks/useCreateForm';
import {
  FormFieldError,
  FormBannerError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface PatientPortalProps {
  patientId: string;
  activeSection: string;
  onSectionChange?: (section: string) => void;
}

export const PatientPortal: React.FC<PatientPortalProps> = ({ patientId, activeSection, onSectionChange }) => {
  const [patient, setPatient] = useState<PatientRecord | null>(null);
  const [vitals, setVitals] = useState<VitalSign[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [renewalAlerts, setRenewalAlerts] = useState<RenewalAlert[]>([]);
  const [communications, setCommunications] = useState<CommunicationEvent[]>([]);
  const [showLogVitalModal, setShowLogVitalModal] = useState(false);
  const [refillRequested, setRefillRequested] = useState(false);
  const [currentSection, setCurrentSection] = useState<string>(activeSection || 'my-health');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const handleSectionClick = (sectionId: string) => {
    setCurrentSection(sectionId);
    onSectionChange?.(sectionId);
  };

  // Demographics Self-Service Form
  const demoForm = useCreateForm<
    'phone' | 'email' | 'address' | 'emergency_contact_name' | 'emergency_contact_phone' | 'emergency_contact_relationship'
  >();
  const [demographicsForm, setDemographicsForm] = useState({
    phone: '',
    email: '',
    address: '',
    emergency_contact_name: '',
    emergency_contact_phone: '',
    emergency_contact_relationship: '',
  });

  // Keep internal section synced if parent activeSection changes
  useEffect(() => {
    if (activeSection) {
      setCurrentSection(activeSection);
    }
  }, [activeSection]);

  // Self-Log Vitals Form
  const [vitalForm, setVitalForm] = useState({
    systolic_bp: 130,
    diastolic_bp: 84,
    pulse_bpm: 72,
    blood_glucose_mg_dl: 115,
    glucose_type: 'fasting' as const,
    weight_kg: 81.5,
    notes: 'Home self-reading via digital cuff.',
  });

  // Consent toggles (Kenya ODPC Framework)
  const [smsConsent, setSmsConsent] = useState(true);
  const [waConsent, setWaConsent] = useState(true);
  const [sponsorConsent, setSponsorConsent] = useState(true);

  useEffect(() => {
    loadPatientPortalData();
  }, [patientId]);

  const loadPatientPortalData = async () => {
    setLoadError(null);
    try {
      const [pt, vList, rxList, alerts, comms] = await Promise.all([
        api.getPatient(patientId),
        api.getPatientVitals(patientId),
        api.getPrescriptions(),
        api.getRenewalAlerts(),
        api.getCommunications(patientId),
      ]);
      setPatient(pt);
      setVitals(vList);
      setPrescriptions(rxList.filter((r) => r.patient_id === patientId));
      setRenewalAlerts(alerts.filter((a) => a.patient_id === patientId));
      setCommunications(comms);
      setDemographicsForm({
        phone: pt.phone || '',
        email: pt.email || '',
        address: pt.address || '',
        emergency_contact_name: pt.emergency_contact?.name || '',
        emergency_contact_phone: pt.emergency_contact?.phone || '',
        emergency_contact_relationship: pt.emergency_contact?.relationship || '',
      });
      if (pt.consent) {
        setSmsConsent(pt.consent.sms_consent);
        setWaConsent(pt.consent.whatsapp_consent);
        setSponsorConsent(pt.consent.sponsor_consent);
      }
    } catch (e) {
      console.error(e);
      setLoadError('Unable to connect to AfyaConnect services. Please check your connection and try again.');
    }
  };

  const showNotification = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleSelfLogVital = async () => {
    try {
      await api.addVital(patientId, vitalForm);
      setShowLogVitalModal(false);
      loadPatientPortalData();
      const msg = 'Your vital signs reading has been logged and shared with your clinical care team.';
      showNotification('success', msg);
      emitAppToast(msg, 'success');
    } catch (e: any) {
      const friendly = sanitizeFriendlyErrorMessage(e?.message, e?.status);
      showNotification('error', friendly);
      emitAppToast(friendly, 'error');
    }
  };

  const handleRequestRefill = async () => {
    try {
      await api.requestRefill({
        prescription_id: prescriptions[0]?.id,
        medicine_name: prescriptions[0]?.items[0]?.medicine_name || 'Prescription Refill',
        delivery_needed: true,
        notes: 'Refill requested by patient via portal',
      });
      setRefillRequested(true);
      loadPatientPortalData();
      const msg = 'Refill request dispatched to pharmacy care team. You will receive an SMS/WhatsApp status alert.';
      showNotification('success', msg);
      emitAppToast(msg, 'success');
    } catch (e: any) {
      const friendly = sanitizeFriendlyErrorMessage(e?.message, e?.status);
      showNotification('error', friendly);
      emitAppToast(friendly, 'error');
    }
  };

  const handleSaveDemographics = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = demoForm.validateFields([
      { field: 'phone', value: demographicsForm.phone, required: true, type: 'phone' },
      { field: 'email', value: demographicsForm.email, type: 'email' },
      { field: 'address', value: demographicsForm.address, required: true },
      { field: 'emergency_contact_name', value: demographicsForm.emergency_contact_name, required: true },
      { field: 'emergency_contact_phone', value: demographicsForm.emergency_contact_phone, required: true, type: 'phone' },
      { field: 'emergency_contact_relationship', value: demographicsForm.emergency_contact_relationship, required: true },
    ]);
    if (!ok) return;

    await demoForm.runSubmit(async () => {
      const updated = await api.updatePatientDemographics(patientId, {
        phone: demographicsForm.phone,
        email: demographicsForm.email,
        address: demographicsForm.address,
        emergency_contact: {
          name: demographicsForm.emergency_contact_name,
          phone: demographicsForm.emergency_contact_phone,
          relationship: demographicsForm.emergency_contact_relationship,
        },
      });
      setPatient(updated);
      const msg = 'Your contact and delivery demographics were successfully updated.';
      showNotification('success', msg);
      emitAppToast(msg, 'success');
    });
  };

  if (!patient) {
    if (loadError) {
      return (
        <div className="p-8 bg-rose-50 border border-rose-200 rounded-xl text-center space-y-3 text-xs text-rose-800 max-w-lg mx-auto my-8">
          <AlertCircle className="w-6 h-6 text-rose-600 mx-auto" />
          <p className="font-semibold">{loadError}</p>
          <button
            type="button"
            onClick={loadPatientPortalData}
            className="px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      );
    }
    return (
      <div className="p-12 text-center text-slate-400 text-sm">
        Loading your health profile...
      </div>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6 max-w-5xl mx-auto">
      {/* Patient Welcome Banner */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 sm:gap-4">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-slate-800 text-white flex items-center justify-center font-bold text-base sm:text-lg overflow-hidden border-2 border-slate-100 shrink-0">
              {patient.name[0]}
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900">
                Welcome, {patient.name}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Chronic Care Patient · ID: <span className="font-mono text-slate-700">{patient.patient_number}</span>
              </p>
              <div className="text-[11px] text-emerald-700 font-medium mt-0.5">
                Clinical Pharmacist: {patient.assigned_pharmacist_name || 'Assigned Clinical Pharmacist'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-row items-center gap-2">
            <button
              onClick={() => handleSectionClick('my-vitals')}
              className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer min-h-[42px] text-center ${
                currentSection === 'my-vitals'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-800 bg-slate-100 hover:bg-slate-200'
              }`}
            >
              <Activity className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>Vitals Tracker</span>
            </button>
            <button
              onClick={handleRequestRefill}
              disabled={refillRequested}
              className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-50 cursor-pointer min-h-[42px] text-center"
            >
              <RefreshCw className="w-3.5 h-3.5 shrink-0" />
              <span>{refillRequested ? 'Refill Sent' : 'Request Refill'}</span>
            </button>
          </div>
        </div>

        {/* In-Portal Navigation Tabs */}
        <div className="flex items-center gap-1.5 border-t border-slate-100 mt-4 sm:mt-5 pt-3 overflow-x-auto no-scrollbar scroll-smooth text-xs touch-pan-x">
          {[
            { id: 'my-health', label: 'Overview' },
            { id: 'care-plan', label: 'My Care Plan & Vitals' },
            { id: 'prescriptions', label: 'My Medications' },
            { id: 'refills', label: 'Refills & Schedule' },
            { id: 'messages', label: 'Care Team Messages' },
            { id: 'reports', label: 'Health Reports & Passport' },
            { id: 'demographics', label: 'My Profile & Address' },
            { id: 'consent', label: 'Privacy & ODPC Rights' },
          ].map((tab) => {
            const isTabActive =
              currentSection === tab.id ||
              (tab.id === 'care-plan' && (currentSection === 'care-plan' || currentSection === 'my-vitals')) ||
              (tab.id === 'prescriptions' && (currentSection === 'prescriptions' || currentSection === 'my-medications')) ||
              (tab.id === 'refills' && (currentSection === 'refills' || currentSection === 'my-refills'));

            return (
              <button
                key={tab.id}
                onClick={() => handleSectionClick(tab.id)}
                className={`px-3.5 py-2 rounded-lg font-medium whitespace-nowrap transition-colors shrink-0 cursor-pointer min-h-[40px] flex items-center ${
                  isTabActive
                    ? 'bg-slate-900 text-white shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* DEDICATED VITALS TRACKING & CARE PLAN SECTION */}
      {(currentSection === 'my-vitals' || currentSection === 'care-plan') && (
        <div className="space-y-6">
          {/* Chronic Care Plan Cards */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <HeartPulse className="w-4 h-4 text-emerald-600" />
                <h2 className="text-sm font-semibold text-slate-900">My Chronic Health Conditions &amp; Goals</h2>
              </div>
              <span className="text-xs text-emerald-700 font-mono font-medium">
                {patient.adherence_rate}% Treatment Adherence Score
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {patient.chronic_conditions.map((cond) => (
                <div
                  key={cond.id}
                  className="p-4 border border-slate-200 rounded-lg space-y-2 bg-slate-50/50"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{cond.condition_name}</h3>
                      <div className="text-[11px] text-slate-500 font-mono">
                        ICD-10: {cond.icd_code} · Diagnosed: {cond.diagnosed_date}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase bg-emerald-100 text-emerald-800">
                      {cond.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 italic">{cond.notes}</p>
                </div>
              ))}
            </div>
          </div>

          <VitalsTracking
            patient={patient}
            vitals={vitals}
            onRefresh={loadPatientPortalData}
          />
        </div>
      )}

      {/* OVERVIEW SECTION */}
      {currentSection === 'my-health' && (
        <>
          {/* Quick Vitals Summary Card embedding VitalsTracking Highlights */}
          <div className="bg-emerald-950 text-white rounded-xl shadow-xs p-6 relative overflow-hidden">
            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold uppercase tracking-wider">
                  <Activity className="w-4 h-4" />
                  <span>Home Chronic Monitoring Active</span>
                </div>
                <h2 className="text-lg font-bold text-white">
                  Keep your blood pressure & blood sugar in check
                </h2>
                <p className="text-xs text-emerald-200/80 max-w-xl">
                  Log your daily home readings to give your pharmacist complete visibility before each refill review. Latest BP:{' '}
                  <strong className="text-white">
                    {vitals[0]?.systolic_bp && vitals[0]?.diastolic_bp ? `${vitals[0].systolic_bp}/${vitals[0].diastolic_bp} mmHg` : 'Not recorded'}
                  </strong>{' '}
                  · Glucose:{' '}
                  <strong className="text-white">
                    {vitals[0]?.blood_glucose_mg_dl ? `${vitals[0].blood_glucose_mg_dl} mg/dL` : 'Not recorded'}
                  </strong>
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCurrentSection('my-vitals')}
                  className="px-4 py-2 text-xs font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Open Vitals Tracker & Log
                </button>
              </div>
            </div>
          </div>

          {/* Conditions & Active Care Plans */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <HeartPulse className="w-4 h-4 text-emerald-600" />
                <h2 className="text-sm font-semibold text-slate-900">My Chronic Health Conditions</h2>
              </div>
              <span className="text-xs text-emerald-700 font-mono font-medium">
                {patient.adherence_rate}% Treatment Adherence Score
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {patient.chronic_conditions.map((cond) => (
                <div
                  key={cond.id}
                  className="p-4 border border-slate-200 rounded-lg space-y-2 bg-slate-50/50"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{cond.condition_name}</h3>
                      <div className="text-[11px] text-slate-500 font-mono">
                        ICD-10: {cond.icd_code} · Diagnosed: {cond.diagnosed_date}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase bg-emerald-100 text-emerald-800">
                      {cond.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 italic">{cond.notes}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Vitals Tracking View inside Overview */}
          <VitalsTracking
            patient={patient}
            vitals={vitals}
            onRefresh={loadPatientPortalData}
          />
        </>
      )}

      {/* MEDICATIONS SECTION */}
      {(currentSection === 'my-medications' || currentSection === 'prescriptions') && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Pill className="w-4 h-4 text-slate-700" />
              <h2 className="text-sm font-semibold text-slate-900">My Current Medications</h2>
            </div>
            <button
              onClick={handleRequestRefill}
              disabled={refillRequested}
              className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
            >
              {refillRequested ? 'Refill Pending' : 'Request Refill'}
            </button>
          </div>

          <div className="space-y-3">
            {prescriptions.map((rx) => (
              <div key={rx.id} className="p-4 border border-slate-200 rounded-lg space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-slate-900">
                    {rx.prescription_code}
                  </span>
                  <span className="text-xs text-slate-500">Prescribed by {rx.prescriber_name}</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {rx.items.map((item, idx) => (
                    <div key={idx} className="py-2 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-semibold text-slate-900">{item.medicine_name}</div>
                        <div className="text-slate-500 text-[11px]">
                          Dosage: {item.dosage} · Frequency: {item.frequency}
                        </div>
                        <div className="text-slate-600 text-[11px] mt-0.5">{item.instructions}</div>
                      </div>
                      <div className="font-mono font-medium text-slate-700">
                        {item.quantity_prescribed} units
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* REFILLS SECTION */}
      {(currentSection === 'my-refills' || currentSection === 'refills') && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-emerald-600" />
              <h2 className="text-sm font-semibold text-slate-900">Refill Schedule & Automation</h2>
            </div>
            <button
              onClick={handleRequestRefill}
              disabled={refillRequested}
              className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
            >
              {refillRequested ? 'Refill Pending' : 'Request Refill Now'}
            </button>
          </div>

          <div className="space-y-3">
            {renewalAlerts.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-xs">
                No active refill alerts. Your prescription is up to date.
              </div>
            ) : (
              renewalAlerts.map((alert) => (
                <div key={alert.id} className="p-4 border border-slate-200 rounded-lg flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-slate-900">{alert.medicine_name}</div>
                    <div className="text-slate-500 text-[11px] mt-0.5">
                      Days Remaining: {alert.days_remaining}d · Next Refill Due: {alert.next_refill_date}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase bg-amber-100 text-amber-800">
                    {alert.status.replace(/_/g, ' ')}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* HEALTH REPORTS & PASSPORT SECTION */}
      {currentSection === 'reports' && (
        <RoleReportsView
          role="patient"
          patientId={patientId}
          onRefresh={loadPatientPortalData}
        />
      )}

      {/* MESSAGES SECTION */}
      {currentSection === 'messages' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-slate-600" />
              Messages & Refill Alerts from Pharmacy Care Team
            </h2>
            <span className="text-xs text-slate-400 font-mono">
              Provider: RP Digital Phone
            </span>
          </div>

          <div className="space-y-3">
            {communications.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-xs">
                No message history found.
              </div>
            ) : (
              communications.map((c) => (
                <div
                  key={c.id}
                  className={`p-3 rounded-lg border text-xs space-y-1 ${
                    c.direction === 'inbound'
                      ? 'bg-slate-50 border-slate-200 ml-4'
                      : 'bg-emerald-50/50 border-emerald-200 mr-4'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">
                      {c.direction === 'inbound' ? 'You' : c.staff_name} ({c.channel.toUpperCase()})
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {new Date(c.timestamp).toLocaleDateString()} {new Date(c.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p className="text-slate-700">{c.message_content}</p>
                  {c.call_duration_seconds && (
                    <div className="text-[10px] text-slate-500 font-mono">
                      Call Duration: {c.call_duration_seconds}s · Ref: {c.recording_ref}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* DEMOGRAPHICS & PROFILE SECTION */}
      {currentSection === 'demographics' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-emerald-600" />
                My Patient Profile & Delivery Demographics
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Keep your residential delivery address and emergency contact synchronized with your pharmacy care team.
              </p>
            </div>
            <span className="font-mono text-xs px-2.5 py-1 rounded bg-slate-100 text-slate-700 self-start sm:self-auto font-medium">
              ID: {patient.patient_number}
            </span>
          </div>

          <form ref={demoForm.formRef} noValidate onSubmit={handleSaveDemographics} className="space-y-4 text-xs">
            <FormBannerError message={demoForm.fieldErrors.form} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-slate-600 font-medium mb-1">Primary Phone Number *</label>
                <input
                  name="phone"
                  type="text"
                  value={demographicsForm.phone}
                  onChange={(e) => {
                    setDemographicsForm({ ...demographicsForm, phone: e.target.value });
                    demoForm.clearFieldError('phone');
                  }}
                  placeholder="+254 712 345 678"
                  className={getInputErrorClass(demoForm.fieldErrors.phone, 'w-full px-3 py-2 border rounded-lg font-mono focus:ring-1 focus:ring-slate-900 focus:outline-none min-h-[42px]')}
                />
                <FormFieldError message={demoForm.fieldErrors.phone} />
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Email Address</label>
                <input
                  name="email"
                  type="email"
                  value={demographicsForm.email}
                  onChange={(e) => {
                    setDemographicsForm({ ...demographicsForm, email: e.target.value });
                    demoForm.clearFieldError('email');
                  }}
                  placeholder="patient@example.com"
                  className={getInputErrorClass(demoForm.fieldErrors.email, 'w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-slate-900 focus:outline-none min-h-[42px]')}
                />
                <FormFieldError message={demoForm.fieldErrors.email} />
              </div>
            </div>

            <div>
              <label className="block text-slate-600 font-medium mb-1">
                Residential & Medication Delivery Address *
              </label>
              <textarea
                name="address"
                rows={2}
                value={demographicsForm.address}
                onChange={(e) => {
                  setDemographicsForm({ ...demographicsForm, address: e.target.value });
                  demoForm.clearFieldError('address');
                }}
                placeholder="Estate / Street name, House or Apartment number, Nairobi"
                className={getInputErrorClass(demoForm.fieldErrors.address, 'w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-slate-900 focus:outline-none min-h-[60px]')}
              />
              <FormFieldError message={demoForm.fieldErrors.address} />
            </div>

            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
              <div className="font-semibold text-slate-900 text-xs flex items-center gap-1.5">
                <HeartPulse className="w-3.5 h-3.5 text-rose-500" />
                <span>Designated Emergency Contact & Care Circle Proxy</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-500 mb-1 text-[11px]">Contact Full Name *</label>
                  <input
                    name="emergency_contact_name"
                    type="text"
                    value={demographicsForm.emergency_contact_name}
                    onChange={(e) => {
                      setDemographicsForm({ ...demographicsForm, emergency_contact_name: e.target.value });
                      demoForm.clearFieldError('emergency_contact_name');
                    }}
                    placeholder="Mary Wambui Kimani"
                    className={getInputErrorClass(demoForm.fieldErrors.emergency_contact_name, 'w-full px-2.5 py-2 border rounded-lg focus:ring-1 focus:ring-slate-900 focus:outline-none min-h-[42px]')}
                  />
                  <FormFieldError message={demoForm.fieldErrors.emergency_contact_name} />
                </div>

                <div>
                  <label className="block text-slate-500 mb-1 text-[11px]">Contact Phone *</label>
                  <input
                    name="emergency_contact_phone"
                    type="text"
                    value={demographicsForm.emergency_contact_phone}
                    onChange={(e) => {
                      setDemographicsForm({ ...demographicsForm, emergency_contact_phone: e.target.value });
                      demoForm.clearFieldError('emergency_contact_phone');
                    }}
                    placeholder="+254 712 999 888"
                    className={getInputErrorClass(demoForm.fieldErrors.emergency_contact_phone, 'w-full px-2.5 py-2 border rounded-lg font-mono focus:ring-1 focus:ring-slate-900 focus:outline-none min-h-[42px]')}
                  />
                  <FormFieldError message={demoForm.fieldErrors.emergency_contact_phone} />
                </div>

                <div>
                  <label className="block text-slate-500 mb-1 text-[11px]">Relationship to Patient *</label>
                  <input
                    name="emergency_contact_relationship"
                    type="text"
                    value={demographicsForm.emergency_contact_relationship}
                    onChange={(e) => {
                      setDemographicsForm({ ...demographicsForm, emergency_contact_relationship: e.target.value });
                      demoForm.clearFieldError('emergency_contact_relationship');
                    }}
                    placeholder="Spouse / Caregiver"
                    className={getInputErrorClass(demoForm.fieldErrors.emergency_contact_relationship, 'w-full px-2.5 py-2 border rounded-lg focus:ring-1 focus:ring-slate-900 focus:outline-none min-h-[42px]')}
                  />
                  <FormFieldError message={demoForm.fieldErrors.emergency_contact_relationship} />
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
              <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Protected under Kenya Data Protection Act 2019 statutory safeguards</span>
              </div>
              <div className="w-full sm:w-auto [&>div]:items-stretch">
                <FormSubmitButton
                  isSubmitting={demoForm.isSubmitting}
                  isSlow={demoForm.isSlow}
                  label="Save Contact & Delivery Profile"
                  loadingLabel="Saving Changes..."
                  icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                  className="w-full sm:w-auto px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg min-h-[44px] text-xs"
                />
              </div>
            </div>
          </form>
        </div>
      )}

      {/* PRIVACY & CONSENT SECTION */}
      {currentSection === 'consent' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                Privacy, Consent & Data Rights (Kenya Data Protection Act)
              </h2>
            </div>
          </div>

          <div className="p-3 bg-slate-50 rounded-lg text-xs text-slate-600 space-y-1">
            <p className="font-medium text-slate-900">Your health information is confidential & private.</p>
            <p>
              Your records are only accessible to authorized members of your assigned clinical care team at your pharmacy.
              Sponsors and insurance providers only receive billing status and payment verification—never your clinical consultation notes.
            </p>
          </div>

          <div className="space-y-3 text-xs">
            <label className="flex items-center justify-between p-3 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50">
              <div>
                <div className="font-semibold text-slate-900">SMS Renewal & Medication Alerts</div>
                <div className="text-[11px] text-slate-500">
                  Receive refill alerts and delivery status via SMS (Generic terms used to protect diagnosis privacy)
                </div>
              </div>
              <input
                type="checkbox"
                checked={smsConsent}
                onChange={(e) => setSmsConsent(e.target.checked)}
                className="w-4 h-4"
              />
            </label>

            <label className="flex items-center justify-between p-3 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50">
              <div>
                <div className="font-semibold text-slate-900">WhatsApp Care Team Communication</div>
                <div className="text-[11px] text-slate-500">
                  Receive refill confirmations and pharmacist messages via WhatsApp Business
                </div>
              </div>
              <input
                type="checkbox"
                checked={waConsent}
                onChange={(e) => setWaConsent(e.target.checked)}
                className="w-4 h-4"
              />
            </label>

            <label className="flex items-center justify-between p-3 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50">
              <div>
                <div className="font-semibold text-slate-900">Sponsor / Insurance Claim Data Sharing</div>
                <div className="text-[11px] text-slate-500">
                  Share payment authorization and pharmacy claims with your documented sponsor
                </div>
              </div>
              <input
                type="checkbox"
                checked={sponsorConsent}
                onChange={(e) => setSponsorConsent(e.target.checked)}
                className="w-4 h-4"
              />
            </label>
          </div>
        </div>
      )}

      {/* Self-Log Modal if opened from top button */}
      {showLogVitalModal && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full p-6 space-y-4 border border-slate-200 max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-semibold text-slate-900">Log Home Health Readings</h3>
              <button onClick={() => setShowLogVitalModal(false)}>✕</button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-600 mb-1">Systolic BP (Top number)</label>
                <input
                  type="number"
                  value={vitalForm.systolic_bp}
                  onChange={(e) => setVitalForm({ ...vitalForm, systolic_bp: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Diastolic BP (Bottom number)</label>
                <input
                  type="number"
                  value={vitalForm.diastolic_bp}
                  onChange={(e) => setVitalForm({ ...vitalForm, diastolic_bp: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Blood Sugar (mg/dL)</label>
                <input
                  type="number"
                  value={vitalForm.blood_glucose_mg_dl}
                  onChange={(e) => setVitalForm({ ...vitalForm, blood_glucose_mg_dl: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Pulse Rate (bpm)</label>
                <input
                  type="number"
                  value={vitalForm.pulse_bpm}
                  onChange={(e) => setVitalForm({ ...vitalForm, pulse_bpm: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                />
              </div>
            </div>

            <div className="p-2.5 bg-slate-50 rounded text-[11px] text-slate-600">
              This reading is saved with <code>entered_by: patient</code> so your doctor and pharmacist know you took this reading at home.
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <button onClick={() => setShowLogVitalModal(false)} className="px-3 py-1.5 text-xs text-slate-600">
                Cancel
              </button>
              <button
                onClick={handleSelfLogVital}
                className="px-4 py-1.5 text-xs font-medium text-white bg-slate-900 rounded hover:bg-slate-800"
              >
                Submit Reading
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

