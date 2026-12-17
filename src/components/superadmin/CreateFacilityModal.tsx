import React, { useState, useEffect } from 'react';
import {
  X,
  Building2,
  Stethoscope,
  UserCheck,
  CheckCircle2,
  PlusCircle,
} from 'lucide-react';
import { PharmacyTenant, SubscriptionPlan } from '../../types';
import { api } from '../../services/api';
import { KENYA_COUNTIES } from '../../data/kenyaLocations';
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

interface CreateFacilityModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (facility: PharmacyTenant) => void;
}

type FacilityFormField =
  | 'name'
  | 'registration_number'
  | 'phone'
  | 'email'
  | 'admin_name'
  | 'admin_email'
  | 'admin_phone'
  | 'admin_password';

export const CreateFacilityModal: React.FC<CreateFacilityModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [facilityType, setFacilityType] = useState<'pharmacy' | 'professional_centre'>('pharmacy');
  const [practiceMode, setPracticeMode] = useState<'individual' | 'multi_professional'>('multi_professional');
  const [licensingBody, setLicensingBody] = useState('PPB');
  const [name, setName] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [county, setCounty] = useState('Nairobi County');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [subscriptionPlan, setSubscriptionPlan] = useState<SubscriptionPlan>('standard');
  const [initialStatus, setInitialStatus] = useState<'active' | 'pending_approval'>('active');

  // Facility Administrator details
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const form = useCreateForm<FacilityFormField>({
    identifierLabel: 'Registration / Licence Number',
  });

  const resetForm = () => {
    setFacilityType('pharmacy');
    setPracticeMode('multi_professional');
    setLicensingBody('PPB');
    setName('');
    setRegistrationNumber('');
    setCounty('Nairobi County');
    setAddress('');
    setPhone('');
    setEmail('');
    setSubscriptionPlan('standard');
    setInitialStatus('active');
    setAdminName('');
    setAdminEmail('');
    setAdminPhone('');
    setAdminPassword('');
    form.resetFormState();
  };

  useEffect(() => {
    if (isOpen) {
      form.resetFormState();
    }
  }, [isOpen, form.resetFormState]);

  if (!isOpen) return null;

  const handleClose = () => {
    if (form.isSubmitting) return;
    resetForm();
    onClose();
  };

  const handleTypeSwitch = (nextType: 'pharmacy' | 'professional_centre') => {
    setFacilityType(nextType);
    setLicensingBody(nextType === 'pharmacy' ? 'PPB' : 'KMPDC');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.isSubmitting) return;

    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    const trimmedFacilityEmail = email.trim().toLowerCase();
    const trimmedAdminName = adminName.trim();
    const trimmedAdminEmail = adminEmail.trim().toLowerCase();
    const trimmedAdminPhone = adminPhone.trim();
    const trimmedAdminPassword = adminPassword.trim();

    const valid = form.validateFields([
      { field: 'name', value: trimmedName, required: true },
      { field: 'phone', value: trimmedPhone, required: true, type: 'phone' },
      ...(trimmedFacilityEmail
        ? [{ field: 'email' as const, value: trimmedFacilityEmail, type: 'email' as const }]
        : []),
      { field: 'admin_name', value: trimmedAdminName, required: true },
      { field: 'admin_email', value: trimmedAdminEmail, required: true, type: 'email' },
      ...(trimmedAdminPhone
        ? [{ field: 'admin_phone' as const, value: trimmedAdminPhone, type: 'phone' as const }]
        : []),
      ...(trimmedAdminPassword
        ? [
            {
              field: 'admin_password' as const,
              value: trimmedAdminPassword,
              type: 'password' as const,
              minLength: 6,
            },
          ]
        : []),
    ]);
    if (!valid) return;

    await form.runSubmit(async () => {
      const dup = await checkProfileDuplicatesInSupabase({
        phone: trimmedAdminPhone || trimmedPhone,
        email: trimmedAdminEmail,
        roleFilter: 'any',
      });
      if (dup.duplicateField) {
        const targetField: FacilityFormField =
          dup.duplicateField === 'email'
            ? 'admin_email'
            : trimmedAdminPhone
            ? 'admin_phone'
            : 'phone';
        const dupErr: any = new Error(dup.message || FRIENDLY_FORM_ERRORS.DUPLICATE_EMAIL);
        dupErr.field = targetField;
        dupErr.code = dup.duplicateField === 'phone' ? 'DUPLICATE_PHONE' : 'DUPLICATE_EMAIL';
        throw dupErr;
      }

      const cleanFacilityEmail =
        trimmedFacilityEmail ||
        `contact@${trimmedName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'facility'}.co.ke`;
      const trimmedReg =
        registrationNumber.trim() ||
        `${facilityType === 'professional_centre' ? 'CENTRE' : 'PPB/RET'}/2026/${Math.floor(1000 + Math.random() * 9000)}`;
      const resolvedAdminPhone = trimmedAdminPhone || trimmedPhone;
      const resolvedAdminPassword = trimmedAdminPassword || 'Afya#2026';

      const res = await api.onboardPharmacy({
        _idempotency_key: `create-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        facility_type: facilityType,
        practice_mode: facilityType === 'professional_centre' ? practiceMode : undefined,
        licensing_body: licensingBody,
        status: initialStatus,
        name: trimmedName,
        registration_number: trimmedReg,
        phone: trimmedPhone,
        email: cleanFacilityEmail,
        address: address.trim() || 'Nairobi Central Business District',
        county,
        subscription_plan: subscriptionPlan,
        admin_name: trimmedAdminName,
        admin_email: trimmedAdminEmail,
        admin_phone: resolvedAdminPhone,
        admin_password: resolvedAdminPassword,
      });

      emitAppToast(`Facility ${res.pharmacy.name} created successfully`, 'success');
      resetForm();
      onSuccess(res.pharmacy);
      onClose();
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white border border-slate-200 shadow-2xl w-full flex flex-col animate-in fade-in zoom-in-95 duration-150 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
              <PlusCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold tracking-tight">Create New Healthcare Facility</h2>
              <p className="text-[11px] text-slate-400">
                Directly provision a Pharmacy or Professional Centre and assign its administrator
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={form.isSubmitting}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form ref={form.formRef} onSubmit={handleCreate} noValidate className="p-5 overflow-y-auto space-y-5 text-xs flex-1">
          <FormBannerError message={form.fieldErrors.form} />

          {/* Facility Type Switcher */}
          <div className="space-y-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
              1. Facility Category *
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleTypeSwitch('pharmacy')}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                  facilityType === 'pharmacy'
                    ? 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-500'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Building2 className={`w-5 h-5 shrink-0 mt-0.5 ${facilityType === 'pharmacy' ? 'text-emerald-700' : 'text-slate-400'}`} />
                <div>
                  <div className="font-bold text-slate-900">Pharmacy Facility</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Dispensary, Rx &amp; chronic care refills (AFYA-xxx)</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => handleTypeSwitch('professional_centre')}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                  facilityType === 'professional_centre'
                    ? 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-500'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Stethoscope className={`w-5 h-5 shrink-0 mt-0.5 ${facilityType === 'professional_centre' ? 'text-emerald-700' : 'text-slate-400'}`} />
                <div>
                  <div className="font-bold text-slate-900">Professional Centre</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Clinics, doctors, nutritionists &amp; specialists (AFPC-xxx)</div>
                </div>
              </button>
            </div>
          </div>

          {/* Facility Master Details */}
          <div className="space-y-3 p-4 bg-slate-50 border border-slate-200 rounded-xl">
            <div className="font-bold text-slate-800 text-[11px] uppercase tracking-wider">
              2. Facility Registration &amp; Location Details
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Facility Legal Name <span className="text-rose-500">*</span>
                </label>
                <input
                  name="name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    form.clearFieldError('name');
                  }}
                  placeholder={facilityType === 'pharmacy' ? 'e.g. Kilimani Care Pharmacy' : 'e.g. Afya Specialist Clinic'}
                  className={getInputErrorClass(
                    form.fieldErrors.name,
                    'w-full px-3 py-2 border rounded-lg text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none'
                  )}
                />
                <FormFieldError message={form.fieldErrors.name} />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  {facilityType === 'pharmacy' ? 'PPB Retention / Premise License #' : 'Facility Practice License #'}
                </label>
                <input
                  name="registration_number"
                  type="text"
                  value={registrationNumber}
                  onChange={(e) => {
                    setRegistrationNumber(e.target.value);
                    form.clearFieldError('registration_number');
                  }}
                  placeholder={facilityType === 'pharmacy' ? 'PPB/PREM/2026/...' : 'KMPDC/FAC/2026/...'}
                  className={getInputErrorClass(
                    form.fieldErrors.registration_number,
                    'w-full px-3 py-2 border rounded-lg text-xs font-mono focus:ring-1 focus:ring-emerald-500 focus:outline-none'
                  )}
                />
                <FormFieldError message={form.fieldErrors.registration_number} />
              </div>

              {facilityType === 'professional_centre' && (
                <>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Practice Mode
                    </label>
                    <select
                      value={practiceMode}
                      onChange={(e) => setPracticeMode(e.target.value as 'individual' | 'multi_professional')}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                    >
                      <option value="multi_professional">Multi-Professional Centre</option>
                      <option value="individual">Individual Practitioner Clinic</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Regulatory / Licensing Body
                    </label>
                    <select
                      value={licensingBody}
                      onChange={(e) => setLicensingBody(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                    >
                      <option value="KMPDC">KMPDC (Medical &amp; Dental)</option>
                      <option value="Clinical Officers Council (COC)">Clinical Officers Council (COC)</option>
                      <option value="PPB">PPB (Clinical Pharmacy)</option>
                      <option value="KNDI">KNDI (Nutrition &amp; Dietetics)</option>
                      <option value="KCPA">KCPA (Counselling &amp; Psychology)</option>
                      <option value="Regulatory Council">Other Regulatory Council</option>
                    </select>
                  </div>
                </>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  County / Jurisdiction *
                </label>
                <select
                  value={county}
                  onChange={(e) => setCounty(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                >
                  {KENYA_COUNTIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Physical Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Building, Street / Road"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Official Contact Phone <span className="text-rose-500">*</span>
                </label>
                <input
                  name="phone"
                  type="text"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    form.clearFieldError('phone');
                  }}
                  placeholder="0712 345 678 or +254712345678"
                  className={getInputErrorClass(
                    form.fieldErrors.phone,
                    'w-full px-3 py-2 border rounded-lg text-xs font-mono focus:outline-none'
                  )}
                />
                <FormFieldError message={form.fieldErrors.phone} />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Official Facility Email
                </label>
                <input
                  name="email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    form.clearFieldError('email');
                  }}
                  placeholder="info@facility.co.ke"
                  className={getInputErrorClass(
                    form.fieldErrors.email,
                    'w-full px-3 py-2 border rounded-lg text-xs focus:outline-none'
                  )}
                />
                <FormFieldError message={form.fieldErrors.email} />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Subscription Tier
                </label>
                <select
                  value={subscriptionPlan}
                  onChange={(e) => setSubscriptionPlan(e.target.value as SubscriptionPlan)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                >
                  <option value="basic">Basic / Starter</option>
                  <option value="standard">Standard</option>
                  <option value="growth">Growth</option>
                  <option value="pro">Pro / Enterprise</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Initial Tenant Status
                </label>
                <select
                  value={initialStatus}
                  onChange={(e) => setInitialStatus(e.target.value as 'active' | 'pending_approval')}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                >
                  <option value="active">Active (Immediately Approved)</option>
                  <option value="pending_approval">Pending Approval</option>
                </select>
              </div>
            </div>
          </div>

          {/* Primary Facility Administrator */}
          <div className="space-y-3 p-4 bg-amber-50/60 border border-amber-200 rounded-xl">
            <div className="font-bold text-amber-950 text-[11px] uppercase tracking-wider flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-amber-700" />
              3. Facility Administrator Account
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Admin Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  name="admin_name"
                  type="text"
                  value={adminName}
                  onChange={(e) => {
                    setAdminName(e.target.value);
                    form.clearFieldError('admin_name');
                  }}
                  placeholder="Dr. Jane Wanjiku"
                  className={getInputErrorClass(
                    form.fieldErrors.admin_name,
                    'w-full px-3 py-2 border rounded-lg text-xs focus:outline-none'
                  )}
                />
                <FormFieldError message={form.fieldErrors.admin_name} />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Admin Login Email <span className="text-rose-500">*</span>
                </label>
                <input
                  name="admin_email"
                  type="email"
                  value={adminEmail}
                  onChange={(e) => {
                    setAdminEmail(e.target.value);
                    form.clearFieldError('admin_email');
                  }}
                  placeholder="admin@facility.co.ke"
                  className={getInputErrorClass(
                    form.fieldErrors.admin_email,
                    'w-full px-3 py-2 border rounded-lg text-xs font-mono focus:outline-none'
                  )}
                />
                <FormFieldError message={form.fieldErrors.admin_email} />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Admin Phone
                </label>
                <input
                  name="admin_phone"
                  type="text"
                  value={adminPhone}
                  onChange={(e) => {
                    setAdminPhone(e.target.value);
                    form.clearFieldError('admin_phone');
                  }}
                  placeholder="0712 345 678 (optional, defaults to facility phone)"
                  className={getInputErrorClass(
                    form.fieldErrors.admin_phone,
                    'w-full px-3 py-2 border rounded-lg text-xs font-mono focus:outline-none'
                  )}
                />
                <FormFieldError message={form.fieldErrors.admin_phone} />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Initial Password (optional)
                </label>
                <input
                  name="admin_password"
                  type="password"
                  value={adminPassword}
                  onChange={(e) => {
                    setAdminPassword(e.target.value);
                    form.clearFieldError('admin_password');
                  }}
                  placeholder="Min 6 chars (defaults to Afya#2026)"
                  className={getInputErrorClass(
                    form.fieldErrors.admin_password,
                    'w-full px-3 py-2 border rounded-lg text-xs font-mono focus:outline-none'
                  )}
                />
                <FormFieldError message={form.fieldErrors.admin_password} />
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200">
            <button
              type="button"
              onClick={handleClose}
              disabled={form.isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <FormSubmitButton
              isSubmitting={form.isSubmitting}
              isSlow={form.isSlow}
              label="Create Facility"
              loadingLabel="Creating..."
              icon={<CheckCircle2 className="w-4 h-4" />}
              className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs"
            />
          </div>
        </form>
      </div>
    </div>
  );
};
