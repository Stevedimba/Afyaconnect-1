import React, { useState } from 'react';
import {
  X,
  Building2,
  Stethoscope,
  UserCheck,
  AlertTriangle,
  CheckCircle2,
  PlusCircle,
} from 'lucide-react';
import { PharmacyTenant, SubscriptionPlan } from '../../types';
import { api } from '../../services/api';
import { KENYA_COUNTIES } from '../../data/kenyaLocations';

interface CreateFacilityModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (facility: PharmacyTenant) => void;
}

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
  const [phone, setPhone] = useState('+254 7');
  const [email, setEmail] = useState('');
  const [subscriptionPlan, setSubscriptionPlan] = useState<SubscriptionPlan>('standard');
  const [initialStatus, setInitialStatus] = useState<'active' | 'pending_approval'>('active');

  // Facility Administrator details
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('+254 7');
  const [adminPassword, setAdminPassword] = useState('');

  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const resetForm = () => {
    setFacilityType('pharmacy');
    setPracticeMode('multi_professional');
    setLicensingBody('PPB');
    setName('');
    setRegistrationNumber('');
    setCounty('Nairobi County');
    setAddress('');
    setPhone('+254 7');
    setEmail('');
    setSubscriptionPlan('standard');
    setInitialStatus('active');
    setAdminName('');
    setAdminEmail('');
    setAdminPhone('+254 7');
    setAdminPassword('');
    setErrorMessage(null);
  };

  const handleTypeSwitch = (nextType: 'pharmacy' | 'professional_centre') => {
    setFacilityType(nextType);
    setLicensingBody(nextType === 'pharmacy' ? 'PPB' : 'KMPDC');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    const trimmedAdminName = adminName.trim();
    const trimmedAdminEmail = adminEmail.trim().toLowerCase();

    if (trimmedName.length < 2) {
      setErrorMessage('Facility name is required (at least 2 characters).');
      return;
    }
    if (trimmedPhone.length < 7) {
      setErrorMessage('Valid facility contact phone is required.');
      return;
    }
    if (trimmedAdminName.length < 2) {
      setErrorMessage('Facility administrator full name is required.');
      return;
    }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedAdminEmail)) {
        setErrorMessage('A valid facility administrator email address is required.');
        return;
      }
      if (adminPassword.trim() && adminPassword.trim().length < 6) {
        setErrorMessage('Administrator password must be at least 6 characters (or leave blank to auto-assign).');
        return;
      }

      setSaving(true);
      setErrorMessage(null);

      try {
        const cleanFacilityEmail =
          email.trim().toLowerCase() ||
          `contact@${trimmedName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'facility'}.co.ke`;
        const trimmedReg =
          registrationNumber.trim() ||
          `${facilityType === 'professional_centre' ? 'CENTRE' : 'PPB/RET'}/2026/${Math.floor(1000 + Math.random() * 9000)}`;
        const trimmedAdminPhone = adminPhone.trim() && adminPhone.trim().length >= 7 ? adminPhone.trim() : trimmedPhone;
        const resolvedAdminPassword = adminPassword.trim() || 'Afya#2026';

        // Call server onboarding endpoint which runs:
        // 1) public.facilities + public.facility_users uniqueness check
        // 2) Supabase Admin API auth.admin.createUser (app_metadata: role='facility', pharmacy_id) + profiles verification
        // 3) public.facilities insert
        // 4) public.profiles.facility_id update linking admin profile to new facility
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
          admin_phone: trimmedAdminPhone,
          admin_password: resolvedAdminPassword,
        });

        resetForm();
        onSuccess(res.pharmacy);
        onClose();
    } catch (err: any) {
      console.error('[CreateFacility] Failed:', err);
      setErrorMessage(err?.message || 'Unable to create facility.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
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
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleCreate} className="p-5 overflow-y-auto space-y-5 text-xs flex-1">
          {errorMessage && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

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
                  Facility Legal Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={facilityType === 'pharmacy' ? 'e.g. Kilimani Care Pharmacy' : 'e.g. Afya Specialist Clinic'}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  {facilityType === 'pharmacy' ? 'PPB Retention / Premise License #' : 'Facility Practice License #'}
                </label>
                <input
                  type="text"
                  value={registrationNumber}
                  onChange={(e) => setRegistrationNumber(e.target.value)}
                  placeholder={facilityType === 'pharmacy' ? 'PPB/PREM/2026/...' : 'KMPDC/FAC/2026/...'}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono focus:ring-1 focus:ring-emerald-500"
                />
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
                  Official Contact Phone *
                </label>
                <input
                  type="text"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+254 712 345 678"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Official Facility Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="info@facility.co.ke"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                />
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
                  Admin Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  placeholder="Dr. Jane Wanjiku"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Admin Login Email *
                </label>
                <input
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="admin@facility.co.ke"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Admin Phone
                </label>
                <input
                  type="text"
                  value={adminPhone}
                  onChange={(e) => setAdminPhone(e.target.value)}
                  placeholder="+254 7..."
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Initial Password (optional)
                </label>
                <input
                  type="password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Min 6 chars (defaults to Afya#2026)"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono"
                />
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{saving ? 'Creating Facility...' : 'Create Facility'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
