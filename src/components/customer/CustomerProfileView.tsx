import React, { useState, useEffect, useRef } from 'react';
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
import {
  supabase,
  hydrateSupabaseFromServerConfig,
  splitFullName,
} from '../../services/supabaseClient';
import { PatientPrivacyRightsCentre } from './PatientPrivacyRightsCentre';
import {
  useCreateForm,
  emitAppToast,
  sanitizeFriendlyErrorMessage,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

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
  const [county, setCounty] = useState(customer?.county || '');
  const [town, setTown] = useState(customer?.town || '');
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
  const [isLoadingProfile, setIsLoadingProfile] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const availableProfileColumnsRef = useRef<Set<string> | null>(null);

  const profileForm = useCreateForm<'fullName' | 'phone' | 'email' | 'emergencyPhone'>();
  const dependantForm = useCreateForm<'depName' | 'depConsent'>();

  // Privacy, Consents & DSR State
  const [consents, setConsents] = useState<UserConsentRecord[]>([]);
  const [privacyRequests, setPrivacyRequests] = useState<PrivacyRequest[]>([]);
  const [dsrType, setDsrType] = useState<PrivacyRequestType>('access_data');
  const [dsrDetails, setDsrDetails] = useState('');
  const [isSubmittingDsr, setIsSubmittingDsr] = useState(false);

  const normalizeGenderValue = (val?: string | null): 'male' | 'female' | 'other' => {
    const lower = String(val || '').trim().toLowerCase();
    if (lower === 'female') return 'female';
    if (lower === 'other' || lower === 'prefer not to say') return 'other';
    return 'male';
  };

  const applyProfileRowToForm = (row: Record<string, any>, fallbackProfile?: CustomerProfile | null) => {
    const combinedName =
      [row.first_name, row.last_name].filter(Boolean).join(' ').trim() ||
      String(row.full_name || row.name || '').trim() ||
      fallbackProfile?.full_name ||
      fallbackProfile?.name ||
      currentUser.name ||
      '';
    const rawDob = row.date_of_birth ?? row.dob ?? fallbackProfile?.dob ?? '1990-01-01';
    const cleanDob = typeof rawDob === 'string' && rawDob.length >= 10 ? rawDob.slice(0, 10) : '1990-01-01';
    const cleanGender = normalizeGenderValue(row.gender ?? fallbackProfile?.gender);
    const cleanTown = String(row.town ?? row.town_estate ?? fallbackProfile?.town ?? fallbackProfile?.town_estate ?? '');
    const cleanCounty = String(row.county ?? fallbackProfile?.county ?? '');
    const cleanPhone = String(row.phone ?? fallbackProfile?.phone ?? currentUser.phone ?? '');
    const cleanEmail = String(row.email ?? fallbackProfile?.email ?? currentUser.email ?? '');
    const cleanNationalId = String(row.national_id ?? fallbackProfile?.national_id ?? '');
    const cleanEmergencyName = String(
      row.emergency_contact_name ?? fallbackProfile?.emergency_contact_name ?? fallbackProfile?.emergency_contact?.name ?? ''
    );
    const cleanEmergencyPhone = String(
      row.emergency_contact_phone ?? fallbackProfile?.emergency_contact_phone ?? fallbackProfile?.emergency_contact?.phone ?? ''
    );

    setFullName(combinedName);
    setPhone(cleanPhone);
    setEmail(cleanEmail);
    setDob(cleanDob);
    setGender(cleanGender);
    setCounty(cleanCounty);
    setTown(cleanTown);
    setNationalId(cleanNationalId);
    setEmergencyName(cleanEmergencyName);
    setEmergencyPhone(cleanEmergencyPhone);
    if (fallbackProfile?.physical_address !== undefined || fallbackProfile?.address !== undefined) {
      setPhysicalAddress(fallbackProfile.physical_address || fallbackProfile.address || '');
    }
    if (Array.isArray(fallbackProfile?.allergies)) setAllergies(fallbackProfile.allergies);
    if (Array.isArray(fallbackProfile?.chronic_conditions)) setChronicConditions(fallbackProfile.chronic_conditions);
    if (fallbackProfile?.preferred_pharmacy_id !== undefined) {
      setPreferredPharmacyId(fallbackProfile.preferred_pharmacy_id || '');
    }
    if (fallbackProfile?.insurance_provider !== undefined) setInsuranceProvider(fallbackProfile.insurance_provider || '');
    if (fallbackProfile?.insurance_number !== undefined) setInsuranceNumber(fallbackProfile.insurance_number || '');
    if (fallbackProfile?.sha_number !== undefined) setShaNumber(fallbackProfile.sha_number || '');
  };

  useEffect(() => {
    if (customer) {
      applyProfileRowToForm(customer as any, customer);
    }
  }, [
    customer?.id,
    customer?.phone,
    customer?.full_name,
    customer?.dob,
    customer?.county,
    customer?.town,
    customer?.national_id,
    customer?.emergency_contact_name,
    customer?.emergency_contact_phone,
  ]);

  useEffect(() => {
    void loadProfileFromPublicProfiles();
    void loadDependants();
    void loadPrivacyData(false);
  }, [currentUser.id]);

  const loadProfileFromPublicProfiles = async () => {
    setIsLoadingProfile(true);
    try {
      const sbStatus = await hydrateSupabaseFromServerConfig();
      if (sbStatus.configured && supabase) {
        const { data: sessionData } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
        let authUid = sessionData?.session?.user?.id;
        if (!authUid) {
          const { data: authData } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
          authUid = authData?.user?.id;
        }
        const targetId = authUid || (/^[0-9a-f-]{36}$/i.test(currentUser.id) ? currentUser.id : '');
        if (!targetId) {
          setFeedback({
            type: 'error',
            message: 'Unable to determine authenticated user (auth.uid()). Please sign in again.',
          });
          return;
        }

        const { data: row, error: rowErr } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', targetId)
          .single();

        if (rowErr) {
          console.error('[CustomerProfile] public.profiles SELECT error:', rowErr.message);
          setFeedback({ type: 'error', message: rowErr.message });
          return;
        }

        if (row) {
          availableProfileColumnsRef.current = new Set(Object.keys(row));
          applyProfileRowToForm(row, customer);
          const combinedName =
            [row.first_name, row.last_name].filter(Boolean).join(' ').trim() ||
            String(row.full_name || '').trim() ||
            currentUser.name;
          const rawDob = row.date_of_birth ?? row.dob ?? customer?.dob ?? '1990-01-01';
          const mappedProfile: CustomerProfile = {
            ...(customer || ({} as CustomerProfile)),
            id: String(row.id),
            user_id: String(row.id),
            name: combinedName,
            full_name: combinedName,
            phone: row.phone ?? '',
            email: row.email ?? currentUser.email ?? '',
            dob: typeof rawDob === 'string' && rawDob.length >= 10 ? rawDob.slice(0, 10) : '1990-01-01',
            gender: normalizeGenderValue(row.gender),
            national_id: row.national_id ?? customer?.national_id,
            county: row.county ?? '',
            town: row.town ?? '',
            town_estate: row.town ?? '',
            emergency_contact_name: row.emergency_contact_name ?? customer?.emergency_contact_name,
            emergency_contact_phone: row.emergency_contact_phone ?? customer?.emergency_contact_phone,
            emergency_contact: {
              name: row.emergency_contact_name ?? customer?.emergency_contact?.name ?? '',
              phone: row.emergency_contact_phone ?? customer?.emergency_contact?.phone ?? '',
              relationship: customer?.emergency_contact?.relationship ?? '',
            },
            allergies: customer?.allergies || [],
            existing_conditions: customer?.existing_conditions || [],
            chronic_conditions: customer?.chronic_conditions || [],
            current_medications: customer?.current_medications || [],
            medical_history: customer?.medical_history || '',
            created_at: row.created_at || customer?.created_at || new Date().toISOString(),
            updated_at: row.updated_at || customer?.updated_at || new Date().toISOString(),
          };
          onProfileUpdated(mappedProfile);
          return;
        }
      }

      // Only when Supabase is not configured (offline/test mode), query server endpoint
      const res = await api.getCustomerProfile(currentUser.id).catch((err: any) => {
        if (err?.message) {
          setFeedback({ type: 'error', message: err.message });
        }
        return null;
      });
      if (res?.profile) {
        applyProfileRowToForm((res as any).supabase_profile || res.profile, res.profile);
        onProfileUpdated(res.profile);
      }
    } finally {
      setIsLoadingProfile(false);
    }
  };

  const loadDependants = async () => {
    try {
      const deps = await api.getCustomerDependants(currentUser.id);
      setDependants(deps);
    } catch (err) {
      console.error('Failed to load dependants:', err);
    }
  };

  const loadPrivacyData = async (surfaceError = true) => {
    try {
      const [c, p] = await Promise.all([
        api.getMyConsents(),
        api.getMyPrivacyRequests(),
      ]);
      setConsents(c);
      setPrivacyRequests(p);
    } catch (err) {
      console.error('Failed to load privacy records:', err);
      if (surfaceError) {
        setFeedback({
          type: 'error',
          message: 'Unable to connect to AfyaConnect services. Please check your connection and try again.',
        });
      }
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const isValid = profileForm.validateFields([
      { field: 'fullName', value: fullName, required: true },
      { field: 'phone', value: phone, required: true, type: 'phone' },
      { field: 'email', value: email, type: 'email' },
      { field: 'emergencyPhone', value: emergencyPhone, type: 'phone' },
    ]);
    if (!isValid) return;

    setFeedback(null);
    await profileForm.runSubmit(async () => {
      const sbStatus = await hydrateSupabaseFromServerConfig();
      if (!sbStatus.configured || !supabase) {
        throw new Error('Supabase is not configured. Profile changes must be saved to public.profiles.');
      }

      const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
      let authUid = sessionData?.session?.user?.id;
      if (!authUid) {
        const { data: authData, error: userErr } = await supabase.auth.getUser();
        authUid = authData?.user?.id;
        if (!authUid && userErr) {
          throw new Error(userErr.message);
        }
      }
      if (!authUid) {
        throw new Error(sessionErr?.message || 'No active Supabase Auth session (auth.uid()). Please sign in again.');
      }

      // Discover actual columns on public.profiles so we never send non-existent columns
      if (!availableProfileColumnsRef.current) {
        const { data: probeRow, error: probeErr } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', authUid)
          .single();
        if (probeErr) {
          throw new Error(probeErr.message);
        }
        if (probeRow) {
          availableProfileColumnsRef.current = new Set(Object.keys(probeRow));
        }
      }

      const { first_name, last_name } = splitFullName(fullName.trim());
      const trimmedPhone = phone.trim();
      const trimmedEmail = email.trim();
      const trimmedCounty = county.trim();
      const trimmedTown = town.trim();
      const trimmedNationalId = nationalId.trim();
      const trimmedEmergencyName = emergencyName.trim();
      const trimmedEmergencyPhone = emergencyPhone.trim();

      const candidateUpdates: Record<string, any> = {
        phone: trimmedPhone,
        first_name,
        last_name,
        date_of_birth: dob || null,
        gender,
        national_id: trimmedNationalId || null,
        county: trimmedCounty,
        town: trimmedTown,
        emergency_contact_name: trimmedEmergencyName || null,
        emergency_contact_phone: trimmedEmergencyPhone || null,
      };

      const existingCols = availableProfileColumnsRef.current;
      const updatePayload: Record<string, any> = {};
      const missingSchemaCols: string[] = [];

      for (const [col, val] of Object.entries(candidateUpdates)) {
        if (!existingCols || existingCols.has(col)) {
          updatePayload[col] = val;
        } else {
          // Track skipped columns when the user populated a value for them
          const hasNonEmptyInput =
            col === 'county' || col === 'town' || col === 'national_id' || col === 'emergency_contact_name' || col === 'emergency_contact_phone'
              ? Boolean(val)
              : false;
          if (hasNonEmptyInput) {
            missingSchemaCols.push(col);
          }
        }
      }

      if (Object.keys(updatePayload).length === 0) {
        throw new Error('No updatable columns found on public.profiles.');
      }

      let updatedRow: Record<string, any> | null = null;
      let supaErr: any = null;
      const workingPayload: Record<string, any> = { ...updatePayload };

      for (let attempt = 0; attempt < 10; attempt++) {
        const res = await supabase
          .from('profiles')
          .update(workingPayload)
          .eq('id', authUid)
          .select('*')
          .single();

        updatedRow = res.data;
        supaErr = res.error;

        if (!supaErr) break;

        // If PostgREST schema cache reports a missing optional column, strip it and retry
        const missingMatch = /Could not find the '([^']+)' column of 'profiles'/i.exec(supaErr.message || '');
        if (missingMatch && missingMatch[1] && missingMatch[1] !== 'phone' && missingMatch[1] in workingPayload) {
          const missingCol = missingMatch[1];
          delete workingPayload[missingCol];
          availableProfileColumnsRef.current?.delete(missingCol);
          if (!missingSchemaCols.includes(missingCol)) {
            missingSchemaCols.push(missingCol);
          }
          if (Object.keys(workingPayload).length === 0) break;
          continue;
        }
        break;
      }

      console.log('[CustomerProfile] public.profiles update:', {
        authUid,
        updatedCols: Object.keys(workingPayload),
        skippedMissingCols: missingSchemaCols,
        phone: updatedRow?.phone,
        error: supaErr?.message || null,
      });

      if (supaErr) {
        throw new Error(supaErr.message);
      }
      if (!updatedRow) {
        throw new Error('No row updated in public.profiles. Check RLS UPDATE policy for auth.uid().');
      }

      availableProfileColumnsRef.current = new Set(Object.keys(updatedRow));

      const savedFullName =
        [updatedRow.first_name, updatedRow.last_name].filter(Boolean).join(' ').trim() ||
        fullName.trim();
      const savedDobRaw = updatedRow.date_of_birth ?? dob ?? '1990-01-01';
      const savedDob = typeof savedDobRaw === 'string' && savedDobRaw.length >= 10 ? savedDobRaw.slice(0, 10) : dob;

      const updated: CustomerProfile = {
        ...(customer || ({} as CustomerProfile)),
        id: String(updatedRow.id),
        user_id: String(updatedRow.id),
        name: savedFullName,
        full_name: savedFullName,
        phone: updatedRow.phone ?? trimmedPhone,
        email: updatedRow.email ?? trimmedEmail,
        dob: savedDob,
        gender: normalizeGenderValue(updatedRow.gender ?? gender),
        national_id: (updatedRow.national_id ?? trimmedNationalId) || undefined,
        county: updatedRow.county ?? trimmedCounty,
        town: updatedRow.town ?? trimmedTown,
        town_estate: updatedRow.town ?? trimmedTown,
        physical_address: physicalAddress.trim(),
        emergency_contact_name: updatedRow.emergency_contact_name ?? trimmedEmergencyName,
        emergency_contact_phone: updatedRow.emergency_contact_phone ?? trimmedEmergencyPhone,
        emergency_contact: {
          name: updatedRow.emergency_contact_name ?? trimmedEmergencyName,
          phone: updatedRow.emergency_contact_phone ?? trimmedEmergencyPhone,
          relationship: customer?.emergency_contact?.relationship ?? '',
        },
        allergies,
        existing_conditions: customer?.existing_conditions || [],
        chronic_conditions: chronicConditions,
        current_medications: customer?.current_medications || [],
        medical_history: customer?.medical_history || '',
        preferred_pharmacy_id: preferredPharmacyId || undefined,
        insurance_provider: insuranceProvider.trim() || undefined,
        insurance_number: insuranceNumber.trim() || undefined,
        sha_number: shaNumber.trim() || undefined,
        created_at: updatedRow.created_at || customer?.created_at || new Date().toISOString(),
        updated_at: updatedRow.updated_at || new Date().toISOString(),
      };

      applyProfileRowToForm(updatedRow, updated);
      onProfileUpdated(updated);
      const savedMsg =
        missingSchemaCols.length > 0
          ? `Profile saved (some optional fields were skipped)`
          : 'Profile saved successfully';
      emitAppToast(savedMsg, 'success');
      setFeedback({ type: 'success', message: savedMsg });
      setTimeout(() => setFeedback(null), 5000);
    });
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
    const isValid = dependantForm.validateFields([
      { field: 'depName', value: depName, required: true },
      {
        field: 'depConsent',
        value: depConsent ? 'yes' : '',
        required: true,
        requiredMessage: 'Please confirm legal guardian/caregiver authorization to proceed.',
      },
    ]);
    if (!isValid) return;

    await dependantForm.runSubmit(async () => {
      const cleanName = depName.trim();
      const newDep = await api.addCustomerDependant({
        customer_id: currentUser.id,
        full_name: cleanName,
        relationship: depRel,
        dob: depDob,
        gender: depGender,
        allergies: depAllergies ? depAllergies.split(',').map((s) => s.trim()).filter(Boolean) : [],
        chronic_conditions: depChronic ? depChronic.split(',').map((s) => s.trim()).filter(Boolean) : [],
        guardian_consent: depConsent,
      });

      setDependants((prev) => [...prev, newDep]);
      setShowAddDependantModal(false);
      setDepName('');
      setDepAllergies('');
      setDepChronic('');
      dependantForm.resetFormState();
      emitAppToast(`Dependant ${cleanName} created successfully`, 'success');
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <User className="w-5 h-5 text-emerald-600" />
            My Customer Profile &amp; Family Care
            {isLoadingProfile && (
              <span className="text-xs font-medium text-emerald-700 ml-2">Loading profile...</span>
            )}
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
        <form ref={profileForm.formRef} noValidate onSubmit={handleSaveProfile} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4 max-w-3xl">
          <h3 className="font-bold text-slate-900 text-sm pb-2 border-b border-slate-100">
            Personal &amp; Contact Details
          </h3>
          <FormBannerError message={profileForm.fieldErrors.form} />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Legal Name</label>
              <input
                type="text"
                name="fullName"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  profileForm.clearFieldError('fullName');
                }}
                className={getInputErrorClass(profileForm.fieldErrors.fullName, 'w-full px-3 py-2 border rounded-lg text-xs focus:outline-none', 'border-slate-300 bg-white')}
              />
              <FormFieldError message={profileForm.fieldErrors.fullName} />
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
                name="phone"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  profileForm.clearFieldError('phone');
                }}
                className={getInputErrorClass(profileForm.fieldErrors.phone, 'w-full px-3 py-2 border rounded-lg text-xs font-mono focus:outline-none', 'border-slate-300 bg-white')}
              />
              <FormFieldError message={profileForm.fieldErrors.phone} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
              <input
                type="email"
                name="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  profileForm.clearFieldError('email');
                }}
                className={getInputErrorClass(profileForm.fieldErrors.email, 'w-full px-3 py-2 border rounded-lg text-xs focus:outline-none', 'border-slate-300 bg-white')}
              />
              <FormFieldError message={profileForm.fieldErrors.email} />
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
                  name="emergencyPhone"
                  value={emergencyPhone}
                  onChange={(e) => {
                    setEmergencyPhone(e.target.value);
                    profileForm.clearFieldError('emergencyPhone');
                  }}
                  placeholder="+254 700 000 000"
                  className={getInputErrorClass(profileForm.fieldErrors.emergencyPhone, 'w-full px-3 py-2 border rounded-lg text-xs font-mono focus:outline-none', 'border-slate-300 bg-white')}
                />
                <FormFieldError message={profileForm.fieldErrors.emergencyPhone} />
              </div>
            </div>
          </div>

          <div className="pt-4 flex justify-start [&>div]:items-start">
            <FormSubmitButton
              isSubmitting={profileForm.isSubmitting}
              isSlow={profileForm.isSlow}
              label="Save Personal Details"
              loadingLabel="Saving..."
              icon={<Save className="w-4 h-4" />}
              className="py-2.5 px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-xs"
            />
          </div>
        </form>
      )}

      {/* SECTION 2: CLINICAL & INSURANCE */}
      {activeSection === 'clinical' && (
        <form noValidate onSubmit={handleSaveProfile} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5 max-w-3xl">
          <h3 className="font-bold text-slate-900 text-sm pb-2 border-b border-slate-100">
            Clinical Alerts &amp; Healthcare Insurance
          </h3>
          <FormBannerError message={profileForm.fieldErrors.form} />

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

          <div className="pt-4 flex justify-start [&>div]:items-start">
            <FormSubmitButton
              isSubmitting={profileForm.isSubmitting}
              isSlow={profileForm.isSlow}
              label="Save Clinical Profile"
              loadingLabel="Saving..."
              icon={<Save className="w-4 h-4" />}
              className="py-2.5 px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-xs"
            />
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
              onClick={() => {
                dependantForm.resetFormState();
                setShowAddDependantModal(true);
              }}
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
        <PatientPrivacyRightsCentre
          currentUser={currentUser}
          consents={consents}
          privacyRequests={privacyRequests}
          onRefresh={loadPrivacyData}
          onFeedback={setFeedback}
        />
      )}

      {/* ADD DEPENDANT MODAL */}
      {showAddDependantModal && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-950/80 backdrop-blur-sm items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-6 space-y-4 shadow-2xl animate-in fade-in rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <h3 className="font-bold text-slate-900 text-sm pb-2 border-b border-slate-100 flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-600" />
              Add Family Member / Dependant
            </h3>

            <form ref={dependantForm.formRef} noValidate onSubmit={handleSaveDependant} className="space-y-3.5">
              <FormBannerError message={dependantForm.fieldErrors.form} />
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Legal Name</label>
                <input
                  type="text"
                  name="depName"
                  value={depName}
                  onChange={(e) => {
                    setDepName(e.target.value);
                    dependantForm.clearFieldError('depName');
                  }}
                  placeholder="e.g. Brian Mwangi"
                  className={getInputErrorClass(dependantForm.fieldErrors.depName, 'w-full px-3 py-2 border rounded-lg text-xs focus:outline-none', 'border-slate-300 bg-white')}
                />
                <FormFieldError message={dependantForm.fieldErrors.depName} />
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

              <div>
                <label className="flex items-start gap-2 text-xs text-slate-600 pt-2 cursor-pointer">
                  <input
                    type="checkbox"
                    name="depConsent"
                    checked={depConsent}
                    onChange={(e) => {
                      setDepConsent(e.target.checked);
                      dependantForm.clearFieldError('depConsent');
                    }}
                    className="w-4 h-4 rounded text-emerald-600 mt-0.5"
                  />
                  <span>
                    I confirm I am the legal guardian/caregiver authorized to manage prescriptions and healthcare on behalf of this dependant under Kenya ODPC regulations.
                  </span>
                </label>
                <FormFieldError message={dependantForm.fieldErrors.depConsent} />
              </div>

              <div className="pt-3 flex gap-2">
                <button
                  type="button"
                  disabled={dependantForm.isSubmitting}
                  onClick={() => setShowAddDependantModal(false)}
                  className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg text-xs cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <div className="flex-1 [&>div]:items-stretch">
                  <FormSubmitButton
                    isSubmitting={dependantForm.isSubmitting}
                    isSlow={dependantForm.isSlow}
                    label="Save Dependant"
                    loadingLabel="Saving..."
                    className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs"
                  />
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
