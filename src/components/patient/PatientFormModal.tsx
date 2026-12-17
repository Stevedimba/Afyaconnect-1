import React, { useState, useEffect } from 'react';
import {
  X,
  User,
  HeartPulse,
  Phone,
  Mail,
  MapPin,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Lock,
  Building2,
  Calendar,
  Users,
  Save,
  UserPlus,
  Edit3,
  Check,
  Plus,
  Stethoscope,
} from 'lucide-react';
import { PatientRecord, ChronicCondition, UserSession } from '../../types';
import { api } from '../../services/api';
import {
  useCreateForm,
  checkProfileDuplicatesInSupabase,
  emitAppToast,
  FRIENDLY_FORM_ERRORS,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface PatientFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (patient: PatientRecord) => void;
  mode: 'add' | 'edit';
  patient?: PatientRecord | null;
  pharmacyId: string;
  pharmacyName?: string;
  currentUserRole?: string;
  currentUserName?: string;
  currentUserId?: string;
}

const COMMON_CHRONIC_CONDITIONS = [
  'Essential Hypertension',
  'Type 2 Diabetes Mellitus',
  'Bronchial Asthma',
  'Dyslipidemia / Hypercholesterolemia',
  'Cardiovascular Disease',
  'Chronic Kidney Disease (CKD)',
  'Recurrent Gout / Hyperuricemia',
  'Epilepsy / Seizure Disorder',
  'Rheumatoid Arthritis',
];

const COMMON_ALLERGIES = [
  'Penicillin & Beta-Lactams',
  'Sulphonamides / Bactrim',
  'NSAIDs (Aspirin / Ibuprofen)',
  'Cephalosporins',
  'Codeine / Morphine Derivatives',
  'Latex',
];

const SPONSORS_LIST = [
  'Self-Pay / Cash Out-of-Pocket',
  'SHA - Social Health Authority',
  'Jubilee Health Insurance',
  'AAR Insurance Kenya',
  'Britam Health Insurance',
  'CIC General Insurance',
  'UAP Old Mutual Health',
  'First Assurance',
];

export const PatientFormModal: React.FC<PatientFormModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  mode,
  patient,
  pharmacyId,
  pharmacyName = 'Authorized Pharmacy',
  currentUserRole = 'pharmacist',
  currentUserName = 'Staff Member',
  currentUserId,
}) => {
  const isAdmin = currentUserRole === 'admin' || currentUserRole === 'superadmin';
  const isClinicianRole = currentUserRole === 'pharmacist' || currentUserRole === 'pharmTech';

  // Staff members for assignment
  const [pharmacyStaff, setPharmacyStaff] = useState<UserSession[]>([]);

  // Form State
  const [name, setName] = useState('');
  const [dob, setDob] = useState('1980-01-01');
  const [gender, setGender] = useState<'Female' | 'Male' | 'Other'>('Female');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');

  // Emergency contact
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyRel, setEmergencyRel] = useState('Spouse');
  const [emergencyPhone, setEmergencyPhone] = useState('');

  // Clinical profile
  const [selectedConditions, setSelectedConditions] = useState<string[]>([]);
  const [customCondition, setCustomCondition] = useState('');
  const [selectedAllergies, setSelectedAllergies] = useState<string[]>([]);
  const [customAllergy, setCustomAllergy] = useState('');
  const [isNkda, setIsNkda] = useState(false);

  // Care Team Assignment
  const [assignedPharmacistId, setAssignedPharmacistId] = useState<string>('');
  const [assignedPharmacist, setAssignedPharmacist] = useState<string>(currentUserName);
  const [assignedAssistantId, setAssignedAssistantId] = useState<string>('');
  const [assignedAssistantName, setAssignedAssistantName] = useState<string>('');

  const [sponsor, setSponsor] = useState('Self-Pay / Cash Out-of-Pocket');
  const [status, setStatus] = useState<'active' | 'archived'>('active');

  // Consent checkboxes
  const [smsConsent, setSmsConsent] = useState(true);
  const [whatsappConsent, setWhatsappConsent] = useState(true);
  const [clinicalProcessingConsent, setClinicalProcessingConsent] = useState(true);

  const form = useCreateForm<'name' | 'phone' | 'email' | 'emergency_phone'>({
    identifierLabel: 'Patient Number',
  });
  const [activeSection, setActiveSection] = useState<'demographics' | 'clinical' | 'emergency' | 'consent'>('demographics');

  // Load pharmacy staff for assignment dropdowns
  useEffect(() => {
    if (isOpen) {
      api
        .getUsers()
        .then((users) => {
          const scoped = users.filter(
            (u) => currentUserRole === 'superadmin' || u.pharmacy_id === pharmacyId
          );
          setPharmacyStaff(scoped);
        })
        .catch(() => {});
    }
  }, [isOpen, pharmacyId, currentUserRole]);

  useEffect(() => {
    if (mode === 'edit' && patient) {
      setName(patient.name || '');
      setDob(patient.dob || '1980-01-01');
      setGender(patient.gender || 'Female');
      setPhone(patient.phone || '');
      setEmail(patient.email || '');
      setAddress(patient.address || '');

      setEmergencyName(patient.emergency_contact?.name || '');
      setEmergencyRel(patient.emergency_contact?.relationship || 'Spouse');
      setEmergencyPhone(patient.emergency_contact?.phone || '');

      const conditionNames = (patient.chronic_conditions || []).map((c) => c.condition_name);
      setSelectedConditions(conditionNames);

      const allergies = patient.allergies || [];
      if (allergies.length === 0 || (allergies.length === 1 && allergies[0].toLowerCase().includes('nkda'))) {
        setIsNkda(true);
        setSelectedAllergies([]);
      } else {
        setIsNkda(false);
        setSelectedAllergies(allergies);
      }

      setAssignedPharmacistId(patient.assigned_pharmacist_id || '');
      setAssignedPharmacist(patient.assigned_pharmacist_name || currentUserName);
      setAssignedAssistantId(patient.assigned_assistant_id || '');
      setAssignedAssistantName(patient.assigned_assistant_name || '');

      setSponsor(patient.sponsor_id || 'Self-Pay / Cash Out-of-Pocket');
      setStatus(patient.status || 'active');

      if (patient.consent) {
        setSmsConsent(patient.consent.sms_consent ?? true);
        setWhatsappConsent(patient.consent.whatsapp_consent ?? true);
        setClinicalProcessingConsent(patient.consent.healthcare_processing ?? true);
      }
    } else {
      // Default reset for Add mode
      setName('');
      setDob('1985-06-15');
      setGender('Female');
      setPhone('+254 7');
      setEmail('');
      setAddress('Nairobi, Kenya');
      setEmergencyName('');
      setEmergencyRel('Spouse');
      setEmergencyPhone('+254 7');
      setSelectedConditions(['Essential Hypertension']);
      setSelectedAllergies([]);
      setIsNkda(false);

      // Onboarding by pharmacist/pharmtech: automatically fall under their care!
      if (isClinicianRole) {
        setAssignedPharmacistId(currentUserId || '');
        setAssignedPharmacist(currentUserName);
      } else {
        setAssignedPharmacistId('');
        setAssignedPharmacist('');
      }

      setAssignedAssistantId('');
      setAssignedAssistantName('');

      setSponsor('Self-Pay / Cash Out-of-Pocket');
      setStatus('active');
      setSmsConsent(true);
      setWhatsappConsent(true);
      setClinicalProcessingConsent(true);
    }
    form.resetFormState();
    setActiveSection('demographics');
  }, [mode, patient, isOpen, currentUserName, currentUserId, isClinicianRole, form.resetFormState]);

  if (!isOpen) return null;

  const handleClose = () => {
    form.resetFormState();
    onClose();
  };

  const toggleCondition = (cond: string) => {
    setSelectedConditions((prev) =>
      prev.includes(cond) ? prev.filter((c) => c !== cond) : [...prev, cond]
    );
  };

  const handleAddCustomCondition = () => {
    if (customCondition.trim() && !selectedConditions.includes(customCondition.trim())) {
      setSelectedConditions([...selectedConditions, customCondition.trim()]);
      setCustomCondition('');
    }
  };

  const toggleAllergy = (allg: string) => {
    if (isNkda) setIsNkda(false);
    setSelectedAllergies((prev) =>
      prev.includes(allg) ? prev.filter((a) => a !== allg) : [...prev, allg]
    );
  };

  const handleAddCustomAllergy = () => {
    if (customAllergy.trim() && !selectedAllergies.includes(customAllergy.trim())) {
      if (isNkda) setIsNkda(false);
      setSelectedAllergies([...selectedAllergies, customAllergy.trim()]);
      setCustomAllergy('');
    }
  };

  const handleToggleNkda = () => {
    if (!isNkda) {
      setIsNkda(true);
      setSelectedAllergies([]);
    } else {
      setIsNkda(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.isSubmitting) return;

    const cleanName = name.trim();
    const cleanPhone = phone.trim() === '+254 7' ? '' : phone.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanEmergencyPhone =
      emergencyPhone.trim() === '+254 7' ? '' : emergencyPhone.trim();

    const demoValid = form.validateFields([
      { field: 'name', value: cleanName, required: true },
      { field: 'phone', value: cleanPhone, required: true, type: 'phone' },
      ...(cleanEmail ? [{ field: 'email' as const, value: cleanEmail, type: 'email' as const }] : []),
    ]);

    if (!demoValid) {
      setActiveSection('demographics');
      return;
    }

    if (cleanEmergencyPhone) {
      const emValid = form.validateFields([
        { field: 'emergency_phone', value: cleanEmergencyPhone, type: 'phone' },
      ]);
      if (!emValid) {
        setActiveSection('emergency');
        return;
      }
    }

    await form.runSubmit(
      async () => {
        if (mode === 'add') {
          const dup = await checkProfileDuplicatesInSupabase({
            phone: cleanPhone,
            email: cleanEmail || undefined,
            roleFilter: 'any',
          });
          if (dup.duplicateField) {
            const dupErr: any = new Error(dup.message || FRIENDLY_FORM_ERRORS.DUPLICATE_PHONE);
            dupErr.field = dup.duplicateField;
            dupErr.code = dup.duplicateField === 'phone' ? 'DUPLICATE_PHONE' : 'DUPLICATE_EMAIL';
            throw dupErr;
          }
        }

        const finalAllergies = isNkda
          ? ['NKDA (No known drug allergies)']
          : selectedAllergies;

        const conditionObjects: ChronicCondition[] = selectedConditions.map((cName, idx) => ({
          id: `cond-${Date.now()}-${idx}`,
          pharmacy_id: pharmacyId,
          patient_id: patient?.id || `pt-temp-${idx}`,
          condition_name: cName,
          icd_code: cName.includes('Hypertension') ? 'I10' : cName.includes('Diabetes') ? 'E11.9' : 'R69',
          severity: 'moderate' as const,
          diagnosed_date: '2024-01-10',
          status: 'Under active monitoring',
          notes: 'Targeting therapeutic adherence and blood pressure/glycemic control',
        }));

        let finalClinicianId = assignedPharmacistId;
        let finalClinicianName = assignedPharmacist;

        if (isClinicianRole && mode === 'add') {
          finalClinicianId = currentUserId || '';
          finalClinicianName = currentUserName;
        } else if (isAdmin && assignedPharmacistId) {
          const matchedClinician = pharmacyStaff.find((u) => u.id === assignedPharmacistId);
          if (matchedClinician) {
            finalClinicianName = matchedClinician.name;
          }
        }

        let finalAssistantName = assignedAssistantName;
        if (assignedAssistantId) {
          const matchedAssistant = pharmacyStaff.find((u) => u.id === assignedAssistantId);
          if (matchedAssistant) {
            finalAssistantName = matchedAssistant.name;
          }
        }

        const payload: Partial<PatientRecord> = {
          name: cleanName,
          dob,
          gender,
          phone: cleanPhone,
          email: cleanEmail,
          address: address.trim(),
          pharmacy_id: pharmacyId,
          emergency_contact: {
            name: emergencyName.trim(),
            relationship: emergencyRel,
            phone: cleanEmergencyPhone,
          },
          chronic_conditions: conditionObjects,
          allergies: finalAllergies,
          assigned_pharmacist_id: finalClinicianId || undefined,
          assigned_pharmacist_name: finalClinicianName || undefined,
          assigned_assistant_id: assignedAssistantId || undefined,
          assigned_assistant_name: finalAssistantName || undefined,
          sponsor_id: sponsor,
          status,
          consent: {
            privacy_notice_acknowledged: clinicalProcessingConsent,
            healthcare_processing: clinicalProcessingConsent,
            sms_consent: smsConsent,
            whatsapp_consent: whatsappConsent,
            sponsor_consent: sponsor !== 'Self-Pay / Cash Out-of-Pocket',
            consent_date: new Date().toISOString(),
            version: 'v2.1-KE-ODPC-COMPLIANT',
            captured_by: `${currentUserName} (${currentUserRole})`,
          },
        };

        let savedRecord: PatientRecord;
        if (mode === 'add') {
          savedRecord = await api.createPatient(payload);
        } else {
          if (!patient?.id) throw new Error(FRIENDLY_FORM_ERRORS.UNKNOWN);
          savedRecord = await api.updatePatient(patient.id, payload);
        }

        emitAppToast(
          mode === 'add'
            ? `Patient ${savedRecord.name || cleanName} created successfully`
            : `Patient ${savedRecord.name || cleanName} updated successfully`,
          'success'
        );
        onSaved(savedRecord);
        form.resetFormState();
        onClose();
      },
      {
        onError: (mapped) => {
          if (mapped.field === 'name' || mapped.field === 'phone' || mapped.field === 'email') {
            setActiveSection('demographics');
            form.setFieldErrors({ [mapped.field]: mapped.message });
            form.focusField(mapped.field);
          } else if (mapped.field === 'emergency_phone') {
            setActiveSection('emergency');
            form.setFieldErrors({ emergency_phone: mapped.message });
            form.focusField('emergency_phone');
          } else {
            form.setFieldErrors({ form: mapped.message });
          }
        },
      }
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white border border-slate-200 shadow-2xl sm:max-w-2xl w-full text-slate-800 space-y-0 flex flex-col animate-in fade-in zoom-in-95 my-auto rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Top Header */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-600/30 border border-emerald-400 text-emerald-300 flex items-center justify-center shrink-0">
              {mode === 'add' ? <UserPlus className="w-5 h-5" /> : <Edit3 className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-bold text-white truncate max-w-[200px] sm:max-w-none">
                  {mode === 'add' ? 'Register New Patient' : `Edit Patient: ${patient?.name}`}
                </h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shrink-0">
                  {mode === 'add' ? 'New Intake' : patient?.patient_number}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5 flex items-center gap-1.5 truncate">
                <Building2 className="w-3 h-3 text-emerald-400 shrink-0" />
                <span className="truncate">Facility Scope: <strong className="text-white underline">{pharmacyName}</strong></span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="text-slate-400 hover:text-white p-2 rounded-lg transition-colors cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tenant Isolation Lock Notice */}
        <div className="px-5 py-2.5 bg-emerald-50 border-b border-emerald-200 text-xs text-emerald-950 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span className="font-medium">
              <strong>Tenant Isolation Active:</strong> {mode === 'add' ? 'Patient will be securely registered exclusively under' : 'Patient belongs and is restricted to'}{' '}
              <strong className="underline">{pharmacyName}</strong> ({pharmacyId}).
            </span>
          </div>
          <span className="text-[10px] font-mono font-bold uppercase bg-emerald-200/60 px-2 py-0.5 rounded text-emerald-900 shrink-0">
            Locked
          </span>
        </div>

        {/* Form Error Banner */}
        {form.fieldErrors.form && (
          <div className="mx-5 mt-3">
            <FormBannerError message={form.fieldErrors.form} />
          </div>
        )}

        {/* Section Navigation Tabs */}
        <div className="px-5 pt-3 border-b border-slate-200 bg-slate-50 flex items-center gap-1 overflow-x-auto no-scrollbar scroll-smooth touch-pan-x text-xs font-semibold">
          {[
            { id: 'demographics', label: '1. Demographics & Contact', icon: User },
            { id: 'clinical', label: '2. Clinical & Conditions', icon: HeartPulse },
            { id: 'emergency', label: '3. Care Circle & Sponsor', icon: Users },
            { id: 'consent', label: '4. Privacy & Consent', icon: ShieldCheck },
          ].map((tab) => {
            const Icon = tab.icon;
            const isCurrent = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSection(tab.id as any)}
                className={`flex items-center gap-1.5 px-3 py-2 border-b-2 font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  isCurrent
                    ? 'border-emerald-600 text-emerald-800 bg-white rounded-t-lg shadow-2xs font-bold'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Form Body */}
        <form ref={form.formRef} onSubmit={handleSubmit} noValidate className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* TAB 1: Demographics */}
          {activeSection === 'demographics' && (
            <div className="space-y-3.5 animate-in fade-in">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Full Legal Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    name="name"
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      form.clearFieldError('name');
                    }}
                    placeholder="e.g. Margaret Wanjiku Mwangi"
                    className={getInputErrorClass(
                      form.fieldErrors.name,
                      'w-full px-3 py-2 text-xs border rounded-lg focus:outline-none focus:ring-1',
                      'border-slate-300 bg-white focus:ring-emerald-600'
                    )}
                  />
                  <FormFieldError message={form.fieldErrors.name} />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Date of Birth
                  </label>
                  <input
                    type="date"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600 bg-white font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Gender</label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600 bg-white"
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Mobile Phone (Kenya MSISDN) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    name="phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      form.clearFieldError('phone');
                    }}
                    placeholder="0712 345 678"
                    className={getInputErrorClass(
                      form.fieldErrors.phone,
                      'w-full px-3 py-2 text-xs font-mono border rounded-lg focus:outline-none focus:ring-1',
                      'border-slate-300 bg-white focus:ring-emerald-600'
                    )}
                  />
                  <FormFieldError message={form.fieldErrors.phone} />
                  <span className="text-[10px] text-slate-400">Used for automated refill pre-alerts &amp; SMS receipts</span>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Email Address (Optional)
                  </label>
                  <input
                    name="email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      form.clearFieldError('email');
                    }}
                    placeholder="patient@example.com"
                    className={getInputErrorClass(
                      form.fieldErrors.email,
                      'w-full px-3 py-2 text-xs border rounded-lg focus:outline-none focus:ring-1',
                      'border-slate-300 bg-white focus:ring-emerald-600'
                    )}
                  />
                  <FormFieldError message={form.fieldErrors.email} />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Residential Address &amp; County
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="e.g. House 4B, Woodley Estate, Kibra / Nairobi County"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600 bg-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Pharmacy Tenant</label>
                  <input
                    type="text"
                    disabled
                    value={`${pharmacyName} (${pharmacyId})`}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-100 text-slate-600 cursor-not-allowed font-medium"
                  />
                  <span className="text-[10px] text-emerald-700">✓ Locked: Tenant boundary enforced</span>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Patient Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600 bg-white"
                  >
                    <option value="active">Active Patient</option>
                    <option value="archived">Archived / Transferred</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setActiveSection('clinical')}
                  className="px-4 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
                >
                  Continue to Clinical Profile →
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: Clinical & Chronic Care */}
          {activeSection === 'clinical' && (
            <div className="space-y-4 animate-in fade-in">
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Chronic Disease Registries (Select all diagnosed conditions)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {COMMON_CHRONIC_CONDITIONS.map((cond) => {
                    const isSelected = selectedConditions.includes(cond);
                    return (
                      <button
                        key={cond}
                        type="button"
                        onClick={() => toggleCondition(cond)}
                        className={`flex items-center gap-2 p-2 rounded-lg border text-left cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-emerald-50/80 border-emerald-500 text-emerald-950 font-semibold shadow-2xs'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div
                          className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                            isSelected ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-300 bg-white'
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                        <span className="text-xs">{cond}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Custom Condition Add */}
                <div className="flex gap-2 mt-2">
                  <input
                    type="text"
                    value={customCondition}
                    onChange={(e) => setCustomCondition(e.target.value)}
                    placeholder="Add other diagnosis (e.g. Hypothyroidism)..."
                    className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomCondition}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg cursor-pointer"
                  >
                    Add Condition
                  </button>
                </div>
              </div>

              {/* Documented Allergies */}
              <div className="pt-3 border-t border-slate-200">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block font-semibold text-slate-700">
                    Documented Drug &amp; Compound Allergies
                  </label>
                  <button
                    type="button"
                    onClick={handleToggleNkda}
                    className={`px-2.5 py-0.5 rounded text-[11px] font-bold border transition-colors cursor-pointer ${
                      isNkda
                        ? 'bg-emerald-600 text-white border-emerald-700'
                        : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {isNkda ? '✓ NKDA Confirmed' : 'Mark NKDA (No Known Allergies)'}
                  </button>
                </div>

                {!isNkda && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {COMMON_ALLERGIES.map((allg) => {
                        const isSelected = selectedAllergies.includes(allg);
                        return (
                          <button
                            key={allg}
                            type="button"
                            onClick={() => toggleAllergy(allg)}
                            className={`flex items-center gap-2 p-2 rounded-lg border text-left cursor-pointer transition-all ${
                              isSelected
                                ? 'bg-rose-50 border-rose-400 text-rose-950 font-semibold'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <div
                              className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                                isSelected ? 'bg-rose-600 border-rose-600 text-white' : 'border-slate-300 bg-white'
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                            </div>
                            <span className="text-xs">{allg}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex gap-2 mt-2">
                      <input
                        type="text"
                        value={customAllergy}
                        onChange={(e) => setCustomAllergy(e.target.value)}
                        placeholder="Add other allergen (e.g. Ciprofloxacin)..."
                        className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomAllergy}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg cursor-pointer"
                      >
                        Add Allergen
                      </button>
                    </div>
                  </>
                )}
              </div>

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setActiveSection('demographics')}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  ← Back to Demographics
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('emergency')}
                  className="px-4 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
                >
                  Continue to Care Circle →
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: Care Circle & Sponsor */}
          {activeSection === 'emergency' && (
            <div className="space-y-4 animate-in fade-in">
              <div>
                <h4 className="font-semibold text-slate-800 mb-2">Emergency Contact Person</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-600 mb-1">Contact Name</label>
                    <input
                      type="text"
                      value={emergencyName}
                      onChange={(e) => setEmergencyName(e.target.value)}
                      placeholder="e.g. John Kamau Mwangi"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">Relationship</label>
                    <select
                      value={emergencyRel}
                      onChange={(e) => setEmergencyRel(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="Spouse">Spouse</option>
                      <option value="Parent">Parent</option>
                      <option value="Child">Child</option>
                      <option value="Sibling">Sibling</option>
                      <option value="Caregiver">Primary Caregiver</option>
                      <option value="Other">Other Relative / Friend</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">Contact Phone</label>
                    <input
                      name="emergency_phone"
                      type="tel"
                      value={emergencyPhone}
                      onChange={(e) => {
                        setEmergencyPhone(e.target.value);
                        form.clearFieldError('emergency_phone');
                      }}
                      placeholder="0712 345 678"
                      className={getInputErrorClass(
                        form.fieldErrors.emergency_phone,
                        'w-full px-3 py-2 text-xs font-mono border rounded-lg focus:outline-none',
                        'border-slate-300 bg-white'
                      )}
                    />
                    <FormFieldError message={form.fieldErrors.emergency_phone} />
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 space-y-3">
                <h4 className="font-semibold text-slate-800">Clinical Care Oversight &amp; Sponsor</h4>

                {/* 1. Lead Clinician (Pharmacist / PharmTech) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-slate-700 font-semibold flex items-center gap-1.5">
                      <Stethoscope className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Primary Clinician (Pharmacist / PharmTech)</span>
                    </label>
                    {isClinicianRole && mode === 'edit' && (
                      <span className="text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 flex items-center gap-1">
                        <Lock className="w-3 h-3" />
                        Admin managed
                      </span>
                    )}
                  </div>

                  {isClinicianRole && mode === 'add' ? (
                    <div className="p-3 bg-emerald-50/80 border border-emerald-200 rounded-lg flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-emerald-950 text-xs">
                          Automatically Assigned to Your Care ({currentUserName})
                        </div>
                        <p className="text-[11px] text-emerald-800 mt-0.5">
                          Patients onboarded by clinical pharmacists or pharmacy technicians automatically fall under your active clinical care.
                        </p>
                      </div>
                    </div>
                  ) : isAdmin ? (
                    <div>
                      <select
                        value={assignedPharmacistId}
                        onChange={(e) => {
                          setAssignedPharmacistId(e.target.value);
                          const matched = pharmacyStaff.find((u) => u.id === e.target.value);
                          if (matched) setAssignedPharmacist(matched.name);
                        }}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white font-medium"
                      >
                        <option value="">-- Select Pharmacist / PharmTech --</option>
                        {pharmacyStaff
                          .filter((u) => u.role === 'pharmacist' || u.role === 'pharmTech')
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.role === 'pharmacist' ? 'Pharmacist' : 'PharmTech'})
                            </option>
                          ))}
                      </select>
                      <p className="text-[10px] text-slate-500 mt-1">
                        Facility Administrator: You can assign and reassign this patient to any clinical staff member in this pharmacy.
                      </p>
                    </div>
                  ) : (
                    <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between text-xs">
                      <div>
                        <div className="font-semibold text-slate-900">{assignedPharmacist || 'Unassigned'}</div>
                        <div className="text-[10px] text-slate-500">Supervising Clinical Pharmacist</div>
                      </div>
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded">
                        Active Lead
                      </span>
                    </div>
                  )}
                </div>

                {/* 2. Pharmacy Assistant Assignment (Admin AND Pharmacist Allowed!) */}
                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <label className="block text-slate-700 font-semibold flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-cyan-600" />
                      <span>Assigned Pharmacy Assistant (Operational Support)</span>
                    </label>
                    <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 font-medium">
                      Admin &amp; Pharmacist
                    </span>
                  </div>
                  <select
                    value={assignedAssistantId}
                    onChange={(e) => {
                      setAssignedAssistantId(e.target.value);
                      const matched = pharmacyStaff.find((u) => u.id === e.target.value);
                      setAssignedAssistantName(matched ? matched.name : '');
                    }}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">-- None / Unassigned --</option>
                    {pharmacyStaff
                      .filter((u) => u.role === 'assistant')
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} (Pharmacy Assistant)
                        </option>
                      ))}
                  </select>
                  <p className="text-[10px] text-slate-500">
                    Assign or reassign an assistant for delivery coordination and vital check calls.
                  </p>
                </div>

                {/* 3. Health Coverage / Sponsor */}
                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <label className="block text-slate-700 font-semibold">Health Coverage / Insurance Sponsor</label>
                  <select
                    value={sponsor}
                    onChange={(e) => setSponsor(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {SPONSORS_LIST.map((sp) => (
                      <option key={sp} value={sp}>
                        {sp}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setActiveSection('clinical')}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  ← Back to Clinical
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('consent')}
                  className="px-4 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
                >
                  Continue to Privacy &amp; Consent →
                </button>
              </div>
            </div>
          )}

          {/* TAB 4: Consent & Legal Posture */}
          {activeSection === 'consent' && (
            <div className="space-y-4 animate-in fade-in">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Kenya ODPC Data Protection Act 2019 Compliance Posture</span>
                </div>
                <p className="text-slate-600 text-[11px] leading-relaxed">
                  Under the Kenya Data Protection Act 2019 and Pharmacy and Poisons Board (PPB) digital telepharmacy guidelines, explicit patient consent must be verified prior to dispatching automated therapeutic notifications or sharing prescription claims.
                </p>

                <div className="space-y-2 pt-2 border-t border-slate-200/80">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={smsConsent}
                      onChange={(e) => setSmsConsent(e.target.checked)}
                      className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <div>
                      <span className="font-semibold text-slate-800">SMS Transactional &amp; Refill Pre-Alert Consent</span>
                      <p className="text-[10px] text-slate-500">Allow automated D-7 refill reminders and dispense receipts via SMS gateway.</p>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={whatsappConsent}
                      onChange={(e) => setWhatsappConsent(e.target.checked)}
                      className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <div>
                      <span className="font-semibold text-slate-800">Meta WhatsApp Cloud Interactive Communication</span>
                      <p className="text-[10px] text-slate-500">Allow interactive one-tap repeat prescription confirmation via WhatsApp.</p>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={clinicalProcessingConsent}
                      onChange={(e) => setClinicalProcessingConsent(e.target.checked)}
                      className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <div>
                      <span className="font-semibold text-slate-800">Healthcare Clinical Data Processing Acknowledgement</span>
                      <p className="text-[10px] text-slate-500">Consent to store therapeutic consultation records within the dispensary EMR.</p>
                    </div>
                  </label>
                </div>
              </div>

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setActiveSection('emergency')}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  ← Back to Care Circle
                </button>
              </div>
            </div>
          )}

          {/* Form Footer */}
          <div className="pt-4 border-t border-slate-200 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleClose}
              disabled={form.isSubmitting}
              className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-lg cursor-pointer text-center min-h-[42px] sm:min-h-0 disabled:opacity-50"
            >
              Cancel
            </button>
            <FormSubmitButton
              isSubmitting={form.isSubmitting}
              isSlow={form.isSlow}
              label={mode === 'add' ? 'Register Patient to Pharmacy' : 'Save Patient Changes'}
              loadingLabel={mode === 'add' ? 'Creating...' : 'Saving...'}
              icon={<Save className="w-3.5 h-3.5 shrink-0" />}
              className="w-full sm:w-auto px-5 py-2.5 sm:py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm min-h-[44px] sm:min-h-0"
            />
          </div>
        </form>
      </div>
    </div>
  );
};
