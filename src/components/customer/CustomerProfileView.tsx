import React, { useState, useEffect } from 'react';
import {
  User,
  Users,
  ShieldCheck,
  HeartPulse,
  Save,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Building2,
  Calendar,
  MapPin,
  Phone,
  Mail,
  Lock,
} from 'lucide-react';
import {
  CustomerProfile,
  CustomerDependant,
  PharmacyTenant,
  UserSession,
  UserConsentRecord,
  PrivacyRequest,
  PrivacyRequestType,
} from '../../types';
import { api } from '../../services/api';

interface CustomerProfileViewProps {
  customer: CustomerProfile | null;
  currentUser: UserSession;
  allPharmacies: PharmacyTenant[];
  onProfileUpdated: (profile: CustomerProfile) => void;
}

export const CustomerProfileView: React.FC<CustomerProfileViewProps> = ({
  customer,
  currentUser,
  allPharmacies,
  onProfileUpdated,
}) => {
  const [activeSection, setActiveSection] = useState<'personal' | 'clinical' | 'dependants' | 'privacy'>('personal');

  // Personal Info Form State
  const [fullName, setFullName] = useState(customer?.full_name || customer?.name || currentUser.name || '');
  const [phone, setPhone] = useState(customer?.phone || '');
  const [email, setEmail] = useState(customer?.email || '');
  const [dob, setDob] = useState(customer?.dob || '1990-01-01');
  const [gender, setGender] = useState<'male' | 'female' | 'other'>(
    customer?.gender ? (customer.gender.toLowerCase() as any) : 'male'
  );
  const [nationalId, setNationalId] = useState(customer?.national_id || '');
  const [county, setCounty] = useState(customer?.county || 'Nairobi');
  const [town, setTown] = useState(customer?.town || 'Westlands');
  const [physicalAddress, setPhysicalAddress] = useState(customer?.physical_address || '');
  const [emergencyName, setEmergencyName] = useState(customer?.emergency_contact_name || '');
  const [emergencyPhone, setEmergencyPhone] = useState(customer?.emergency_contact_phone || '');

  // Clinical Info Form State
  const [allergies, setAllergies] = useState<string[]>(customer?.allergies || []);
  const [newAllergy, setNewAllergy] = useState('');
  const [chronicConditions, setChronicConditions] = useState<string[]>(customer?.chronic_conditions || []);
  const [newChronic, setNewChronic] = useState('');
  const [preferredPharmacyId, setPreferredPharmacyId] = useState<string>(customer?.preferred_pharmacy_id || '');
  const [insuranceProvider, setInsuranceProvider] = useState(customer?.insurance_provider || '');
  const [insuranceNumber, setInsuranceNumber] = useState(customer?.insurance_number || '');
  const [shaNumber, setShaNumber] = useState(customer?.sha_number || '');

  // Dependants State
  const [dependants, setDependants] = useState<CustomerDependant[]>([]);
  const [showAddDependantModal, setShowAddDependantModal] = useState(false);
  const [depName, setDepName] = useState('');
  const [depRel, setDepRel] = useState<'child' | 'spouse' | 'elderly_parent' | 'other'>('child');
  const [depDob, setDepDob] = useState('2015-05-10');
  const [depGender, setDepGender] = useState<'male' | 'female' | 'other'>('male');
  const [depAllergies, setDepAllergies] = useState('');
  const [depChronic, setDepChronic] = useState('');
  const [depConsent, setDepConsent] = useState(true);

  // Status & Feedback
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Privacy, Consents & DSR State
  const [consents, setConsents] = useState<UserConsentRecord[]>([]);
  const [privacyRequests, setPrivacyRequests] = useState<PrivacyRequest[]>([]);
  const [dsrType, setDsrType] = useState<PrivacyRequestType>('access_data');
  const [dsrDetails, setDsrDetails] = useState('');
  const [isSubmittingDsr, setIsSubmittingDsr] = useState(false);

  useEffect(() => {
    loadDependants();
    loadPrivacyData();
  }, [currentUser.id]);

  const loadDependants = async () => {
    try {
      const deps = await api.getCustomerDependants(currentUser.id);
      setDependants(deps);
    } catch (err) {
      console.error('Failed to load dependants:', err);
    }
  };

  const loadPrivacyData = async () => {
    try {
      const [c, p] = await Promise.all([
        api.getMyConsents().catch(() => []),
        api.getMyPrivacyRequests().catch(() => []),
      ]);
      setConsents(c);
      setPrivacyRequests(p);
    } catch (err) {
      console.error('Failed to load privacy records:', err);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setFeedback(null);
    try {
      const updated = await api.updateCustomerProfile({
        full_name: fullName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        dob,
        gender,
        national_id: nationalId.trim() || undefined,
        county,
        town,
        physical_address: physicalAddress.trim(),
        emergency_contact_name: emergencyName.trim(),
        emergency_contact_phone: emergencyPhone.trim(),
        allergies,
        chronic_conditions: chronicConditions,
        preferred_pharmacy_id: preferredPharmacyId || undefined,
        insurance_provider: insuranceProvider.trim() || undefined,
        insurance_number: insuranceNumber.trim() || undefined,
        sha_number: shaNumber.trim() || undefined,
      });

      onProfileUpdated(updated);
      setFeedback({ type: 'success', message: 'Profile details successfully updated and saved.' });
      setTimeout(() => setFeedback(null), 4000);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to save profile' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddAllergy = () => {
    if (!newAllergy.trim() || allergies.includes(newAllergy.trim())) return;
    setAllergies([...allergies, newAllergy.trim()]);
    setNewAllergy('');
  };

  const handleRemoveAllergy = (index: number) => {
    setAllergies(allergies.filter((_, i) => i !== index));
  };

  const handleAddChronic = () => {
    if (!newChronic.trim() || chronicConditions.includes(newChronic.trim())) return;
    setChronicConditions([...chronicConditions, newChronic.trim()]);
    setNewChronic('');
  };

  const handleRemoveChronic = (index: number) => {
    setChronicConditions(chronicConditions.filter((_, i) => i !== index));
  };

  const handleSaveDependant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!depName.trim()) return;

    try {
      const newDep = await api.addCustomerDependant({
        customer_id: currentUser.id,
        full_name: depName.trim(),
        relationship: depRel,
        dob: depDob,
        gender: depGender,
        allergies: depAllergies ? depAllergies.split(',').map((s) => s.trim()) : [],
        chronic_conditions: depChronic ? depChronic.split(',').map((s) => s.trim()) : [],
        guardian_consent: depConsent,
      });

      setDependants((prev) => [...prev, newDep]);
      setShowAddDependantModal(false);
      setDepName('');
      setDepAllergies('');
      setDepChronic('');
    } catch (err) {
      console.error('Failed to add dependant:', err);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <User className="w-5 h-5 text-emerald-600" />
            My Customer Profile &amp; Family Care
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Manage your personal data, clinical allergy alerts, SHA insurance details, and registered dependants.
          </p>
        </div>

        {/* Section Tabs */}
        <div className="flex gap-1.5 p-1 bg-slate-100 rounded-xl text-xs font-semibold self-start md:self-auto">
          <button
            onClick={() => setActiveSection('personal')}
            className={`py-1.5 px-3 rounded-lg transition-colors cursor-pointer ${
              activeSection === 'personal' ? 'bg-white text-emerald-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Personal Info
          </button>
          <button
            onClick={() => setActiveSection('clinical')}
            className={`py-1.5 px-3 rounded-lg transition-colors cursor-pointer ${
              activeSection === 'clinical' ? 'bg-white text-emerald-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Clinical &amp; Insurance
          </button>
          <button
            onClick={() => setActiveSection('dependants')}
            className={`py-1.5 px-3 rounded-lg transition-colors cursor-pointer ${
              activeSection === 'dependants' ? 'bg-white text-emerald-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Family &amp; Dependants ({dependants.length})
          </button>
          <button
            onClick={() => {
              setActiveSection('privacy');
              loadPrivacyData();
            }}
            className={`py-1.5 px-3 rounded-lg transition-colors cursor-pointer ${
              activeSection === 'privacy' ? 'bg-white text-emerald-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            My Privacy &amp; Consents
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* SECTION 1: PERSONAL INFORMATION */}
      {activeSection === 'personal' && (
        <form onSubmit={handleSaveProfile} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4 max-w-3xl">
          <h3 className="font-bold text-slate-900 text-sm pb-2 border-b border-slate-100">
            Personal &amp; Contact Details
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Legal Name</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">National ID / Passport</label>
              <input
                type="text"
                value={nationalId}
                onChange={(e) => setNationalId(e.target.value)}
                placeholder="e.g. 30123456"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number (+254)</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Date of Birth</label>
              <input
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Gender</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as any)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Prefer not to say</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">County</label>
              <input
                type="text"
                value={county}
                onChange={(e) => setCounty(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Town / Estate</label>
              <input
                type="text"
                value={town}
                onChange={(e) => setTown(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Physical Residential Address</label>
            <input
              type="text"
              value={physicalAddress}
              onChange={(e) => setPhysicalAddress(e.target.value)}
              placeholder="e.g. Apartment 4B, Woodvale Grove, Westlands"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
            />
          </div>

          <div className="pt-3 border-t border-slate-100">
            <h4 className="font-bold text-slate-800 text-xs mb-2">Emergency Contact</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Contact Name</label>
                <input
                  type="text"
                  value={emergencyName}
                  onChange={(e) => setEmergencyName(e.target.value)}
                  placeholder="e.g. Joseph Mwangi (Brother)"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Contact Phone</label>
                <input
                  type="tel"
                  value={emergencyPhone}
                  onChange={(e) => setEmergencyPhone(e.target.value)}
                  placeholder="+254 700 000 000"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                />
              </div>
            </div>
          </div>

          <div className="pt-4">
            <button
              type="submit"
              disabled={isSaving}
              className="py-2.5 px-5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold rounded-xl text-xs transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? 'Saving...' : 'Save Personal Details'}</span>
            </button>
          </div>
        </form>
      )}

      {/* SECTION 2: CLINICAL & INSURANCE */}
      {activeSection === 'clinical' && (
        <form onSubmit={handleSaveProfile} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5 max-w-3xl">
          <h3 className="font-bold text-slate-900 text-sm pb-2 border-b border-slate-100">
            Clinical Alerts &amp; Healthcare Insurance
          </h3>

          {/* Allergies Builder */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Known Drug / Food Allergies
            </label>
            <div className="flex gap-2 mb-2">
              <input
                type="text"
                value={newAllergy}
                onChange={(e) => setNewAllergy(e.target.value)}
                placeholder="e.g. Penicillin, Sulfa drugs, Peanuts..."
                className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-xs"
              />
              <button
                type="button"
                onClick={handleAddAllergy}
                className="py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                + Add Allergy
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {allergies.map((all, idx) => (
                <span
                  key={idx}
                  className="px-2.5 py-1 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs font-semibold flex items-center gap-1.5"
                >
                  <span>⚠️ {all}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveAllergy(idx)}
                    className="hover:text-rose-950 p-0.5 cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          </div>

          {/* Chronic Conditions Builder */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Chronic Medical Conditions
            </label>
            <div className="flex gap-2 mb-2">
              <input
                type="text"
                value={newChronic}
                onChange={(e) => setNewChronic(e.target.value)}
                placeholder="e.g. Hypertension, Type 2 Diabetes, Asthma..."
                className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-xs"
              />
              <button
                type="button"
                onClick={handleAddChronic}
                className="py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                + Add Condition
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {chronicConditions.map((cond, idx) => (
                <span
                  key={idx}
                  className="px-2.5 py-1 bg-indigo-50 border border-indigo-200 text-indigo-800 rounded-lg text-xs font-semibold flex items-center gap-1.5"
                >
                  <span>🩺 {cond}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveChronic(idx)}
                    className="hover:text-indigo-950 p-0.5 cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          </div>

          {/* Preferred Pharmacy */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Preferred Dispensing Pharmacy
            </label>
            <select
              value={preferredPharmacyId}
              onChange={(e) => setPreferredPharmacyId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
            >
              <option value="">No preference (Select upon checkout)</option>
              {allPharmacies.map((ph) => (
                <option key={ph.id} value={ph.id}>
                  {ph.name} ({ph.county || 'Nairobi'})
                </option>
              ))}
            </select>
          </div>

          {/* Social Health Authority (SHA) & Private Insurance */}
          <div className="pt-3 border-t border-slate-100">
            <h4 className="font-bold text-slate-800 text-xs mb-2">Health Insurance &amp; SHA Membership</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">SHA Number (Kenya)</label>
                <input
                  type="text"
                  value={shaNumber}
                  onChange={(e) => setShaNumber(e.target.value)}
                  placeholder="SHA-12345678"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Private Insurer</label>
                <input
                  type="text"
                  value={insuranceProvider}
                  onChange={(e) => setInsuranceProvider(e.target.value)}
                  placeholder="e.g. Jubilee, Britam, CIC"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Member Policy No.</label>
                <input
                  type="text"
                  value={insuranceNumber}
                  onChange={(e) => setInsuranceNumber(e.target.value)}
                  placeholder="POL-883921"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                />
              </div>
            </div>
          </div>

          <div className="pt-4">
            <button
              type="submit"
              disabled={isSaving}
              className="py-2.5 px-5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold rounded-xl text-xs transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? 'Saving...' : 'Save Clinical Profile'}</span>
            </button>
          </div>
        </form>
      )}

      {/* SECTION 3: FAMILY & DEPENDANTS */}
      {activeSection === 'dependants' && (
        <div className="space-y-4 max-w-3xl">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900 text-sm">
              Registered Family Members &amp; Dependants
            </h3>
            <button
              type="button"
              onClick={() => setShowAddDependantModal(true)}
              className="py-2 px-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Dependant</span>
            </button>
          </div>

          <div className="space-y-3">
            {dependants.length === 0 ? (
              <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center text-xs text-slate-500">
                No dependants added yet. You can register children or elderly parents to upload prescriptions and request medicine delivery on their behalf.
              </div>
            ) : (
              dependants.map((dep) => (
                <div
                  key={dep.id}
                  className="p-5 bg-white rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 text-sm">{dep.full_name || dep.name}</span>
                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded">
                        {String(dep.relationship).replace('_', ' ')}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500">
                      DOB: {dep.dob} • Gender: {dep.gender}
                    </div>
                    {((dep.allergies?.length || 0) > 0) && (
                      <div className="text-xs text-rose-700 font-medium">
                        Allergies: {dep.allergies?.join(', ')}
                      </div>
                    )}
                  </div>

                  <span className="text-[11px] text-slate-400 font-mono">
                    ID: {dep.id}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* SECTION 4: PRIVACY, CONSENTS & DATA SUBJECT RIGHTS (KENYA ODPC) */}
      {activeSection === 'privacy' && (
        <div className="space-y-6 max-w-4xl">
          {/* Consent Records & Marketing Opt-Out */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Consent History &amp; Communication Preferences</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Review your recorded Terms, Privacy, Health Data, and Marketing consents under Kenya Data Protection Act, 2019.
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await api.withdrawConsent({
                      policy_type: 'marketing_communications',
                      reason: 'Customer opted out via Privacy & Consents portal',
                    });
                    setFeedback({
                      type: 'success',
                      message: 'Optional marketing consent withdrawn. Promotional updates have been disabled.',
                    });
                    await loadPrivacyData();
                  } catch (err: any) {
                    setFeedback({ type: 'error', message: err.message || 'Failed to withdraw consent' });
                  }
                }}
                className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-xl text-xs font-bold cursor-pointer self-start sm:self-auto"
              >
                Withdraw Marketing Consent
              </button>
            </div>

            {consents.length === 0 ? (
              <p className="text-xs text-slate-500">No consent events recorded for this account yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
                    <tr>
                      <th className="px-3 py-2">Policy / Purpose</th>
                      <th className="px-3 py-2">Version</th>
                      <th className="px-3 py-2">Source</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {consents.map((c) => (
                      <tr key={c.id}>
                        <td className="px-3 py-2">
                          <div className="font-semibold text-slate-900 capitalize">
                            {c.policy_type.replace(/_/g, ' ')}
                          </div>
                          <div className="text-[10px] text-slate-500">{c.consent_purpose}</div>
                        </td>
                        <td className="px-3 py-2 font-mono">v{c.policy_version}</td>
                        <td className="px-3 py-2 capitalize">{c.source}</td>
                        <td className="px-3 py-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              c.consent_status === 'granted'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {c.consent_status}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-[11px] text-slate-500">
                          {new Date(c.withdrawn_at || c.accepted_at).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Submit Data Subject Rights Request */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div>
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Lock className="w-4 h-4 text-sky-600" />
                <span>Exercise Your Data Subject Rights (ODPC)</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Submit formal requests for data access, correction, erasure, consent withdrawal, restriction, portability, or privacy complaints. Note: Pharmacy/clinical dispensing records may be subject to statutory healthcare retention requirements.
              </p>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (dsrDetails.trim().length < 5) return;
                setIsSubmittingDsr(true);
                try {
                  await api.submitPrivacyRequest({
                    request_type: dsrType,
                    details: dsrDetails.trim(),
                  });
                  setDsrDetails('');
                  setFeedback({
                    type: 'success',
                    message: 'Privacy & Data Subject Rights request submitted. Klinik DPO & SuperAdmin will verify and respond.',
                  });
                  await loadPrivacyData();
                } catch (err: any) {
                  setFeedback({ type: 'error', message: err.message || 'Failed to submit privacy request' });
                } finally {
                  setIsSubmittingDsr(false);
                }
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Right / Request Type *</label>
                <select
                  value={dsrType}
                  onChange={(e) => setDsrType(e.target.value as PrivacyRequestType)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                >
                  <option value="access_data">Request Access to My Personal &amp; Health Data</option>
                  <option value="correct_data">Request Correction of Inaccurate Data</option>
                  <option value="delete_data">Request Account / Data Deletion</option>
                  <option value="withdraw_consent">Withdraw Non-Essential Processing Consent</option>
                  <option value="restrict_processing">Request Restriction of Processing</option>
                  <option value="data_portability">Request Portable Export of My Records</option>
                  <option value="privacy_complaint">Lodge a Privacy / Data Protection Complaint</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Request Details *</label>
                <textarea
                  rows={3}
                  required
                  value={dsrDetails}
                  onChange={(e) => setDsrDetails(e.target.value)}
                  placeholder="Specify the records, corrections, or complaint details..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={isSubmittingDsr || dsrDetails.trim().length < 5}
                className="px-4 py-2 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-bold rounded-xl cursor-pointer"
              >
                {isSubmittingDsr ? 'Submitting...' : 'Submit Privacy Request'}
              </button>
            </form>

            {privacyRequests.length > 0 && (
              <div className="pt-4 border-t border-slate-100 space-y-2.5">
                <h4 className="text-xs font-bold text-slate-700 uppercase">My Submitted Privacy Requests</h4>
                {privacyRequests.map((req) => (
                  <div key={req.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-bold text-slate-900">
                        {req.request_code} · {req.request_type.replace(/_/g, ' ')}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-900 text-[10px] font-bold uppercase">
                        {req.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-slate-700">{req.details}</p>
                    {req.lawful_retention_basis && (
                      <div className="p-2 rounded bg-amber-50 border border-amber-200 text-[11px] text-amber-950">
                        <strong>Statutory Retention Basis:</strong> {req.lawful_retention_basis}
                      </div>
                    )}
                    {req.response_summary && (
                      <div className="p-2 rounded bg-white border border-slate-200 text-[11px] text-slate-700">
                        <strong>Compliance Response:</strong> {req.response_summary}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ADD DEPENDANT MODAL */}
      {showAddDependantModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-in fade-in">
            <h3 className="font-bold text-slate-900 text-sm pb-2 border-b border-slate-100 flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-600" />
              Add Family Member / Dependant
            </h3>

            <form onSubmit={handleSaveDependant} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Legal Name</label>
                <input
                  type="text"
                  value={depName}
                  onChange={(e) => setDepName(e.target.value)}
                  placeholder="e.g. Brian Mwangi"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Relationship</label>
                  <select
                    value={depRel}
                    onChange={(e) => setDepRel(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                  >
                    <option value="child">Child / Minor</option>
                    <option value="spouse">Spouse / Partner</option>
                    <option value="elderly_parent">Elderly Parent</option>
                    <option value="other">Other Dependant</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Date of Birth</label>
                  <input
                    type="date"
                    value={depDob}
                    onChange={(e) => setDepDob(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Known Allergies (Comma separated)</label>
                <input
                  type="text"
                  value={depAllergies}
                  onChange={(e) => setDepAllergies(e.target.value)}
                  placeholder="e.g. Amoxicillin, Dairy"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Chronic Conditions (Comma separated)</label>
                <input
                  type="text"
                  value={depChronic}
                  onChange={(e) => setDepChronic(e.target.value)}
                  placeholder="e.g. Asthma"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <label className="flex items-start gap-2 text-xs text-slate-600 pt-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={depConsent}
                  onChange={(e) => setDepConsent(e.target.checked)}
                  className="w-4 h-4 rounded text-emerald-600 mt-0.5"
                  required
                />
                <span>
                  I confirm I am the legal guardian/caregiver authorized to manage prescriptions and healthcare on behalf of this dependant under Kenya ODPC regulations.
                </span>
              </label>

              <div className="pt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddDependantModal(false)}
                  className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs"
                >
                  Save Dependant
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
