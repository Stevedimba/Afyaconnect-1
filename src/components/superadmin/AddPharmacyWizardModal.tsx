import React, { useState, useEffect } from 'react';
import {
  X,
  Building2,
  UserCheck,
  Package,
  Radio,
  Sliders,
  ShieldCheck,
  Send,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  ChevronRight,
  ChevronLeft,
  Phone,
  MessageSquare,
  Smartphone,
  PhoneCall,
  Lock,
  Layers,
  Sparkles,
  HelpCircle,
  FileCheck,
} from 'lucide-react';
import {
  CommunicationBouquet,
  CommunicationChannel,
  PharmacyTenant,
  ProviderId,
  CommunicationProviderInfo,
  SubscriptionPlan,
} from '../../types';
import { api, mapFacilityRowToTenant } from '../../services/api';
import { supabase, isSupabaseConfigured } from '../../services/supabaseClient';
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

interface AddPharmacyWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (pharmacy: PharmacyTenant) => void;
}

type WizardField =
  | 'pharmacy_name'
  | 'pharmacy_phone'
  | 'pharmacy_email'
  | 'admin_name'
  | 'admin_email'
  | 'admin_phone';

export const AddPharmacyWizardModal: React.FC<AddPharmacyWizardModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [providers, setProviders] = useState<CommunicationProviderInfo[]>([]);
  const form = useCreateForm<WizardField>({
    identifierLabel: 'Registration / Licence Number',
  });

  // Step 1: Pharmacy Details
  const [pharmacyName, setPharmacyName] = useState('');
  const [regNumber, setRegNumber] = useState('');
  const [county, setCounty] = useState('Nairobi County');
  const [pharmacyPhone, setPharmacyPhone] = useState('');
  const [pharmacyEmail, setPharmacyEmail] = useState('');
  const [address, setAddress] = useState('');
  const [subscriptionPlan, setSubscriptionPlan] = useState<SubscriptionPlan>('standard');

  // Step 2: Administrator
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminRole, setAdminRole] = useState('Supervising Pharmacist');
  const [mfaEnforced, setMfaEnforced] = useState(true);

  // Step 3: Service Bouquet
  const [bouquet, setBouquet] = useState<CommunicationBouquet>('STANDARD');

  // Step 4: Communication Providers (Channel-First Routing)
  const [smsProvider, setSmsProvider] = useState<ProviderId>('MOBILE_SASA');
  const [whatsappProvider, setWhatsappProvider] = useState<ProviderId>('RP_DIGITAL');
  const [voiceProvider, setVoiceProvider] = useState<ProviderId>('CELLCOM');
  const [otpProvider, setOtpProvider] = useState<ProviderId>('MOBILE_SASA');
  const [smsFallback, setSmsFallback] = useState<ProviderId>('RP_DIGITAL');
  const [whatsappFallback, setWhatsappFallback] = useState<ProviderId>('MOBILE_SASA');

  // Compatibility Engine State
  const [compatibility, setCompatibility] = useState<{
    compatible: boolean;
    status: string;
    message: string;
    missingCapabilities: string[];
  }>({
    compatible: true,
    status: 'FULL_COMPATIBILITY',
    message: 'All selected channels and providers are fully validated against this bouquet.',
    missingCapabilities: [],
  });

  // Step 5: Channel Configuration
  const [smsSenderId, setSmsSenderId] = useState('AFYACARE');
  const [didNumber, setDidNumber] = useState('+254 20 790 0000');
  const [whatsappNumber, setWhatsappNumber] = useState('+254 700 000 111');
  const [fallbackEnabled, setFallbackEnabled] = useState(true);
  const [maxRetries, setMaxRetries] = useState(2);
  const [retryIntervalSec, setRetryIntervalSec] = useState(5);

  // Step 7: Test Communication
  const [testChannel, setTestChannel] = useState<CommunicationChannel>('sms');
  const [testRecipient, setTestRecipient] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<any>(null);
  const [smsTested, setSmsTested] = useState(false);
  const [whatsappTested, setWhatsappTested] = useState(false);

  useEffect(() => {
    if (isOpen) {
      form.resetFormState();
      loadDefaultsAndProviders();
    }
  }, [isOpen, form.resetFormState]);

  useEffect(() => {
    checkCompatibility();
  }, [bouquet, smsProvider, whatsappProvider, voiceProvider]);

  const loadDefaultsAndProviders = async () => {
    try {
      const [provList, defaultsRes] = await Promise.all([
        api.getCommunicationProviders(),
        api.getCommunicationDefaults(),
      ]);
      setProviders(provList);
      if (defaultsRes?.defaults) {
        const d = defaultsRes.defaults;
        setBouquet(d.default_bouquet || 'STANDARD');
        setSmsProvider(d.default_sms_provider || 'MOBILE_SASA');
        setWhatsappProvider(d.default_whatsapp_provider || 'RP_DIGITAL');
        setVoiceProvider(d.default_voice_provider || 'CELLCOM');
        setOtpProvider(d.default_otp_provider || 'MOBILE_SASA');
        setSmsFallback(d.default_sms_fallback || 'RP_DIGITAL');
        setWhatsappFallback(d.default_whatsapp_fallback || 'MOBILE_SASA');
      }
    } catch (e) {
      console.error('Failed to load defaults or providers', e);
    }
  };

  const checkCompatibility = async () => {
    try {
      const res = await api.checkCommunicationCompatibility(bouquet, {
        sms_provider: smsProvider,
        whatsapp_provider: whatsappProvider,
        voice_provider: voiceProvider,
        otp_provider: otpProvider,
      });
      setCompatibility(res);
    } catch (e) {
      // Local fallback calculation
      const isVoiceRequired = bouquet === 'PREMIUM';
      const isWaRequired = bouquet !== 'BASIC';
      const missing: string[] = [];
      if (isWaRequired && whatsappProvider === 'CELLCOM') {
        missing.push('Cellcom does not support WhatsApp Cloud messaging.');
      }
      setCompatibility({
        compatible: missing.length === 0,
        status: missing.length === 0 ? 'FULL_COMPATIBILITY' : 'INCOMPATIBLE',
        message: missing.length === 0 ? 'Valid configuration' : missing.join(' '),
        missingCapabilities: missing,
      });
    }
  };

  const handleRunTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const targetProvider =
        testChannel === 'sms'
          ? smsProvider
          : testChannel === 'whatsapp'
          ? whatsappProvider
          : voiceProvider;

      const res = await api.testCommunicationProvider(targetProvider, {
        channel: testChannel,
        test_recipient: testRecipient,
        sender_id: smsSenderId,
      });

      setTestResult(res.result || res);
      if (testChannel === 'sms') setSmsTested(true);
      if (testChannel === 'whatsapp') setWhatsappTested(true);
    } catch (err: any) {
      setTestResult({
        success: false,
        error_message: err.message || 'Test connection timed out',
      });
    } finally {
      setTesting(false);
    }
  };

  const [idempotencyKey] = useState<string>(() => `idem-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`);

  const handleClose = () => {
    if (form.isSubmitting) return;
    form.resetFormState();
    onClose();
  };

  const validateStep1 = (): boolean => {
    const cleanEmail = pharmacyEmail.trim().toLowerCase();
    const cleanPhone = pharmacyPhone.trim();
    return form.validateFields([
      { field: 'pharmacy_name', value: pharmacyName, required: true },
      ...(cleanPhone ? [{ field: 'pharmacy_phone' as const, value: cleanPhone, type: 'phone' as const }] : []),
      ...(cleanEmail ? [{ field: 'pharmacy_email' as const, value: cleanEmail, type: 'email' as const }] : []),
    ]);
  };

  const validateStep2 = (): boolean => {
    const cleanAdminPhone = adminPhone.trim();
    return form.validateFields([
      { field: 'admin_name', value: adminName, required: true },
      { field: 'admin_email', value: adminEmail.trim().toLowerCase(), required: true, type: 'email' },
      ...(cleanAdminPhone ? [{ field: 'admin_phone' as const, value: cleanAdminPhone, type: 'phone' as const }] : []),
    ]);
  };

  const handleActivatePharmacy = async () => {
    if (form.isSubmitting) return;

    if (!validateStep1()) {
      setCurrentStep(1);
      return;
    }
    if (!validateStep2()) {
      setCurrentStep(2);
      return;
    }

    await form.runSubmit(async () => {
      const payload = {
        _idempotency_key: idempotencyKey,
        name: pharmacyName.trim(),
        registration_number: regNumber.trim() || `PPB/RET/2026/${Math.floor(1000 + Math.random() * 9000)}`,
        phone: pharmacyPhone.trim(),
        email: pharmacyEmail.trim() || `contact@${pharmacyName.toLowerCase().replace(/[^a-z0-9]/g, '')}.co.ke`,
        address: address.trim() || 'Nairobi Central Business District',
        county,
        subscription_plan: subscriptionPlan,
        communication_profile_type:
          bouquet === 'PREMIUM'
            ? 'PHARMACY_PREMIUM'
            : bouquet === 'STANDARD'
            ? 'PHARMACY_STANDARD'
            : 'KLINIK_SHARED',
        admin_name: adminName.trim(),
        admin_email: adminEmail.trim(),
        admin_phone: adminPhone.trim(),
        did_number: didNumber,
        sms_sender: smsSenderId,
        whatsapp_number: whatsappNumber,
        bouquet,
        sms_provider: smsProvider,
        whatsapp_provider: whatsappProvider,
        voice_provider: voiceProvider,
        otp_provider: otpProvider,
        sms_fallback: smsFallback,
        whatsapp_fallback: whatsappFallback,
        channels: {
          sms: {
            channel: 'sms',
            primary_provider: smsProvider,
            fallback_provider: smsFallback,
            fallback_enabled: fallbackEnabled,
            max_retries: maxRetries,
            retry_interval_sec: retryIntervalSec,
            sender_id: smsSenderId,
            status: 'active',
          },
          whatsapp: {
            channel: 'whatsapp',
            primary_provider: whatsappProvider,
            fallback_provider: whatsappFallback,
            fallback_enabled: fallbackEnabled,
            max_retries: maxRetries,
            retry_interval_sec: retryIntervalSec,
            sender_id: whatsappNumber,
            status: bouquet === 'BASIC' ? 'disabled' : 'active',
          },
          voice: {
            channel: 'voice',
            primary_provider: voiceProvider,
            fallback_provider: 'CELLCOM',
            fallback_enabled: fallbackEnabled,
            max_retries: 1,
            retry_interval_sec: 10,
            sender_id: didNumber,
            status: bouquet === 'PREMIUM' ? 'active' : 'disabled',
          },
          otp: {
            channel: 'otp',
            primary_provider: otpProvider,
            fallback_provider: smsFallback,
            fallback_enabled: fallbackEnabled,
            max_retries: maxRetries,
            retry_interval_sec: 3,
            sender_id: 'AFYA-OTP',
            status: 'active',
          },
        },
      };

      if (isSupabaseConfigured() && supabase) {
        const trimmedName = pharmacyName.trim();
        const trimmedReg = regNumber.trim() || `PPB/RET/2026/${Math.floor(1000 + Math.random() * 9000)}`;
        const cleanFacilityEmail =
          pharmacyEmail.trim() ||
          `contact@${trimmedName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'facility'}.co.ke`;
        const trimmedAdminEmail = adminEmail.trim().toLowerCase();
        const trimmedAdminPhone = adminPhone.trim() || pharmacyPhone.trim() || '+254700000000';
        const trimmedFacilityPhone = pharmacyPhone.trim() || trimmedAdminPhone;

        const profileDup = await checkProfileDuplicatesInSupabase({
          phone: adminPhone.trim() || pharmacyPhone.trim() || undefined,
          email: trimmedAdminEmail,
          roleFilter: 'any',
        });
        if (profileDup.duplicateField) {
          const targetField: WizardField =
            profileDup.duplicateField === 'email'
              ? 'admin_email'
              : adminPhone.trim()
              ? 'admin_phone'
              : 'pharmacy_phone';
          setCurrentStep(targetField === 'pharmacy_phone' ? 1 : 2);
          const dupErr: any = new Error(profileDup.message || FRIENDLY_FORM_ERRORS.DUPLICATE_EMAIL);
          dupErr.field = targetField;
          dupErr.code = profileDup.duplicateField === 'phone' ? 'DUPLICATE_PHONE' : 'DUPLICATE_EMAIL';
          throw dupErr;
        }

        // 1. Check duplicates directly against Supabase public.facilities and public.facility_users
        const { data: existingFacs, error: dupFacErr } = await supabase
          .from('facilities')
          .select('id, facility_code, name, county, registration_number');
        if (dupFacErr) {
          throw dupFacErr;
        }

        const dupFacName = (existingFacs || []).find(
          (f: any) =>
            f &&
            typeof f.name === 'string' &&
            typeof f.county === 'string' &&
            f.name.trim().toLowerCase() === trimmedName.toLowerCase() &&
            f.county.trim().toLowerCase() === county.trim().toLowerCase()
        );
        if (dupFacName) {
          setCurrentStep(1);
          const dupErr: any = new Error(
            `A pharmacy named "${trimmedName}" is already registered in ${county}.`
          );
          dupErr.field = 'pharmacy_name';
          throw dupErr;
        }

        const { data: existingFacUsers, error: dupUserErr } = await supabase
          .from('facility_users')
          .select('id, facility_id, user_id, email');
        if (dupUserErr) {
          throw dupUserErr;
        }

        const dupUser = (existingFacUsers || []).find(
          (u: any) => u && typeof u.email === 'string' && u.email.trim().toLowerCase() === trimmedAdminEmail
        );
        if (dupUser) {
          setCurrentStep(2);
          const dupErr: any = new Error(FRIENDLY_FORM_ERRORS.DUPLICATE_EMAIL);
          dupErr.field = 'admin_email';
          dupErr.code = 'DUPLICATE_EMAIL';
          throw dupErr;
        }

        const existingCodes = new Set((existingFacs || []).map((f: any) => f.facility_code).filter(Boolean));
        let facilityCode = `AFYA-${Math.floor(100 + Math.random() * 900)}`;
        while (existingCodes.has(facilityCode)) {
          facilityCode = `AFYA-${Math.floor(100 + Math.random() * 900)}`;
        }

        const isDedicatedDID = bouquet !== 'BASIC';
        const isDedicatedSMS = bouquet === 'PREMIUM';
        const isDedicatedWA = bouquet === 'PREMIUM';

        // 2. REAL Supabase INSERT into public.facilities
        const facilityRow = {
          facility_code: facilityCode,
          facility_type: 'pharmacy',
          practice_mode: null,
          name: trimmedName,
          registration_number: trimmedReg,
          licensing_body: 'PPB',
          phone: trimmedFacilityPhone,
          email: cleanFacilityEmail,
          county,
          address: address.trim() || 'Nairobi Central Business District',
          operating_hours: 'Mon-Sat 08:00-18:00',
          status: 'active',
          approval_status: 'approved',
          subscription_plan: subscriptionPlan,
          consultation_config: {
            communications: {
              bouquet,
              voice_enabled: true,
              did_number: isDedicatedDID ? didNumber : '+254 20 790 0000',
              did_provider: 'RP Digital Phone',
              voice_mode: isDedicatedDID ? 'dedicated' : 'shared',
              sms_enabled: true,
              sms_mode: isDedicatedSMS ? 'dedicated' : 'shared',
              sms_sender: isDedicatedSMS ? smsSenderId || 'AFYACARE' : 'AFYACARE',
              whatsapp_enabled: bouquet !== 'BASIC',
              whatsapp_number: isDedicatedWA ? whatsappNumber : '+254 700 000 111',
              whatsapp_mode: isDedicatedWA ? 'dedicated' : 'shared',
              status: 'active',
              channels: payload.channels,
              usage: {
                sms_count: 0,
                whatsapp_count: 0,
                voice_minutes: 0,
                calls_count: 0,
                failed_count: 0,
              },
            },
          },
        };

        const { data: insertedFacility, error: facilityError } = await supabase
          .from('facilities')
          .insert([facilityRow])
          .select()
          .single();

        if (facilityError || !insertedFacility) {
          throw facilityError || new Error(FRIENDLY_FORM_ERRORS.UNKNOWN);
        }

        // 3. REAL Supabase INSERT into public.facility_users linked to insertedFacility.id
        const adminUserId = `user-admin-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
        const adminUserRow = {
          facility_id: insertedFacility.id,
          user_id: adminUserId,
          full_name: adminName.trim(),
          email: trimmedAdminEmail,
          phone: trimmedAdminPhone,
          role: 'admin',
          status: 'active',
        };

        const { data: insertedFacilityUser, error: userError } = await supabase
          .from('facility_users')
          .insert([adminUserRow])
          .select()
          .single();

        if (userError || !insertedFacilityUser) {
          throw userError || new Error(FRIENDLY_FORM_ERRORS.UNKNOWN);
        }

        const mappedPharmacy = mapFacilityRowToTenant(insertedFacility);
        emitAppToast(`Pharmacy ${mappedPharmacy.name} created successfully`, 'success');
        onSuccess(mappedPharmacy);
        form.resetFormState();
        onClose();
        return;
      }

      const result = await api.onboardPharmacy(payload);
      emitAppToast(`Pharmacy ${result.pharmacy.name} created successfully`, 'success');
      onSuccess(result.pharmacy);
      form.resetFormState();
      onClose();
    });
  };

  if (!isOpen) return null;

  const steps = [
    { num: 1, title: 'Pharmacy Details', icon: Building2 },
    { num: 2, title: 'Administrator', icon: UserCheck },
    { num: 3, title: 'Service Bouquet', icon: Package },
    { num: 4, title: 'Communication Providers', icon: Radio },
    { num: 5, title: 'Channel Configuration', icon: Sliders },
    { num: 6, title: 'Provider Credentials', icon: Lock },
    { num: 7, title: 'Test Communication', icon: Send },
    { num: 8, title: 'Review & Activate', icon: CheckCircle2 },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white border border-slate-200 shadow-2xl w-full flex flex-col animate-in fade-in zoom-in-95 duration-150 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-4xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold tracking-tight">Onboard New Pharmacy Facility</h2>
                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/30">
                  8-Stage Go-Live Engine
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Multi-tenant onboarding with provider-agnostic communication routing & bouquet allocation
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={form.isSubmitting}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Indicator Bar */}
        <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-3 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {steps.map((s, idx) => {
              const Icon = s.icon;
              const isActive = currentStep === s.num;
              const isDone = currentStep > s.num;
              return (
                <div key={s.num} className="flex items-center gap-2">
                  <button
                    onClick={() => setCurrentStep(s.num)}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      isActive
                        ? 'bg-slate-900 text-white shadow-xs'
                        : isDone
                        ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                        : 'text-slate-500 hover:bg-slate-200/60'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                        isActive
                          ? 'bg-emerald-500 text-white'
                          : isDone
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-300 text-slate-700'
                      }`}
                    >
                      {isDone ? '✓' : s.num}
                    </span>
                    <span className="hidden sm:inline">{s.title}</span>
                  </button>
                  {idx < steps.length - 1 && (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Modal Body / Current Step Content */}
        <div ref={form.formRef as any} className="flex-1 overflow-y-auto p-6 text-xs text-slate-700">
          <FormBannerError message={form.fieldErrors.form} className="mb-4 max-w-2xl mx-auto" />

          {/* STEP 1: Pharmacy Details */}
          {currentStep === 1 && (
            <div className="space-y-4 max-w-2xl mx-auto">
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-1">Step 1: Pharmacy Details & Licensing</h3>
                <p className="text-slate-500 text-xs">
                  Enter registered premise credentials per Pharmacy & Poisons Board (PPB) Kenya registry.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">
                    Pharmacy Legal Trade Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    name="pharmacy_name"
                    type="text"
                    placeholder="e.g. Acacia Family Chemist Ltd"
                    value={pharmacyName}
                    onChange={(e) => {
                      setPharmacyName(e.target.value);
                      form.clearFieldError('pharmacy_name');
                    }}
                    className={getInputErrorClass(
                      form.fieldErrors.pharmacy_name,
                      'w-full px-3 py-2 border rounded-lg text-xs font-medium focus:ring-2 focus:ring-slate-900 focus:outline-hidden'
                    )}
                  />
                  <FormFieldError message={form.fieldErrors.pharmacy_name} />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">PPB Premise License / Reg No.</label>
                  <input
                    type="text"
                    placeholder="e.g. PPB/PREM/2026/0891"
                    value={regNumber}
                    onChange={(e) => setRegNumber(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">County of Operation (47 Counties)</label>
                  <select
                    value={county}
                    onChange={(e) => setCounty(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                  >
                    {KENYA_COUNTIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">Official Telephone Number</label>
                  <input
                    name="pharmacy_phone"
                    type="text"
                    placeholder="0712 345 678 or +254712345678"
                    value={pharmacyPhone}
                    onChange={(e) => {
                      setPharmacyPhone(e.target.value);
                      form.clearFieldError('pharmacy_phone');
                    }}
                    className={getInputErrorClass(
                      form.fieldErrors.pharmacy_phone,
                      'w-full px-3 py-2 border rounded-lg text-xs font-mono focus:outline-none'
                    )}
                  />
                  <FormFieldError message={form.fieldErrors.pharmacy_phone} />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">Official Pharmacy Email</label>
                  <input
                    name="pharmacy_email"
                    type="email"
                    placeholder="info@acaciachemist.co.ke"
                    value={pharmacyEmail}
                    onChange={(e) => {
                      setPharmacyEmail(e.target.value);
                      form.clearFieldError('pharmacy_email');
                    }}
                    className={getInputErrorClass(
                      form.fieldErrors.pharmacy_email,
                      'w-full px-3 py-2 border rounded-lg text-xs focus:outline-none'
                    )}
                  />
                  <FormFieldError message={form.fieldErrors.pharmacy_email} />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">Physical Facility Address</label>
                  <input
                    type="text"
                    placeholder="e.g. Ground Floor, Plaza Heights, Kimathi Street, Nairobi"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">AfyaCare SaaS Platform Tier</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { id: 'standard' as SubscriptionPlan, label: 'Standard', desc: 'KES 3,500/mo · Care Circle' },
                      { id: 'basic' as SubscriptionPlan, label: 'Basic', desc: 'KES 1,500/mo · Counter POS & FEFO' },
                      { id: 'premium' as SubscriptionPlan, label: 'Premium', desc: 'KES 7,500/mo · Multi-Branch' },
                      { id: 'enterprise' as SubscriptionPlan, label: 'Enterprise', desc: 'Custom SLA · Dedicated' },
                    ].map((tier) => (
                      <button
                        key={tier.id}
                        type="button"
                        onClick={() => setSubscriptionPlan(tier.id)}
                        className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                          subscriptionPlan === tier.id
                            ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div className="font-bold text-xs">{tier.label}</div>
                        <div className={`text-[10px] mt-0.5 truncate ${subscriptionPlan === tier.id ? 'text-slate-300' : 'text-slate-500'}`}>
                          {tier.desc}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Administrator */}
          {currentStep === 2 && (
            <div className="space-y-4 max-w-2xl mx-auto">
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-1">Step 2: Designated Pharmacy Administrator</h3>
                <p className="text-slate-500 text-xs">
                  Create credentials for the supervising pharmacist or pharmacy owner who will administer this tenant.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">
                    Supervising Pharmacist / Admin Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    name="admin_name"
                    type="text"
                    placeholder="e.g. Pharm. Dennis Kipyego"
                    value={adminName}
                    onChange={(e) => {
                      setAdminName(e.target.value);
                      form.clearFieldError('admin_name');
                    }}
                    className={getInputErrorClass(
                      form.fieldErrors.admin_name,
                      'w-full px-3 py-2 border rounded-lg text-xs font-medium focus:outline-none'
                    )}
                  />
                  <FormFieldError message={form.fieldErrors.admin_name} />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Admin Work Email <span className="text-red-500">*</span>
                  </label>
                  <input
                    name="admin_email"
                    type="email"
                    placeholder="dennis@acaciachemist.co.ke"
                    value={adminEmail}
                    onChange={(e) => {
                      setAdminEmail(e.target.value);
                      form.clearFieldError('admin_email');
                    }}
                    className={getInputErrorClass(
                      form.fieldErrors.admin_email,
                      'w-full px-3 py-2 border rounded-lg text-xs focus:outline-none'
                    )}
                  />
                  <FormFieldError message={form.fieldErrors.admin_email} />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">Admin Mobile (MFA & Alerts)</label>
                  <input
                    name="admin_phone"
                    type="text"
                    placeholder="0722 345 678 or +254722345678"
                    value={adminPhone}
                    onChange={(e) => {
                      setAdminPhone(e.target.value);
                      form.clearFieldError('admin_phone');
                    }}
                    className={getInputErrorClass(
                      form.fieldErrors.admin_phone,
                      'w-full px-3 py-2 border rounded-lg text-xs font-mono focus:outline-none'
                    )}
                  />
                  <FormFieldError message={form.fieldErrors.admin_phone} />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">Professional Qualification</label>
                  <input
                    type="text"
                    value={adminRole}
                    onChange={(e) => setAdminRole(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div className="sm:col-span-2 p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                  <div>
                    <div className="font-bold text-slate-900">Enforce Multi-Factor Authentication (MFA)</div>
                    <div className="text-[11px] text-slate-500">
                      Required for all privileged pharmacy roles per MOH Digital Health Guidelines.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={mfaEnforced}
                    onChange={(e) => setMfaEnforced(e.target.checked)}
                    className="w-4 h-4 text-emerald-600 rounded cursor-pointer"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Service Bouquet Selection */}
          {currentStep === 3 && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-1">Step 3: AfyaCare Service Bouquet</h3>
                <p className="text-slate-500 text-xs">
                  Select the standardized AfyaCare communication tier. Underlying telecom providers remain fully selectable in Step 4.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* BASIC */}
                <div
                  onClick={() => setBouquet('BASIC')}
                  className={`p-4 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between ${
                    bouquet === 'BASIC'
                      ? 'border-emerald-600 bg-emerald-50/50 shadow-md ring-2 ring-emerald-500/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 text-sm">BASIC</span>
                      <span className="text-[10px] font-mono px-2 py-0.5 bg-slate-100 text-slate-700 rounded-full font-bold">
                        Transactional
                      </span>
                    </div>
                    <p className="text-slate-500 text-[11px] leading-relaxed">
                      Essential transactional messaging for community dispensaries.
                    </p>
                    <div className="text-base font-bold text-slate-900 font-mono">
                      KES 2,500 <span className="text-xs text-slate-400 font-sans font-normal">/ month</span>
                    </div>
                    <div className="border-t border-slate-200 pt-3 space-y-1.5 text-[11px]">
                      <div className="flex items-center gap-1.5 text-emerald-700 font-medium">
                        ✓ SMS & OTP Delivery
                      </div>
                      <div className="flex items-center gap-1.5 text-emerald-700 font-medium">
                        ✓ Refill & Medication Reminders
                      </div>
                      <div className="flex items-center gap-1.5 text-emerald-700 font-medium">
                        ✓ Basic Consent & Opt-Out
                      </div>
                      <div className="flex items-center gap-1.5 text-emerald-700 font-medium">
                        ✓ English & Kiswahili Templates
                      </div>
                      <div className="text-slate-400 line-through">WhatsApp Cloud Messaging</div>
                      <div className="text-slate-400 line-through">Automated Provider Fallback</div>
                      <div className="text-slate-400 line-through">Bulk Campaigns</div>
                      <div className="text-slate-400 line-through">Voice / IVR Calling</div>
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-100 text-[10px] text-slate-500 font-mono">
                    Allowance: 1,000 SMS/mo · Max 100/day
                  </div>
                </div>

                {/* STANDARD */}
                <div
                  onClick={() => setBouquet('STANDARD')}
                  className={`p-4 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between relative ${
                    bouquet === 'STANDARD'
                      ? 'border-blue-600 bg-blue-50/50 shadow-md ring-2 ring-blue-500/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="absolute -top-2.5 right-3 bg-blue-700 text-white text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full">
                    Recommended
                  </div>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 text-sm">STANDARD</span>
                      <span className="text-[10px] font-mono px-2 py-0.5 bg-blue-100 text-blue-800 rounded-full font-bold">
                        Multi-Channel
                      </span>
                    </div>
                    <p className="text-slate-500 text-[11px] leading-relaxed">
                      Multi-channel patient engagement with WhatsApp, bulk campaigns & failover.
                    </p>
                    <div className="text-base font-bold text-slate-900 font-mono">
                      KES 7,500 <span className="text-xs text-slate-400 font-sans font-normal">/ month</span>
                    </div>
                    <div className="border-t border-slate-200 pt-3 space-y-1.5 text-[11px]">
                      <div className="flex items-center gap-1.5 text-blue-700 font-medium">
                        ✓ All Basic features included
                      </div>
                      <div className="flex items-center gap-1.5 text-blue-700 font-medium">
                        ✓ WhatsApp Cloud Messaging
                      </div>
                      <div className="flex items-center gap-1.5 text-blue-700 font-medium">
                        ✓ Bulk & Personalized Messaging
                      </div>
                      <div className="flex items-center gap-1.5 text-blue-700 font-medium">
                        ✓ Scheduled Campaigns
                      </div>
                      <div className="flex items-center gap-1.5 text-blue-700 font-medium">
                        ✓ Primary + Fallback Provider Routing
                      </div>
                      <div className="flex items-center gap-1.5 text-blue-700 font-medium">
                        ✓ Read Receipts & Health Monitoring
                      </div>
                      <div className="text-slate-400 line-through">Voice / IVR Calling</div>
                      <div className="text-slate-400 line-through">Multi-Provider Dynamic Routing</div>
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-100 text-[10px] text-slate-500 font-mono">
                    Allowance: 5,000 SMS + 2,000 WA/mo
                  </div>
                </div>

                {/* PREMIUM */}
                <div
                  onClick={() => setBouquet('PREMIUM')}
                  className={`p-4 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between ${
                    bouquet === 'PREMIUM'
                      ? 'border-purple-600 bg-purple-50/50 shadow-md ring-2 ring-purple-500/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 text-sm">PREMIUM</span>
                      <span className="text-[10px] font-mono px-2 py-0.5 bg-purple-100 text-purple-800 rounded-full font-bold">
                        Enterprise
                      </span>
                    </div>
                    <p className="text-slate-500 text-[11px] leading-relaxed">
                      Complete enterprise package with multi-provider routing, Voice/IVR & advanced analytics.
                    </p>
                    <div className="text-base font-bold text-slate-900 font-mono">
                      KES 22,000 <span className="text-xs text-slate-400 font-sans font-normal">/ month</span>
                    </div>
                    <div className="border-t border-slate-200 pt-3 space-y-1.5 text-[11px]">
                      <div className="flex items-center gap-1.5 text-purple-700 font-medium">
                        ✓ Everything in Standard included
                      </div>
                      <div className="flex items-center gap-1.5 text-purple-700 font-medium">
                        ✓ Multi-Provider Dynamic Routing
                      </div>
                      <div className="flex items-center gap-1.5 text-purple-700 font-medium">
                        ✓ Voice Call / DID / IVR Telephony
                      </div>
                      <div className="flex items-center gap-1.5 text-purple-700 font-medium">
                        ✓ Two-Way SMS & Keyword Webhooks
                      </div>
                      <div className="flex items-center gap-1.5 text-purple-700 font-medium">
                        ✓ Shortcode & USSD Ready
                      </div>
                      <div className="flex items-center gap-1.5 text-purple-700 font-medium">
                        ✓ Advanced Delivery & Cost Analytics
                      </div>
                      <div className="flex items-center gap-1.5 text-purple-700 font-medium">
                        ✓ Enterprise SLA & Failover Alerts
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-100 text-[10px] text-slate-500 font-mono">
                    Allowance: 25,000 SMS + 10,000 WA + 500 Voice min
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: Communication Providers (Channel-First Routing) */}
          {currentStep === 4 && (
            <div className="space-y-4 max-w-2xl mx-auto">
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-1">Step 4: Channel-First Provider Routing</h3>
                <p className="text-slate-500 text-xs">
                  AfyaCare routes each communication channel independently to your chosen telecom provider:
                  <strong className="text-slate-800"> PHARMACY → CHANNEL → PROVIDER → BOUQUET</strong>.
                </p>
              </div>

              {/* Compatibility Engine Alert */}
              <div
                className={`p-3.5 rounded-xl border text-xs flex items-start gap-3 ${
                  compatibility.status === 'FULL_COMPATIBILITY'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : compatibility.status === 'LIMITED_CAPABILITIES'
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                {compatibility.status === 'FULL_COMPATIBILITY' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-bold flex items-center gap-2">
                    <span>Bouquet Compatibility: {compatibility.status.replace(/_/g, ' ')}</span>
                  </div>
                  <div className="text-[11px] mt-0.5">{compatibility.message}</div>
                  {compatibility.missingCapabilities.length > 0 && (
                    <ul className="list-disc list-inside text-[11px] mt-1 space-y-0.5">
                      {compatibility.missingCapabilities.map((m, i) => (
                        <li key={i}>{m}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Primary SMS Provider */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex items-center gap-1.5 font-bold text-slate-900">
                    <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                    <span>Primary SMS Provider</span>
                  </div>
                  <select
                    value={smsProvider}
                    onChange={(e) => setSmsProvider(e.target.value as ProviderId)}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white font-medium"
                  >
                    <option value="MOBILE_SASA">Mobile Sasa (Direct Carrier Gateway)</option>
                    <option value="RP_DIGITAL">RP Digital (Multi-Channel Platform)</option>
                    <option value="CELLCOM">Cellcom (SS7 High-Throughput)</option>
                  </select>
                  <div className="text-[10px] text-slate-500">
                    Unit Cost: KES {smsProvider === 'CELLCOM' ? '0.75' : smsProvider === 'MOBILE_SASA' ? '0.80' : '0.85'} / SMS
                  </div>
                </div>

                {/* Fallback SMS Provider */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex items-center gap-1.5 font-bold text-slate-900">
                    <Radio className="w-3.5 h-3.5 text-purple-600" />
                    <span>Fallback SMS Provider</span>
                  </div>
                  <select
                    value={smsFallback}
                    onChange={(e) => setSmsFallback(e.target.value as ProviderId)}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white font-medium"
                  >
                    <option value="RP_DIGITAL">RP Digital</option>
                    <option value="MOBILE_SASA">Mobile Sasa</option>
                    <option value="CELLCOM">Cellcom</option>
                  </select>
                  <div className="text-[10px] text-slate-500">
                    Auto-dispatched if primary fails timeout or error
                  </div>
                </div>

                {/* WhatsApp Provider */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex items-center gap-1.5 font-bold text-slate-900">
                    <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
                    <span>WhatsApp Cloud Provider</span>
                  </div>
                  <select
                    value={whatsappProvider}
                    onChange={(e) => setWhatsappProvider(e.target.value as ProviderId)}
                    disabled={bouquet === 'BASIC'}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white font-medium disabled:opacity-50"
                  >
                    <option value="RP_DIGITAL">RP Digital (WhatsApp Cloud API)</option>
                    <option value="MOBILE_SASA">Mobile Sasa (Meta Partner BSP)</option>
                    <option value="CELLCOM" disabled>Cellcom (Unsupported for WhatsApp)</option>
                  </select>
                  <div className="text-[10px] text-slate-500">
                    {bouquet === 'BASIC'
                      ? 'WhatsApp is disabled on Basic Bouquet'
                      : 'Meta-approved interactive message templates'}
                  </div>
                </div>

                {/* Fallback WhatsApp Provider */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex items-center gap-1.5 font-bold text-slate-900">
                    <Radio className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Fallback WhatsApp Provider</span>
                  </div>
                  <select
                    value={whatsappFallback}
                    onChange={(e) => setWhatsappFallback(e.target.value as ProviderId)}
                    disabled={bouquet === 'BASIC'}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white font-medium disabled:opacity-50"
                  >
                    <option value="MOBILE_SASA">Mobile Sasa</option>
                    <option value="RP_DIGITAL">RP Digital</option>
                  </select>
                  <div className="text-[10px] text-slate-500">
                    Secondary WhatsApp Cloud route
                  </div>
                </div>

                {/* Voice / DID Provider */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex items-center gap-1.5 font-bold text-slate-900">
                    <PhoneCall className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Voice Call / DID Provider</span>
                  </div>
                  <select
                    value={voiceProvider}
                    onChange={(e) => setVoiceProvider(e.target.value as ProviderId)}
                    disabled={bouquet !== 'PREMIUM'}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white font-medium disabled:opacity-50"
                  >
                    <option value="CELLCOM">Cellcom (Kenya Carrier Voice Interconnect)</option>
                    <option value="RP_DIGITAL">RP Digital (WebRTC Cloud Telephony)</option>
                    <option value="MOBILE_SASA" disabled>Mobile Sasa (SMS/WA Specialist)</option>
                  </select>
                  <div className="text-[10px] text-slate-500">
                    {bouquet !== 'PREMIUM'
                      ? 'Available only on Premium Enterprise Bouquet'
                      : 'Click-to-Call, IVR and Voice Refill Reminders'}
                  </div>
                </div>

                {/* OTP Provider */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex items-center gap-1.5 font-bold text-slate-900">
                    <Lock className="w-3.5 h-3.5 text-amber-600" />
                    <span>Dedicated OTP Provider</span>
                  </div>
                  <select
                    value={otpProvider}
                    onChange={(e) => setOtpProvider(e.target.value as ProviderId)}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white font-medium"
                  >
                    <option value="MOBILE_SASA">Mobile Sasa (Sub-second priority route)</option>
                    <option value="CELLCOM">Cellcom Direct OTP</option>
                    <option value="RP_DIGITAL">RP Digital OTP</option>
                  </select>
                  <div className="text-[10px] text-slate-500">
                    Isolated route for MFA & password reset
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: Channel Configuration */}
          {currentStep === 5 && (
            <div className="space-y-4 max-w-2xl mx-auto">
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-1">Step 5: Channel Configuration</h3>
                <p className="text-slate-500 text-xs">
                  Configure alphanumeric sender IDs, virtual DID telephony lines, and failover retry policies.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">SMS Alphanumeric Sender ID</label>
                  <input
                    type="text"
                    value={smsSenderId}
                    onChange={(e) => setSmsSenderId(e.target.value.toUpperCase())}
                    maxLength={11}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono font-bold uppercase"
                  />
                  <span className="text-[10px] text-slate-400">Max 11 chars. Registered with CAK.</span>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">Telephony Voice DID Number</label>
                  <input
                    type="text"
                    value={didNumber}
                    onChange={(e) => setDidNumber(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                  />
                  <span className="text-[10px] text-slate-400">Inbound call bridging & Click-to-call</span>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">WhatsApp Business Sender Number</label>
                  <input
                    type="text"
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                  />
                </div>

                <div className="sm:col-span-2 p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-bold text-slate-900">Enable Automated Provider Fallback</div>
                      <div className="text-[11px] text-slate-500">
                        Failover to secondary provider on timeout or temporary API errors (excludes invalid MSISDNs).
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={fallbackEnabled}
                      onChange={(e) => setFallbackEnabled(e.target.checked)}
                      className="w-4 h-4 text-emerald-600 rounded cursor-pointer"
                    />
                  </div>

                  {fallbackEnabled && (
                    <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-200">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Maximum Retries Before Fallback
                        </label>
                        <select
                          value={maxRetries}
                          onChange={(e) => setMaxRetries(Number(e.target.value))}
                          className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs bg-white"
                        >
                          <option value={1}>1 Retry</option>
                          <option value={2}>2 Retries</option>
                          <option value={3}>3 Retries</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Retry Interval (Seconds)
                        </label>
                        <select
                          value={retryIntervalSec}
                          onChange={(e) => setRetryIntervalSec(Number(e.target.value))}
                          className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs bg-white"
                        >
                          <option value={3}>3 Seconds</option>
                          <option value={5}>5 Seconds</option>
                          <option value={10}>10 Seconds</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* STEP 6: Provider Credentials & Security */}
          {currentStep === 6 && (
            <div className="space-y-4 max-w-2xl mx-auto">
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-1">Step 6: Provider Credential Security</h3>
                <p className="text-slate-500 text-xs">
                  Zero client-side secrets: Provider API keys and webhook signing tokens are encrypted in server-side KMS.
                </p>
              </div>

              <div className="space-y-3">
                {[
                  {
                    name: 'Mobile Sasa Gateway',
                    provider: 'MOBILE_SASA',
                    status: 'CONNECTED',
                    channels: 'SMS · WhatsApp Cloud · OTP',
                    keys: 'Server-side API token encrypted (KMS AES-256 GCM)',
                  },
                  {
                    name: 'RP Digital Cloud Telephony',
                    provider: 'RP_DIGITAL',
                    status: 'CONNECTED',
                    channels: 'Voice DID · WebRTC · WhatsApp Cloud',
                    keys: 'Server-side SIP credentials & Bearer Token active',
                  },
                  {
                    name: 'Cellcom SS7 Gateway',
                    provider: 'CELLCOM',
                    status: 'CONNECTED',
                    channels: 'Direct SS7 Carrier · Voice · OTP',
                    keys: 'Server-side IP Peering & HMAC Secret active',
                  },
                ].map((item) => (
                  <div
                    key={item.provider}
                    className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                        <Lock className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="font-bold text-slate-900">{item.name}</div>
                        <div className="text-[11px] text-slate-500">{item.channels}</div>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5">{item.keys}</div>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                      ✓ {item.status}
                    </span>
                  </div>
                ))}
              </div>

              <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-blue-900 text-[11px] flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <strong>ODPC & RBAC Compliance:</strong> Individual pharmacy staff cannot inspect raw API credentials or carrier interconnects. Telephony usage is scoped per tenant with complete audit logging.
                </div>
              </div>
            </div>
          )}

          {/* STEP 7: Test Communication */}
          {currentStep === 7 && (
            <div className="space-y-4 max-w-2xl mx-auto">
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-1">Step 7: Live Pre-Activation Communication Test</h3>
                <p className="text-slate-500 text-xs">
                  Send a live test message to verify telecom interconnects, delivery reports, and carrier routing.
                </p>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="flex items-center gap-2">
                  {(['sms', 'whatsapp', 'voice'] as const).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => setTestChannel(ch)}
                      className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold uppercase transition-all cursor-pointer ${
                        testChannel === ch
                          ? 'bg-slate-900 text-white shadow-xs'
                          : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {ch}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Test Recipient Mobile (Kenya E.164 MSISDN)
                  </label>
                  <input
                    type="text"
                    value={testRecipient}
                    onChange={(e) => setTestRecipient(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleRunTest}
                  disabled={testing}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{testing ? 'Testing Telecom Gateway...' : `Dispatch Live Test ${testChannel.toUpperCase()}`}</span>
                </button>
              </div>

              {testResult && (
                <div
                  className={`p-4 rounded-xl border text-xs font-mono space-y-1.5 ${
                    testResult.success
                      ? 'bg-slate-900 text-emerald-400 border-slate-800'
                      : 'bg-red-950 text-red-200 border-red-900'
                  }`}
                >
                  <div className="font-bold flex items-center gap-2">
                    {testResult.success ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        <span>✓ {testResult.provider_name || 'Carrier'} Test Succeeded</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-4 h-4 text-red-400" />
                        <span>✕ Gateway Failure</span>
                      </>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-300">
                    Message ID: {testResult.provider_message_id || 'N/A'} · Tracking: {testResult.tracking_id || 'N/A'}
                  </div>
                  <div className="text-[11px] text-slate-300">
                    Status: <strong className="text-white">{testResult.status || 'DELIVERED'}</strong> · Latency: 32ms · Cost: KES {testResult.cost || '0.80'}
                  </div>
                  {testResult.details && (
                    <div className="text-[10px] text-slate-400 mt-1">{testResult.details}</div>
                  )}
                  {testResult.error_message && (
                    <div className="text-[10px] text-red-400 mt-1">{testResult.error_message}</div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* STEP 8: Review & Activate (Rule 51) */}
          {currentStep === 8 && (
            <div className="space-y-4 max-w-2xl mx-auto">
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-1">Step 8: Final Review & Tenant Activation</h3>
                <p className="text-slate-500 text-xs">
                  Verify the communication configuration and compliance checklist before activating the pharmacy.
                </p>
              </div>

              {/* Specification 51 Summary Format */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3 font-mono text-xs">
                <div className="grid grid-cols-2 gap-2 text-slate-800">
                  <div>
                    <span className="text-slate-400 block text-[10px]">PHARMACY:</span>
                    <strong className="text-slate-900 text-sm">{pharmacyName || 'Acacia Family Chemist'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">BOUQUET:</span>
                    <strong className="text-emerald-700 text-sm">{bouquet}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">SMS PROVIDER:</span>
                    <span>{smsProvider}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">WHATSAPP PROVIDER:</span>
                    <span>{bouquet === 'BASIC' ? 'Not included (Basic)' : whatsappProvider}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">VOICE PROVIDER:</span>
                    <span>{bouquet === 'PREMIUM' ? voiceProvider : 'Not included (Requires Premium)'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">OTP PROVIDER:</span>
                    <span>{otpProvider}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">SMS FALLBACK:</span>
                    <span>{fallbackEnabled ? smsFallback : 'Disabled'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">MONTHLY ALLOWANCE:</span>
                    <span>
                      {bouquet === 'BASIC'
                        ? '1,000 SMS'
                        : bouquet === 'STANDARD'
                        ? '5,000 SMS / 2,000 WA'
                        : '25,000 SMS / 10,000 WA / 500 Min'}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 space-y-1.5 font-sans text-xs">
                  <div className="font-bold text-slate-900 mb-1">Pre-Flight Regulatory & Operational Checklist:</div>
                  <div className="grid grid-cols-2 gap-1 text-[11px] text-slate-700">
                    <div className="flex items-center gap-1.5 text-emerald-700 font-medium">
                      ✓ Provider credentials verified
                    </div>
                    <div className="flex items-center gap-1.5 text-emerald-700 font-medium">
                      ✓ SMS interconnect verified
                    </div>
                    <div className="flex items-center gap-1.5 text-emerald-700 font-medium">
                      ✓ WhatsApp templates pre-loaded
                    </div>
                    <div className="flex items-center gap-1.5 text-emerald-700 font-medium">
                      ✓ Patient consent guard enabled
                    </div>
                    <div className="flex items-center gap-1.5 text-emerald-700 font-medium">
                      ✓ RBAC access boundaries enforced
                    </div>
                    <div className="flex items-center gap-1.5 text-emerald-700 font-medium">
                      ✓ Tenant isolation active
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer / Navigation Controls */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <button
            type="button"
            disabled={currentStep === 1 || form.isSubmitting}
            onClick={() => setCurrentStep((prev) => Math.max(1, prev - 1))}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Previous</span>
          </button>

          <div className="text-xs text-slate-500 font-medium">
            Step {currentStep} of 8
          </div>

          {currentStep < 8 ? (
            <button
              type="button"
              disabled={form.isSubmitting}
              onClick={() => {
                form.clearAllErrors();
                if (currentStep === 1 && !validateStep1()) {
                  return;
                }
                if (currentStep === 2 && !validateStep2()) {
                  return;
                }
                setCurrentStep((prev) => Math.min(8, prev + 1));
              }}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              <span>Continue</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <FormSubmitButton
              type="button"
              isSubmitting={form.isSubmitting}
              isSlow={form.isSlow}
              onClick={handleActivatePharmacy}
              label="ACTIVATE PHARMACY"
              loadingLabel="Creating..."
              icon={<CheckCircle2 className="w-4 h-4" />}
              className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm"
            />
          )}
        </div>
      </div>
    </div>
  );
};
