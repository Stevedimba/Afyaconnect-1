import React, { useState, useEffect } from 'react';
import {
  X,
  Building2,
  UserCheck,
  Package,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  Upload,
  FileCheck,
  CreditCard,
  Smartphone,
  Lock,
  Eye,
  EyeOff,
  Sparkles,
  Phone,
  Mail,
  MapPin,
  FileText,
  RefreshCw,
  ExternalLink,
  DollarSign,
  Check,
  Clock,
  RotateCcw,
  Edit3,
  FileCheck2,
  Navigation,
  Compass,
  Crosshair,
  Truck,
  Info,
  Stethoscope,
  Users,
  User,
  Video,
  MessageSquare,
  Award,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  SubscriptionPlan,
  SubscriptionTier,
  PackageDefinition,
  UserSession,
  PharmacyTenant,
  PlatformPaymentConfig,
  FacilityTypeCode,
  PracticeMode,
  ProfessionalCategory,
  NonPharmacySubscriptionPlan,
  NonPharmacyBillingCycle,
  LegalDocumentSlug,
  LegalDocumentVersion,
  PartnerAcceptanceRecord,
} from '../../types';
import { api } from '../../services/api';
import {
  KENYA_COUNTIES,
  KENYA_SUB_COUNTIES,
  getSubCountiesForCounty,
  SUB_COUNTY_ESTATES_PRESETS,
} from '../../data/kenyaLocations';
import { DEFAULT_PROFESSIONAL_CATEGORIES } from '../../data/defaultFacilityConfig';
import {
  FACILITY_PARTNER_TERMS_PDF_URL,
  FACILITY_PRIVACY_POLICY_PDF_URL,
  SCHEDULE1_FACILITY_CATEGORIES,
  getDefaultPolicyBySlug,
} from '../../data/defaultLegalPolicies';
import { BotDefenseGuard, HoneypotFields, useBotDefense } from './BotDefenseGuard';

interface UploadedKycFile {
  doc_type: 'ppb_license' | 'superintendent_license' | 'incorporation_cert' | 'kra_pin';
  file_name: string;
  file_size_kb: number;
  uploaded_at: string;
  document_url: string;
  data_url?: string;
  mime_type?: string;
}

interface PharmacySelfSignUpModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (user: UserSession, pharmacy: PharmacyTenant) => void;
  initialPharmacy?: PharmacyTenant | null;
  initialStep?: number;
}

export const PharmacySelfSignUpModal: React.FC<PharmacySelfSignUpModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialPharmacy,
  initialStep,
}) => {
  const [step, setStep] = useState<number>(initialStep || 1);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const botDefense = useBotDefense(false);

  useEffect(() => {
    if (isOpen && step === 6) {
      void botDefense.refreshChallenge();
    }
  }, [isOpen, step]);

  // Facility Classification (Pharmacy Facility vs Professional Centre)
  const [facilityType, setFacilityType] = useState<FacilityTypeCode>(initialPharmacy?.facility_type || 'pharmacy');
  const [practiceMode, setPracticeMode] = useState<PracticeMode>(initialPharmacy?.practice_mode || 'individual');
  const [primaryCategoryId, setPrimaryCategoryId] = useState<string>(initialPharmacy?.primary_category_id || 'cat-gp-doctor');
  const [licensingBody, setLicensingBody] = useState<string>(initialPharmacy?.licensing_body || 'KMPDC');
  const [professionalCategories, setProfessionalCategories] = useState<ProfessionalCategory[]>(DEFAULT_PROFESSIONAL_CATEGORIES);
  const [hasChosenClassification, setHasChosenClassification] = useState<boolean>(Boolean(initialPharmacy));

  // Professional Centre Practice & Consultation Preferences
  const [consultationFeeKes, setConsultationFeeKes] = useState<number>(1500);
  const [yearsExperience, setYearsExperience] = useState<number>(5);
  const [practitionerQualifications, setPractitionerQualifications] = useState<string>('');
  const [practitionerBio, setPractitionerBio] = useState<string>('');
  const [consultationModes, setConsultationModes] = useState<{
    physical: boolean;
    phone: boolean;
    video: boolean;
    chat: boolean;
  }>({
    physical: true,
    phone: true,
    video: true,
    chat: true,
  });

  // Professional Centre Organisation Governance (Separate Clinical Director + Initial Multi-Practitioner Roster)
  const [hasSeparateClinicalDirector, setHasSeparateClinicalDirector] = useState<boolean>(false);
  const [clinicalDirectorName, setClinicalDirectorName] = useState<string>('');
  const [clinicalDirectorCategoryId, setClinicalDirectorCategoryId] = useState<string>('cat-gp-doctor');
  const [clinicalDirectorBody, setClinicalDirectorBody] = useState<string>('KMPDC');
  const [clinicalDirectorReg, setClinicalDirectorReg] = useState<string>('');
  const [clinicalDirectorEmail, setClinicalDirectorEmail] = useState<string>('');
  const [clinicalDirectorPhone, setClinicalDirectorPhone] = useState<string>('+254 7');
  const [clinicalDirectorPassword, setClinicalDirectorPassword] = useState<string>('');
  const [initialAdditionalPractitioners, setInitialAdditionalPractitioners] = useState<
    Array<{
      id: string;
      full_name: string;
      category_id: string;
      licensing_body: string;
      registration_number: string;
      consultation_fee_kes: number;
      email: string;
      phone: string;
    }>
  >([]);

  // Step 1: Facility Information & Geolocation Identifiers
  const [pharmacyName, setPharmacyName] = useState('');
  const [regNumber, setRegNumber] = useState('');
  const [superintendentName, setSuperintendentName] = useState('');
  const [superintendentRegNumber, setSuperintendentRegNumber] = useState('');
  const [county, setCounty] = useState('Nairobi County');
  const [subCounty, setSubCounty] = useState('Westlands');
  const [townEstate, setTownEstate] = useState('Westlands');
  const [buildingStreet, setBuildingStreet] = useState('');
  const [landmark, setLandmark] = useState('');
  const [address, setAddress] = useState('');
  const [latitude, setLatitude] = useState<number | string>(-1.2618);
  const [longitude, setLongitude] = useState<number | string>(36.8041);
  const [plusCode, setPlusCode] = useState('');
  const [deliveryRadiusKm, setDeliveryRadiusKm] = useState<number>(10);
  const [is24Hours, setIs24Hours] = useState<boolean>(false);
  const [deliveryAvailable, setDeliveryAvailable] = useState<boolean>(true);
  const [deliveryFeeKes, setDeliveryFeeKes] = useState<number>(150);
  const [isDetectingGps, setIsDetectingGps] = useState<boolean>(false);
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string | null>(null);

  const [facilityPhone, setFacilityPhone] = useState('+254 7');
  const [facilityEmail, setFacilityEmail] = useState('');

  // Location Presets for Kenyan Commercial Hubs
  const PRESET_LOCATIONS = [
    { label: 'Nairobi - Westlands', lat: -1.2618, lng: 36.8041, county: 'Nairobi County', sub: 'Westlands', estate: 'Westlands Commercial Area' },
    { label: 'Nairobi - Kilimani', lat: -1.2974, lng: 36.7865, county: 'Nairobi County', sub: 'Dagoretti North', estate: 'Kilimani / Hurlingham' },
    { label: 'Nairobi - CBD', lat: -1.2864, lng: 36.8172, county: 'Nairobi County', sub: 'Starehe', estate: 'Central Business District' },
    { label: 'Mombasa - Nyali', lat: -4.0326, lng: 39.7042, county: 'Mombasa County', sub: 'Nyali', estate: 'Nyali Links / Cinemax' },
    { label: 'Kisumu - CBD', lat: -0.0917, lng: 34.768, county: 'Kisumu County', sub: 'Kisumu Central', estate: 'Milimani / Oginga Odinga St' },
    { label: 'Nakuru - Town', lat: -0.3031, lng: 36.08, county: 'Nakuru County', sub: 'Nakuru East', estate: 'Kenyatta Avenue' },
    { label: 'Eldoret - CBD', lat: 0.5143, lng: 35.2698, county: 'Uasin Gishu County', sub: 'Kapseret', estate: 'Uganda Road' },
  ];

  const handleAutoDetectGps = () => {
    if (!navigator.geolocation) {
      setGpsStatusMsg('Geolocation is not supported by your current browser.');
      return;
    }
    setIsDetectingGps(true);
    setGpsStatusMsg('Acquiring precise GPS coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Math.round(pos.coords.latitude * 100000) / 100000;
        const lng = Math.round(pos.coords.longitude * 100000) / 100000;
        setLatitude(lat);
        setLongitude(lng);
        setIsDetectingGps(false);
        setGpsStatusMsg(`✓ Live GPS detected: ${lat}, ${lng} (±${Math.round(pos.coords.accuracy)}m)`);
      },
      (err) => {
        setIsDetectingGps(false);
        setGpsStatusMsg(`Unable to acquire GPS: ${err.message}. You can enter coordinates manually or use a preset pin.`);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleApplyPreset = (p: typeof PRESET_LOCATIONS[0]) => {
    setCounty(p.county);
    setSubCounty(p.sub);
    setTownEstate(p.estate);
    setLatitude(p.lat);
    setLongitude(p.lng);
    setGpsStatusMsg(`Applied ${p.label} coordinates (${p.lat}, ${p.lng})`);
  };

  // Step 2: Administrator & Supervising User Account
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('+254 7');
  const [adminPassword, setAdminPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showDirectorPassword, setShowDirectorPassword] = useState(false);

  // Step 3: Subscription Package & Billing Cycle (Dynamically fetched from SuperAdmin Profile)
  const [selectedPlan, setSelectedPlan] = useState<string>('standard');
  const [billingCycle, setBillingCycle] = useState<NonPharmacyBillingCycle>('monthly');
  const [nonPharmacyPlans, setNonPharmacyPlans] = useState<NonPharmacySubscriptionPlan[]>([]);
  const [startFreeTrial, setStartFreeTrial] = useState<boolean>(false);
  const [superadminPackages, setSuperadminPackages] = useState<Record<string, PackageDefinition> | null>(null);
  const [packageTiers, setPackageTiers] = useState<string[]>(['basic', 'standard', 'premium']);
  const [loadingPackages, setLoadingPackages] = useState<boolean>(true);

  // Step 4: Mandatory Regulatory KYC Verification Documents (All 4 Required)
  const [kycDocs, setKycDocs] = useState<Record<string, UploadedKycFile>>({});
  const [kraPinNumber, setKraPinNumber] = useState('');
  const [vatRegistered, setVatRegistered] = useState(false);
  const [vatRegistrationNumber, setVatRegistrationNumber] = useState('');
  const [vatClassification, setVatClassification] = useState<'EX' | 'ZR' | 'B_16' | 'NON_VAT'>('EX');
  const [etimsParticipationStatus, setEtimsParticipationStatus] = useState<'pending_setup' | 'api_integrated' | 'manual_upload_only' | 'exempt_non_etims'>('pending_setup');
  const [etimsControlUnitNumber, setEtimsControlUnitNumber] = useState('');

  // Step 5: Mandatory Activation Payment
  const [paymentMethod, setPaymentMethod] = useState<'mpesa' | 'card' | 'bank_transfer'>('mpesa');
  const [mpesaPhone, setMpesaPhone] = useState('+254 7');
  const [paymentStatus, setPaymentStatus] = useState<'pending' | 'processing' | 'completed' | 'failed'>('pending');
  const [paymentReference, setPaymentReference] = useState('');
  const [checkoutRequestId, setCheckoutRequestId] = useState('');
  const [stkPushStep, setStkPushStep] = useState<'idle' | 'prompt_sent' | 'verifying' | 'confirmed'>('idle');

  // Card details
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');

  // Step 6: Legal & Compliance Sign-Off (Schedule 1, 2 & 3 Partner Acceptance)
  const [agreePpbCompliance, setAgreePpbCompliance] = useState(false);
  const [agreeOdpcPrivacy, setAgreeOdpcPrivacy] = useState(false);
  const [agreeProviderDpa, setAgreeProviderDpa] = useState(false);
  const [authorisedRepresentative, setAuthorisedRepresentative] = useState('');
  const [representativeDesignation, setRepresentativeDesignation] = useState('Director / Facility Administrator');
  const [schedule1Category, setSchedule1Category] = useState('Retail Pharmacy');
  const [electronicSignature, setElectronicSignature] = useState('');
  const [legalReaderSlug, setLegalReaderSlug] = useState<LegalDocumentSlug | null>(null);
  const [legalReaderDoc, setLegalReaderDoc] = useState<LegalDocumentVersion | null>(null);
  const [hasOpenedTerms, setHasOpenedTerms] = useState(false);
  const [hasOpenedPrivacy, setHasOpenedPrivacy] = useState(false);

  // Payment confirmation details slot & SuperAdmin approval flow
  const [pastedPaymentDetails, setPastedPaymentDetails] = useState('');
  const [isApprovedLive, setIsApprovedLive] = useState(false);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [statusCheckMessage, setStatusCheckMessage] = useState<string | null>(null);

  // Success state
  const [activatedResult, setActivatedResult] = useState<{
    pharmacy: PharmacyTenant;
    user: UserSession;
    partner_acceptance?: PartnerAcceptanceRecord;
    token: string;
    message: string;
  } | null>(null);

  // Sync initial pharmacy when opening for correction
  useEffect(() => {
    if (initialPharmacy) {
      if (initialPharmacy.facility_type) setFacilityType(initialPharmacy.facility_type);
      if (initialPharmacy.practice_mode) setPracticeMode(initialPharmacy.practice_mode);
      if (initialPharmacy.primary_category_id) setPrimaryCategoryId(initialPharmacy.primary_category_id);
      if (initialPharmacy.licensing_body) setLicensingBody(initialPharmacy.licensing_body);
      if (initialPharmacy.consultation_config) {
        setConsultationModes({
          physical: initialPharmacy.consultation_config.physical_enabled !== false,
          phone: initialPharmacy.consultation_config.phone_enabled !== false,
          video: initialPharmacy.consultation_config.video_enabled !== false,
          chat: initialPharmacy.consultation_config.chat_enabled !== false,
        });
      }
      setPharmacyName(initialPharmacy.name || '');
      setRegNumber(initialPharmacy.registration_number || '');
      setSuperintendentName(initialPharmacy.superintendent_name || '');
      setSuperintendentRegNumber(initialPharmacy.superintendent_reg_number || '');
      setCounty(initialPharmacy.county || 'Nairobi County');
      setAddress(initialPharmacy.address || '');
      if (initialPharmacy.sub_county) setSubCounty(initialPharmacy.sub_county);
      if (initialPharmacy.town_estate) setTownEstate(initialPharmacy.town_estate);
      if (initialPharmacy.building_street) setBuildingStreet(initialPharmacy.building_street);
      if (initialPharmacy.landmark) setLandmark(initialPharmacy.landmark);
      if (initialPharmacy.latitude) setLatitude(initialPharmacy.latitude);
      if (initialPharmacy.longitude) setLongitude(initialPharmacy.longitude);
      if (initialPharmacy.plus_code) setPlusCode(initialPharmacy.plus_code);
      if (initialPharmacy.delivery_radius_km) setDeliveryRadiusKm(initialPharmacy.delivery_radius_km);
      if (initialPharmacy.is_24_hours !== undefined) setIs24Hours(initialPharmacy.is_24_hours);
      if (initialPharmacy.delivery_available !== undefined) setDeliveryAvailable(initialPharmacy.delivery_available);
      if (initialPharmacy.delivery_fee) setDeliveryFeeKes(initialPharmacy.delivery_fee);
      setFacilityPhone(initialPharmacy.phone || '+254 7');
      setFacilityEmail(initialPharmacy.email || '');
      if (initialPharmacy.subscription_plan) {
        setSelectedPlan(initialPharmacy.subscription_plan as any);
      }
      if (initialPharmacy.pasted_payment_confirmation) {
        setPastedPaymentDetails(initialPharmacy.pasted_payment_confirmation);
      }
      if (initialPharmacy.payment_record) {
        setPaymentReference(initialPharmacy.payment_record.reference || '');
        if (initialPharmacy.payment_record.method) {
          setPaymentMethod(initialPharmacy.payment_record.method);
        }
        if (initialPharmacy.payment_record.confirmation_notes && !initialPharmacy.pasted_payment_confirmation) {
          setPastedPaymentDetails(initialPharmacy.payment_record.confirmation_notes);
        }
      }
      if (initialPharmacy.kyc_documents) {
        const loadedDocs: Record<string, UploadedKycFile> = {};
        Object.entries(initialPharmacy.kyc_documents).forEach(([k, d]) => {
          loadedDocs[k] = {
            doc_type: d.doc_type,
            file_name: d.file_name,
            file_size_kb: d.file_size_kb || 350,
            uploaded_at: d.uploaded_at,
            document_url: d.document_url || '',
          };
        });
        setKycDocs(loadedDocs);
      }
      setActivatedResult({
        pharmacy: initialPharmacy,
        user: {
          id: `admin-${initialPharmacy.id}`,
          pharmacy_id: initialPharmacy.id,
          name: initialPharmacy.superintendent_name || 'Pharmacy Admin',
          email: initialPharmacy.email,
          role: 'admin',
          phone: initialPharmacy.phone,
          status: 'suspended',
          mfa_enabled: true,
        },
        token: '',
        message: 'Existing application loaded for correction.',
      });
      setStep(initialStep || (initialPharmacy.approval_status === 'rejected' ? 7 : 1));
    }
  }, [initialPharmacy, initialStep]);

  const [platformPaymentConfig, setPlatformPaymentConfig] = useState<PlatformPaymentConfig | null>(null);

  // Fetch live commercial billing packages and platform payment config from SuperAdmin Profile
  useEffect(() => {
    let active = true;
    const fetchSuperadminBilling = async () => {
      try {
        setLoadingPackages(true);
        const [res, cfgRes, catRes, npRes] = await Promise.all([
          api.getSubscriptionPackages(),
          api.getSubscriptionPaymentConfig().catch(() => null),
          api.getPublicFacilityCategories().catch(() => null),
          api.getNonPharmacyPublicPlans().catch(() => null),
        ]);
        if (active && res && res.packages) {
          setSuperadminPackages(res.packages);
          if (res.tiers && res.tiers.length > 0) {
            setPackageTiers(res.tiers);
          } else {
            setPackageTiers(Object.keys(res.packages));
          }
        }
        if (active && npRes?.plans?.length) {
          setNonPharmacyPlans(npRes.plans);
        }
        if (active && cfgRes && cfgRes.config) {
          setPlatformPaymentConfig(cfgRes.config);
        }
        if (active && catRes?.professional_categories?.length) {
          setProfessionalCategories(catRes.professional_categories);
        }
      } catch (err) {
        console.error('Failed to load SuperAdmin subscription billing module:', err);
      } finally {
        if (active) setLoadingPackages(false);
      }
    };
    if (isOpen) {
      fetchSuperadminBilling();
    }
    return () => {
      active = false;
    };
  }, [isOpen]);

  // Keep selectedPlan aligned when toggling between Pharmacy and Professional Centre
  useEffect(() => {
    if (facilityType === 'professional_centre' && nonPharmacyPlans.length > 0) {
      const existsInNp = nonPharmacyPlans.some((p) => p.code === selectedPlan);
      if (!existsInNp) {
        setSelectedPlan(practiceMode === 'individual' ? 'individual_professional' : 'professional_centre');
      }
    } else if (facilityType === 'pharmacy') {
      if (billingCycle === 'quarterly') setBillingCycle('monthly');
      if (!['basic', 'standard', 'premium'].includes(selectedPlan)) {
        setSelectedPlan('standard');
      }
    }
  }, [facilityType, practiceMode, nonPharmacyPlans.length]);

  const currentNonPharmacyPlan = React.useMemo(() => {
    if (facilityType !== 'professional_centre' || nonPharmacyPlans.length === 0) return undefined;
    return (
      nonPharmacyPlans.find((p) => p.code === selectedPlan) ||
      nonPharmacyPlans.find((p) =>
        practiceMode === 'individual' ? p.code === 'individual_professional' : p.code === 'professional_centre'
      ) ||
      nonPharmacyPlans[0]
    );
  }, [facilityType, nonPharmacyPlans, selectedPlan, practiceMode]);

  const isIndividualTrialEligible = Boolean(
    facilityType === 'professional_centre' &&
      currentNonPharmacyPlan?.code === 'individual_professional' &&
      Number(currentNonPharmacyPlan.trial_days_default || 0) > 0
  );

  const effectiveFreeTrial = isIndividualTrialEligible && startFreeTrial;

  useEffect(() => {
    if (!isIndividualTrialEligible) {
      if (startFreeTrial) setStartFreeTrial(false);
      if (paymentReference.startsWith('TRIAL-')) {
        setPaymentReference('');
        setPaymentStatus('pending');
      }
    }
  }, [isIndividualTrialEligible, startFreeTrial, paymentReference]);

  // Current package from SuperAdmin profile
  const currentPackage: PackageDefinition | undefined = React.useMemo(() => {
    if (!superadminPackages) return undefined;
    if (superadminPackages[selectedPlan]) return superadminPackages[selectedPlan];
    const p = String(selectedPlan).toLowerCase().trim();
    if (p === 'basic' || p === 'starter') return superadminPackages['basic'];
    if (p === 'premium' || p === 'pro' || p === 'enterprise') return superadminPackages['premium'];
    return superadminPackages['standard'] || Object.values(superadminPackages)[0];
  }, [superadminPackages, selectedPlan]);

  // Dynamic price from SuperAdmin profile (monthly, quarterly, or annual)
  const currentPrice: number = React.useMemo(() => {
    if (facilityType === 'professional_centre' && currentNonPharmacyPlan) {
      if (effectiveFreeTrial) return 0;
      const raw =
        billingCycle === 'annual'
          ? currentNonPharmacyPlan.annual_price_kes
          : billingCycle === 'quarterly'
            ? currentNonPharmacyPlan.quarterly_price_kes
            : currentNonPharmacyPlan.monthly_price_kes;
      const promo = currentNonPharmacyPlan.promo_discount_pct || 0;
      return Math.max(0, Math.round(raw - (raw * promo) / 100));
    }
    if (currentPackage) {
      if (billingCycle === 'annual') {
        return currentPackage.annual_price_kes || (currentPackage.monthly_price_kes * 10);
      }
      return currentPackage.monthly_price_kes;
    }
    // Baseline fallback
    return billingCycle === 'annual' ? 35000 : 3500;
  }, [facilityType, currentNonPharmacyPlan, effectiveFreeTrial, currentPackage, billingCycle]);

  const selectedCategory: ProfessionalCategory | undefined = React.useMemo(() => {
    return (
      professionalCategories.find((c) => c.id === primaryCategoryId) ||
      professionalCategories[0]
    );
  }, [professionalCategories, primaryCategoryId]);

  const kycLabels = React.useMemo(() => {
    if (facilityType === 'pharmacy') {
      return {
        doc1Title: '1. PPB Premise Registration Certificate',
        doc1Desc: 'Official premise license issued by the Pharmacy and Poisons Board.',
        doc1Short: 'PPB Premise License',
        doc2Title: '2. Superintendent Pharmacist Practice License',
        doc2Desc: 'Current annual practice license from KPB / PPB for supervising pharmacist.',
        doc2Short: 'Superintendent License',
        doc3Title: '3. Certificate of Incorporation / BRS',
        doc3Desc: 'Business Registration Service (BRS Kenya) certificate of registration.',
        doc3Short: 'BRS Incorporation',
        doc4Title: '4. KRA PIN Certificate',
        doc4Desc: 'Kenya Revenue Authority Tax Compliance / iTax PIN certificate.',
        doc4Short: 'KRA PIN',
      };
    }
    if (practiceMode === 'individual') {
      return {
        doc1Title: `1. Professional Board Certificate (${licensingBody})`,
        doc1Desc: `Official registration certificate or clinical qualification issued under ${licensingBody}.`,
        doc1Short: `${licensingBody} Registration`,
        doc2Title: '2. Current Annual Practicing License',
        doc2Desc: `Active annual practicing license issued by ${licensingBody}.`,
        doc2Short: 'Annual Practicing License',
        doc3Title: '3. Practice Permit / BRS Registration',
        doc3Desc: 'Business Name Registration, County Permit, or Individual Practice Certificate.',
        doc3Short: 'Practice / BRS Permit',
        doc4Title: '4. KRA PIN Certificate',
        doc4Desc: 'Kenya Revenue Authority Tax Compliance / iTax PIN certificate.',
        doc4Short: 'KRA PIN',
      };
    }
    return {
      doc1Title: '1. Healthcare Facility / Clinic License',
      doc1Desc: `Official multi-professional clinic or wellness centre registration permit (${licensingBody} / MOH).`,
      doc1Short: 'Facility License',
      doc2Title: '2. Lead Practitioner Annual Practice License',
      doc2Desc: `Current annual practicing license & board certificate from ${licensingBody}.`,
      doc2Short: 'Lead Practitioner License',
      doc3Title: '3. Certificate of Incorporation / BRS',
      doc3Desc: 'Business Registration Service (BRS Kenya) certificate of incorporation.',
      doc3Short: 'BRS Incorporation',
      doc4Title: '4. KRA PIN Certificate',
      doc4Desc: 'Kenya Revenue Authority Tax Compliance / iTax PIN certificate.',
      doc4Short: 'KRA PIN',
    };
  }, [facilityType, practiceMode, licensingBody]);

  // Authoritative Payment Channel Details (M-Pesa 756756 / A/c 500467 & DTB Greenspan)
  const paybillNumber = platformPaymentConfig?.mpesa_paybill?.paybill_number || '756756';
  const paybillAccount = '500467';
  const paybillBusinessName = platformPaymentConfig?.mpesa_paybill?.business_name || 'Klinik Telehealth Limited';

  const bankName = platformPaymentConfig?.bank_transfer?.bank_name || 'Diamond Trust Bank (DTB)';
  const bankAccountName = platformPaymentConfig?.bank_transfer?.account_name || 'Klinik Telehealth Limited';
  const bankAccountNumber = platformPaymentConfig?.bank_transfer?.account_number || '0982834001';
  const bankBranch = platformPaymentConfig?.bank_transfer?.branch_name || 'Greenspan';

  // Live polling for SuperAdmin approval status (defined above unconditional polling Hook)
  const handleCheckLiveApprovalStatus = async () => {
    const targetId = activatedResult?.pharmacy?.id || activatedResult?.pharmacy?.pharmacy_code;
    if (!targetId) return;
    setIsCheckingStatus(true);
    setStatusCheckMessage(null);
    try {
      const res = await api.checkPharmacyApprovalStatus(targetId);
      if (res && res.pharmacy) {
        const current = res.pharmacy;
        const isApproved =
          res.approval_status === 'approved' ||
          res.status === 'active' ||
          current.status === 'active' ||
          (current as any).approval_status === 'approved';

        if (isApproved) {
          setIsApprovedLive(true);
          setActivatedResult((prev) => (prev ? { ...prev, pharmacy: current } : prev));
          setStatusCheckMessage(
            current.facility_type === 'professional_centre' || facilityType === 'professional_centre'
              ? '🎉 Congratulations! Your Professional Centre has been approved by AfyaConnect SuperAdmin!'
              : '🎉 Congratulations! Your pharmacy facility has been approved by AfyaConnect SuperAdmin!'
          );
        } else if (res.approval_status === 'rejected' || (current as any).approval_status === 'rejected') {
          setIsApprovedLive(false);
          setActivatedResult((prev) => (prev ? { ...prev, pharmacy: current } : prev));
          setStatusCheckMessage(
            `Action Required: Application was reviewed by SuperAdmin and requires correction. Reason: "${
              res.rejection_reason || current.rejection_reason || 'Please correct your uploaded KYC documents or payment confirmation.'
            }"`
          );
        } else {
          setIsApprovedLive(false);
          setActivatedResult((prev) => (prev ? { ...prev, pharmacy: current } : prev));
          setStatusCheckMessage(
            `⏳ Status: In Review (${new Date().toLocaleTimeString()}). The SuperAdmin operations desk is reviewing your documents and payment confirmation.`
          );
        }
      }
    } catch (err: any) {
      console.warn('Standard approval status check:', err);
      // Fallback via public lookup
      try {
        const lookup = await api.lookupPharmacyPublic(targetId);
        if (lookup && lookup.found && lookup.pharmacy) {
          const current = lookup.pharmacy;
          if (current.status === 'active' || (current as any).approval_status === 'approved') {
            setIsApprovedLive(true);
            setActivatedResult((prev) => (prev ? { ...prev, pharmacy: current } : prev));
            setStatusCheckMessage(
              current.facility_type === 'professional_centre' || facilityType === 'professional_centre'
                ? '🎉 Congratulations! Your Professional Centre has been approved by AfyaConnect SuperAdmin!'
                : '🎉 Congratulations! Your pharmacy facility has been approved by AfyaConnect SuperAdmin!'
            );
            return;
          }
        }
      } catch (e) {
        // ignore fallback error
      }
      setStatusCheckMessage(
        `⏳ Status: In Review (${new Date().toLocaleTimeString()}). Queued for SuperAdmin review.`
      );
    } finally {
      setIsCheckingStatus(false);
    }
  };

  // Background auto-check for SuperAdmin approval while on review screen (unconditional top-level Hook)
  useEffect(() => {
    let timer: any = null;
    if (isOpen && activatedResult?.pharmacy?.id && !isApprovedLive) {
      timer = setInterval(() => {
        handleCheckLiveApprovalStatus();
      }, 7000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isOpen, activatedResult?.pharmacy?.id, isApprovedLive]);

  // Quick fill helper for testing/evaluating
  const handleQuickDemoFill = () => {
    const randomSuffix = Math.floor(100 + Math.random() * 900);
    setPharmacyName(`Goodlife Chemist ${randomSuffix}`);
    setRegNumber(`PPB/RET/2026/${randomSuffix + 1000}`);
    setSuperintendentName('Dr. Sarah Muthoni Mwangi');
    setSuperintendentRegNumber(`PS/${randomSuffix + 7000}/2026`);
    setCounty('Nairobi County');
    setSubCounty('Westlands');
    setTownEstate('Westlands Commercial Area');
    setBuildingStreet('Mpaka Plaza, 1st Floor, Mpaka Road');
    setLandmark('Opposite Sarit Centre, next to TotalEnergies');
    setAddress('Mpaka Plaza, 1st Floor, Mpaka Road, Westlands');
    setLatitude(-1.2618);
    setLongitude(36.8041);
    setPlusCode('877C+4M Nairobi');
    setDeliveryRadiusKm(15);
    setIs24Hours(true);
    setDeliveryAvailable(true);
    setDeliveryFeeKes(150);
    setFacilityPhone('+254 712 345 678');
    setFacilityEmail(`info@goodlife${randomSuffix}.co.ke`);

    setAdminName('Dr. Sarah Muthoni');
    setAdminEmail(`admin.goodlife${randomSuffix}@afyacare.co.ke`);
    setAdminPhone('+254 712 345 678');
    setAdminPassword('Afya#2026');
    setConfirmPassword('Afya#2026');
    setMpesaPhone('+254 712 345 678');

    const createSamplePdf = (docTitle: string, fName: string) => {
      const cleanTitle = (docTitle || '').replace(/[()\\\/]/g, ' ');
      const cleanFacility = (pharmacyName || 'AfyaConnect Partner Pharmacy').replace(/[()\\\/]/g, ' ');
      const cleanFile = (fName || '').replace(/[()\\\/]/g, ' ');
      const content = `BT /F1 14 Tf 50 720 Td (${cleanTitle}) Tj /F1 10 Tf 0 -28 Td (Republic of Kenya - Pharmacy and Poisons Board Cap 244 GPP Compliance) Tj 0 -20 Td (Facility: ${cleanFacility}) Tj 0 -18 Td (Document: ${cleanFile}) Tj 0 -18 Td (Verification: Official Verified Regulatory Compliance Document) Tj 0 -18 Td (Audit Timestamp: ${new Date().toISOString()}) Tj ET`;
      const streamLen = content.length;
      const pdf = `%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n5 0 obj\n<< /Length ${streamLen} >>\nstream\n${content}\nendstream\nendobj\nxref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000244 00000 n \n0000000330 00000 n \ntrailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${430 + streamLen}\n%%EOF`;
      return `data:application/pdf;base64,${btoa(pdf)}`;
    };

    // Populate all 4 KYC documents with real PDF data
    const ppbName = `PPB_Premise_License_${randomSuffix}.pdf`;
    const suptName = `Superintendent_Practice_License_${randomSuffix}.pdf`;
    const incorpName = `BRS_Certificate_of_Incorporation_${randomSuffix}.pdf`;
    const kraName = `KRA_Tax_Compliance_PIN_${randomSuffix}.pdf`;

    setKycDocs({
      ppb_license: {
        doc_type: 'ppb_license',
        file_name: ppbName,
        file_size_kb: 480,
        uploaded_at: new Date().toISOString(),
        document_url: '/docs/kyc/ppb_license.pdf',
        data_url: createSamplePdf('PPB Premise License Certificate', ppbName),
        mime_type: 'application/pdf',
      },
      superintendent_license: {
        doc_type: 'superintendent_license',
        file_name: suptName,
        file_size_kb: 320,
        uploaded_at: new Date().toISOString(),
        document_url: '/docs/kyc/superintendent_license.pdf',
        data_url: createSamplePdf('Superintendent Annual Practice License', suptName),
        mime_type: 'application/pdf',
      },
      incorporation_cert: {
        doc_type: 'incorporation_cert',
        file_name: incorpName,
        file_size_kb: 550,
        uploaded_at: new Date().toISOString(),
        document_url: '/docs/kyc/incorporation.pdf',
        data_url: createSamplePdf('BRS Certificate of Incorporation', incorpName),
        mime_type: 'application/pdf',
      },
      kra_pin: {
        doc_type: 'kra_pin',
        file_name: kraName,
        file_size_kb: 210,
        uploaded_at: new Date().toISOString(),
        document_url: '/docs/kyc/kra_pin.pdf',
        data_url: createSamplePdf('KRA PIN Tax Compliance Certificate', kraName),
        mime_type: 'application/pdf',
      },
    });

    const demoRef = `QHK${Math.floor(10000000 + Math.random() * 90000000)}`;
    setPaymentReference(demoRef);
    setPastedPaymentDetails(
      `${demoRef} Confirmed. KES ${currentPrice.toLocaleString()}.00 sent to ${paybillBusinessName} Paybill ${paybillNumber} on ${new Date().toLocaleDateString()}. Transaction ID: ${demoRef}`
    );
    setPaymentStatus('completed');
    setStkPushStep('confirmed');
    setAgreePpbCompliance(true);
    setAgreeOdpcPrivacy(true);
  };

  // Attach real applicant document file from input
  const handleRealFileUpload = (
    docType: 'ppb_license' | 'superintendent_license' | 'incorporation_cert' | 'kra_pin',
    file: File
  ) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const sizeKb = Math.round(file.size / 1024) || 1;
      setKycDocs((prev) => ({
        ...prev,
        [docType]: {
          doc_type: docType,
          file_name: file.name,
          file_size_kb: sizeKb,
          data_url: dataUrl,
          mime_type: file.type || (file.name.endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream'),
          uploaded_at: new Date().toISOString(),
          document_url: `/docs/kyc/${docType}.pdf`,
        },
      }));
    };
    reader.readAsDataURL(file);
  };

  // Attach sample KYC file for specific doc
  const handleAttachKycFile = (
    docType: 'ppb_license' | 'superintendent_license' | 'incorporation_cert' | 'kra_pin',
    customFileName?: string
  ) => {
    const titles: Record<string, string> = {
      ppb_license: 'PPB_Premise_License_Certificate.pdf',
      superintendent_license: 'Superintendent_Annual_Practice_License.pdf',
      incorporation_cert: 'BRS_Certificate_of_Incorporation.pdf',
      kra_pin: 'KRA_PIN_Tax_Compliance_Certificate.pdf',
    };
    const sizes: Record<string, number> = {
      ppb_license: 480,
      superintendent_license: 320,
      incorporation_cert: 550,
      kra_pin: 210,
    };
    const fName = customFileName || titles[docType];

    const cleanTitle = (titles[docType] || '').replace(/[()\\\/]/g, ' ');
    const cleanFacility = (pharmacyName || 'AfyaConnect Partner Pharmacy').replace(/[()\\\/]/g, ' ');
    const cleanFile = (fName || '').replace(/[()\\\/]/g, ' ');
    const content = `BT /F1 14 Tf 50 720 Td (${cleanTitle}) Tj /F1 10 Tf 0 -28 Td (Republic of Kenya - Pharmacy and Poisons Board Cap 244 GPP Compliance) Tj 0 -20 Td (Facility: ${cleanFacility}) Tj 0 -18 Td (Document: ${cleanFile}) Tj 0 -18 Td (Verification: Official Verified Regulatory Compliance Document) Tj 0 -18 Td (Audit Timestamp: ${new Date().toISOString()}) Tj ET`;
    const streamLen = content.length;
    const pdf = `%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n5 0 obj\n<< /Length ${streamLen} >>\nstream\n${content}\nendstream\nendobj\nxref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000244 00000 n \n0000000330 00000 n \ntrailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${430 + streamLen}\n%%EOF`;
    const dataUrl = `data:application/pdf;base64,${btoa(pdf)}`;

    setKycDocs((prev) => ({
      ...prev,
      [docType]: {
        doc_type: docType,
        file_name: fName,
        file_size_kb: sizes[docType],
        data_url: dataUrl,
        mime_type: 'application/pdf',
        uploaded_at: new Date().toISOString(),
        document_url: `/docs/kyc/${docType}.pdf`,
      },
    }));
  };

  const handleRemoveKycFile = (docType: string) => {
    setKycDocs((prev) => {
      const updated = { ...prev };
      delete updated[docType];
      return updated;
    });
  };

  // M-Pesa STK Push Simulation & Query
  const handleInitiateMpesa = async () => {
    setErrorMsg(null);
    if (!mpesaPhone || mpesaPhone.length < 10) {
      setErrorMsg('Please input a valid Safaricom M-Pesa phone number (+254 7XX XXX XXX)');
      return;
    }

    try {
      setStkPushStep('prompt_sent');
      const res = await api.initiateMpesaStkPush({
        phone: mpesaPhone,
        amount_kes: currentPrice,
        pharmacy_name: pharmacyName || 'New Pharmacy',
      });
      setCheckoutRequestId(res.checkout_request_id);

      // Simulate verification query after short delay
      setTimeout(async () => {
        try {
          setStkPushStep('verifying');
          const queryRes = await api.queryMpesaPayment({
            checkout_request_id: res.checkout_request_id,
          });
          if (queryRes.status === 'COMPLETED') {
            setPaymentStatus('completed');
            setPaymentReference(queryRes.mpesa_receipt_number);
            setStkPushStep('confirmed');
          }
        } catch (err: any) {
          setErrorMsg(err.message || 'Payment query error');
          setStkPushStep('idle');
        }
      }, 1800);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to initiate M-Pesa STK Push');
      setStkPushStep('idle');
    }
  };

  // Card payment simulation
  const handleSimulateCardPayment = () => {
    setErrorMsg(null);
    setPaymentStatus('processing');
    setTimeout(() => {
      const cardRef = `CARD-${Math.floor(10000000 + Math.random() * 90000000)}`;
      setPaymentReference(cardRef);
      setPastedPaymentDetails(`CARD PAYMENT AUTHORIZED. Reference: ${cardRef}. Amount: KES ${currentPrice.toLocaleString()}. Card: **** 9481.`);
      setPaymentStatus('completed');
      setStkPushStep('confirmed');
    }, 1200);
  };

  const openAgreementReader = async (slug: 'facility-partner-terms' | 'facility-privacy-policy') => {
    const fallback = getDefaultPolicyBySlug(slug).version;
    setLegalReaderSlug(slug);
    setLegalReaderDoc(fallback);
    if (slug === 'facility-partner-terms') setHasOpenedTerms(true);
    if (slug === 'facility-privacy-policy') setHasOpenedPrivacy(true);
    try {
      const res = await fetch(`/api/legal/documents/${slug}`);
      if (res.ok) {
        const data = await res.json();
        if (data?.document) setLegalReaderDoc(data.document);
      }
    } catch {
      // Fallback default version already loaded
    }
  };

  const prefillSchedule3Fields = () => {
    if (!authorisedRepresentative.trim()) {
      setAuthorisedRepresentative((adminName || superintendentName || '').trim());
    }
    if (facilityType === 'pharmacy') {
      setSchedule1Category('Retail Pharmacy');
      if (representativeDesignation === 'Director / Facility Administrator' && superintendentName.trim()) {
        setRepresentativeDesignation('Superintendent Pharmacist / Director');
      }
    } else {
      const catSlug = (selectedCategory?.slug || '').toLowerCase();
      if (catSlug.includes('counsel') || catSlug.includes('psych')) {
        setSchedule1Category('Counselling and Therapy Centre');
      } else if (catSlug.includes('nutri') || catSlug.includes('diet')) {
        setSchedule1Category('Nutrition and Wellness Centre');
      } else if (practiceMode === 'individual') {
        setSchedule1Category('Independent Medical Practitioner');
        setRepresentativeDesignation('Independent Healthcare Practitioner');
      } else {
        setSchedule1Category('Professional or Multi-Professional Centre');
      }
    }
  };

  // Validate payment confirmation on Step 5 and advance cleanly to Step 6 (Mandatory Partner Legal Acceptance)
  const handleConfirmPaymentAndSubmit = async () => {
    setErrorMsg(null);
    if (!pastedPaymentDetails.trim()) {
      setErrorMsg('Please paste your payment confirmation details (M-Pesa SMS or Bank Transfer reference) into the slot provided.');
      return;
    }

    let ref = paymentReference;
    if (!ref) {
      const match = pastedPaymentDetails.match(/\b([A-Z0-9]{8,14})\b/i);
      ref = match ? match[1].toUpperCase() : `REF-${Date.now().toString().slice(-8)}`;
      setPaymentReference(ref);
    }
    setPaymentStatus('completed');
    setStkPushStep('confirmed');

    if (!kycDocs.ppb_license || !kycDocs.superintendent_license || !kycDocs.incorporation_cert || !kycDocs.kra_pin) {
      setErrorMsg('All 4 regulatory KYC documents must be uploaded in Step 4 before proceeding.');
      setStep(4);
      return;
    }

    prefillSchedule3Fields();
    setStep(6);
  };

  // Handler for applicant resubmitting corrected application
  const handleResubmitCorrectedApplication = async () => {
    if (!activatedResult?.pharmacy?.id) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await api.resubmitPharmacy(activatedResult.pharmacy.id, {
        kyc_documents: kycDocs,
        pasted_payment_confirmation: pastedPaymentDetails,
        payment: {
          reference: paymentReference || `REF-${Date.now().toString().slice(-8)}`,
          method: paymentMethod,
          phone_number: mpesaPhone,
          amount_kes: currentPrice,
          pasted_confirmation: pastedPaymentDetails,
        },
        superintendent_name: superintendentName,
        superintendent_reg_number: superintendentRegNumber,
        address,
      });

      setActivatedResult((prev) => prev ? { ...prev, pharmacy: res.pharmacy } : prev);
      setStatusCheckMessage('Application successfully corrected and resubmitted! It is now pending SuperAdmin review & approval.');
      setStep(7);
    } catch (err: any) {
      console.error('[Resubmission Error]', err);
      setErrorMsg(err.message || 'Failed to resubmit application. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Validation before changing steps
  const validateStep = (targetStep: number): boolean => {
    setErrorMsg(null);

    if (targetStep > 1) {
      if (!pharmacyName.trim()) {
        setErrorMsg(
          facilityType === 'professional_centre'
            ? practiceMode === 'individual'
              ? 'Practice / Clinic Trading Name is required.'
              : 'Professional Centre / Clinic Name is required.'
            : 'Pharmacy Facility Name is required.'
        );
        return false;
      }
      if (!regNumber.trim()) {
        setErrorMsg(
          facilityType === 'professional_centre'
            ? practiceMode === 'individual'
              ? 'Practice Permit / Practicing License Number is required.'
              : 'Healthcare Facility / Clinic License Number is required.'
            : 'PPB Premise Registration Number is required.'
        );
        return false;
      }
      if (!superintendentName.trim()) {
        setErrorMsg(
          facilityType === 'professional_centre'
            ? practiceMode === 'individual'
              ? 'Practitioner Full Name is required.'
              : 'Lead Practitioner / Clinical Director Name is required.'
            : 'Superintendent Pharmacist Name is required under PPB Cap 244.'
        );
        return false;
      }
      if (!superintendentRegNumber.trim()) {
        setErrorMsg(
          facilityType === 'professional_centre'
            ? `Lead Practitioner ${licensingBody} Board Registration Number is required.`
            : 'Superintendent PPB Practice Registration Number is required.'
        );
        return false;
      }
      if (!facilityPhone.trim() || facilityPhone.length < 9) {
        setErrorMsg('A valid official facility telephone number is required.');
        return false;
      }
      if (
        facilityType === 'professional_centre' &&
        !consultationModes.physical &&
        !consultationModes.phone &&
        !consultationModes.video &&
        !consultationModes.chat
      ) {
        setErrorMsg('Please select at least one consultation mode (Physical, Phone, Video, or Chat).');
        return false;
      }
    }

    if (targetStep > 2) {
      if (!adminName.trim()) {
        setErrorMsg(
          facilityType === 'professional_centre' && practiceMode === 'individual'
            ? 'Practitioner Full Name is required.'
            : 'Administrator Full Name is required.'
        );
        return false;
      }
      if (!adminEmail.trim() || !adminEmail.includes('@')) {
        setErrorMsg('A valid work email address is required for sign-in.');
        return false;
      }
      if (!adminPassword || adminPassword.length < 6) {
        setErrorMsg('A secure password (minimum 6 characters) is required.');
        return false;
      }
      if (adminPassword !== confirmPassword) {
        setErrorMsg('Passwords do not match. Please re-enter your password.');
        return false;
      }
      if (facilityType === 'professional_centre' && practiceMode === 'multi_professional') {
        if (hasSeparateClinicalDirector) {
          if (!clinicalDirectorName.trim()) {
            setErrorMsg('Clinical Director full name is required when appointing a separate Clinical Director.');
            return false;
          }
          if (!clinicalDirectorReg.trim()) {
            setErrorMsg('Clinical Director regulatory registration number is required.');
            return false;
          }
          if (!clinicalDirectorEmail.trim() || !clinicalDirectorEmail.includes('@')) {
            setErrorMsg('A valid work email is required for the separate Clinical Director login.');
            return false;
          }
          if (clinicalDirectorEmail.trim().toLowerCase() === adminEmail.trim().toLowerCase()) {
            setErrorMsg('Separate Clinical Director email must differ from the Administrator work email.');
            return false;
          }
          if (clinicalDirectorPassword && clinicalDirectorPassword.length < 6) {
            setErrorMsg('Clinical Director password must be at least 6 characters (or leave blank to use default).');
            return false;
          }
        }
        for (const ap of initialAdditionalPractitioners) {
          if (!ap.full_name.trim() || !ap.registration_number.trim()) {
            setErrorMsg('Each practitioner added to the initial roster requires both a Full Name and Board Registration Number.');
            return false;
          }
        }
      }
    }

    if (targetStep > 4) {
      // Step 4 is KYC: ALL 4 DOCUMENTS ARE MANDATORY
      const hasPpb = !!kycDocs.ppb_license;
      const hasSupt = !!kycDocs.superintendent_license;
      const hasBrs = !!kycDocs.incorporation_cert;
      const hasKra = !!kycDocs.kra_pin;

      if (!hasPpb || !hasSupt || !hasBrs || !hasKra) {
        setErrorMsg(
          `MANDATORY KYC REQUIREMENT: All 4 regulatory documents (${kycLabels.doc1Short}, ${kycLabels.doc2Short}, ${kycLabels.doc3Short}, and ${kycLabels.doc4Short}) must be uploaded before proceeding to payment.`
        );
        return false;
      }
    }

    if (targetStep > 5) {
      if (effectiveFreeTrial) {
        return true;
      }
      if (paymentMethod === 'card') {
        setErrorMsg('Debit / Credit Card channel is coming soon. Please complete your subscription activation via Lipa Na M-Pesa or Bank Transfer.');
        return false;
      }
      // Step 5 is Payment: Payment confirmation details or reference required
      if (!pastedPaymentDetails.trim() && !paymentReference) {
        setErrorMsg(
          'MANDATORY PAYMENT REQUIREMENT: Subscription payment confirmation details or transaction reference must be provided before your application can be submitted.'
        );
        return false;
      }
    }

    return true;
  };

  const handleNext = () => {
    if (step === 5) {
      if (effectiveFreeTrial) {
        setPaymentStatus('completed');
        setPaymentReference(`TRIAL-${Date.now().toString().slice(-6)}`);
        prefillSchedule3Fields();
        setStep(6);
        return;
      }
      if (pastedPaymentDetails.trim() || paymentReference) {
        handleConfirmPaymentAndSubmit();
        return;
      }
    }
    if (validateStep(step + 1)) {
      if (step === 1 && facilityType === 'professional_centre' && practiceMode === 'individual') {
        if (!adminName.trim() && superintendentName.trim()) {
          setAdminName(superintendentName.trim());
        }
        if ((!adminPhone.trim() || adminPhone.trim() === '+254 7') && facilityPhone.trim().length >= 9) {
          setAdminPhone(facilityPhone.trim());
        }
        if (!adminEmail.trim() && facilityEmail.trim()) {
          setAdminEmail(facilityEmail.trim());
        }
      }
      if (step + 1 === 6) prefillSchedule3Fields();
      setStep((prev) => Math.min(prev + 1, 6));
    }
  };

  const handlePrev = () => {
    setErrorMsg(null);
    setStep((prev) => Math.max(prev - 1, 1));
  };

  // Final submission and profile activation
  const handleFinalSubmit = async () => {
    setErrorMsg(null);

    if (!agreePpbCompliance || !agreeOdpcPrivacy || !agreeProviderDpa) {
      setErrorMsg(
        'Please accept the Partner Terms of Service (v1.0), Facility Privacy Policy & Data Protection Notice (v1.0), and the Provider Data Processing Agreement (DPA v1.0).'
      );
      return;
    }

    if (!authorisedRepresentative.trim() || !representativeDesignation.trim() || !electronicSignature.trim()) {
      setErrorMsg(
        'Schedule 3 Partner Acceptance requires Authorised Representative full name, Designation, and typed Electronic Signature.'
      );
      return;
    }

    if (paymentStatus !== 'completed' || !paymentReference) {
      setErrorMsg('Payment must be confirmed before profile activation.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        name: pharmacyName.trim(),
        registration_number: regNumber.trim(),
        phone: facilityPhone.trim(),
        email: facilityEmail.trim() || adminEmail.trim(),
        address: [buildingStreet.trim(), landmark.trim(), townEstate.trim(), subCounty.trim(), address.trim()].filter(Boolean).join(', ') || address.trim() || 'Main Dispensary, Kenya',
        county,
        sub_county: subCounty.trim(),
        town_estate: townEstate.trim(),
        building_street: buildingStreet.trim(),
        landmark: landmark.trim(),
        plus_code: plusCode.trim(),
        latitude: Number(latitude) || -1.2618,
        longitude: Number(longitude) || 36.8041,
        delivery_radius_km: Number(deliveryRadiusKm) || 10,
        is_24_hours: is24Hours,
        delivery_available: deliveryAvailable,
        delivery_fee: Number(deliveryFeeKes) || 150,
        superintendent_name: superintendentName.trim(),
        superintendent_reg_number: superintendentRegNumber.trim(),
        subscription_plan: selectedPlan,
        subscription_plan_code: facilityType === 'professional_centre' ? selectedPlan : undefined,
        start_free_trial: effectiveFreeTrial,
        billing_cycle: billingCycle,
        admin_name: adminName.trim(),
        admin_email: adminEmail.trim().toLowerCase(),
        admin_phone: adminPhone.trim() || facilityPhone.trim(),
        admin_password: adminPassword,
        kyc_documents: kycDocs,
        tax_invoicing_profile: {
          legal_business_name: pharmacyName.trim(),
          kra_pin: kraPinNumber.trim().toUpperCase(),
          vat_registered: vatRegistered,
          vat_registration_number: vatRegistrationNumber.trim() || undefined,
          default_vat_classification: vatClassification,
          etims_participation_status: etimsParticipationStatus,
          etims_control_unit_number: etimsControlUnitNumber.trim() || undefined,
        },
        dpa_accepted: agreeProviderDpa,
        partner_acceptance: {
          terms_accepted: agreePpbCompliance,
          privacy_accepted: agreeOdpcPrivacy,
          dpa_accepted: agreeProviderDpa,
          schedule1_facility_category: schedule1Category,
          authorised_representative: authorisedRepresentative.trim(),
          designation: representativeDesignation.trim(),
          official_email: (adminEmail || facilityEmail).trim().toLowerCase(),
          electronic_signature: electronicSignature.trim(),
          declarations_confirmed: {
            authorised_to_represent: agreePpbCompliance,
            accurate_documents_supplied: agreePpbCompliance,
            licences_held_or_obtained_before_activation: agreePpbCompliance,
            read_understood_partner_terms: agreePpbCompliance,
            agrees_category_obligations: agreePpbCompliance,
            acknowledges_privacy_and_dpa: agreeOdpcPrivacy && agreeProviderDpa,
          },
        },
        payment: effectiveFreeTrial
          ? {
              reference: paymentReference || `TRIAL-${Date.now().toString().slice(-6)}`,
              method: 'mpesa',
              phone_number: adminPhone.trim() || facilityPhone.trim(),
              amount_kes: 0,
              pasted_confirmation: 'FREE_TRIAL',
              confirmation_notes: 'Started Free Trial upon onboarding',
              status: 'trial',
            }
          : {
              reference: paymentReference,
              method: paymentMethod,
              phone_number: mpesaPhone,
              amount_kes: currentPrice,
              pasted_confirmation: pastedPaymentDetails.trim(),
              confirmation_notes: pastedPaymentDetails.trim(),
              status: 'completed',
            },
        ...(facilityType === 'professional_centre'
          ? {
              facility_type: 'professional_centre' as FacilityTypeCode,
              practice_mode: practiceMode,
              primary_category_id: primaryCategoryId,
              licensing_body: licensingBody,
              category_id: primaryCategoryId,
              years_experience: Number(yearsExperience) || 5,
              practitioner_profile: {
                full_name: superintendentName.trim() || adminName.trim(),
                category_id: primaryCategoryId,
                licensing_body: licensingBody,
                registration_number: superintendentRegNumber.trim() || regNumber.trim(),
                qualifications: practitionerQualifications
                  .split(',')
                  .map((q) => q.trim())
                  .filter(Boolean),
                bio: practitionerBio.trim() || undefined,
                years_experience: Number(yearsExperience) || 5,
                consultation_fee_kes: Math.max(0, Number(consultationFeeKes) || 1500),
                physical_enabled: consultationModes.physical,
                phone_enabled: consultationModes.phone,
                video_enabled: consultationModes.video,
                chat_enabled: consultationModes.chat,
              },
              ...(practiceMode === 'multi_professional' && hasSeparateClinicalDirector && clinicalDirectorName.trim()
                ? {
                    clinical_director: {
                      name: clinicalDirectorName.trim(),
                      category_id: clinicalDirectorCategoryId || primaryCategoryId,
                      licensing_body: clinicalDirectorBody || licensingBody,
                      registration_number: clinicalDirectorReg.trim() || superintendentRegNumber.trim(),
                      email: clinicalDirectorEmail.trim().toLowerCase() || undefined,
                      phone: clinicalDirectorPhone.trim() || adminPhone.trim() || facilityPhone.trim(),
                      password: clinicalDirectorPassword.trim() || undefined,
                    },
                  }
                : {}),
              ...(practiceMode === 'multi_professional' && initialAdditionalPractitioners.length > 0
                ? {
                    additional_practitioners: initialAdditionalPractitioners
                      .filter((ap) => ap.full_name.trim())
                      .map((ap) => ({
                        full_name: ap.full_name.trim(),
                        category_id: ap.category_id,
                        licensing_body: ap.licensing_body,
                        registration_number: ap.registration_number.trim() || 'PENDING',
                        consultation_fee_kes: Math.max(0, Number(ap.consultation_fee_kes) || 1500),
                        email: ap.email.trim().toLowerCase() || undefined,
                        phone: ap.phone.trim() || facilityPhone.trim(),
                      })),
                  }
                : {}),
            }
          : { facility_type: 'pharmacy' as FacilityTypeCode }),
      };

      const bot_defense = await botDefense.consumeAndRefreshPayload();
      const payloadWithDefense = { ...payload, bot_defense };

      const result =
        facilityType === 'professional_centre'
          ? await api.registerFacility(payloadWithDefense)
          : await api.selfSignupPharmacy(payloadWithDefense);
      setActivatedResult(result);
      setStep(7); // Move to celebration success screen
    } catch (err: any) {
      botDefense.handleAuthError(err);
      console.error('[Self Sign-Up Error]', err);
      setErrorMsg(err.message || 'Registration failed. Please check inputs and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const kycUploadedCount = ['ppb_license', 'superintendent_license', 'incorporation_cert', 'kra_pin'].filter(
    (k) => !!kycDocs[k]
  ).length;

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-6 animate-in fade-in">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl max-w-4xl w-full border border-slate-700/40 overflow-hidden flex flex-col max-h-[95dvh] sm:max-h-[92vh]">
        {/* Top Header */}
        <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-emerald-950 text-white p-5 sm:p-6 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 flex items-center justify-center font-bold text-white text-lg shadow-md">
              A
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white">
                  {facilityType === 'professional_centre'
                    ? 'Professional Centre Self Sign-Up & Activation'
                    : 'Facility Self Sign-Up & Activation'}
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold uppercase">
                  {facilityType === 'professional_centre'
                    ? practiceMode === 'individual'
                      ? 'Individual Practice'
                      : 'Corporate /Multi-Professional Centre'
                    : 'Pharmacy Facility'}
                </span>
              </div>
              <p className="text-xs text-slate-300">
                {facilityType === 'professional_centre'
                  ? 'Register your individual practice or multi-professional clinic · Mandatory KYC & SuperAdmin verification required'
                  : 'Self-register your healthcare facility · Mandatory KYC & Payment required before profile activation'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Step Indicator Progress Bar (Steps 1 to 6) */}
        {step <= 6 && (
          <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 shrink-0">
            <div className="flex items-center justify-between max-w-3xl mx-auto text-xs">
              {[
                {
                  num: 1,
                  label:
                    facilityType === 'professional_centre'
                      ? practiceMode === 'individual'
                        ? 'Practice Info'
                        : 'Centre Info'
                      : 'Facility Info',
                  icon: Building2,
                },
                {
                  num: 2,
                  label:
                    facilityType === 'professional_centre'
                      ? practiceMode === 'individual'
                        ? 'Practitioner'
                        : 'Centre Admin'
                      : 'Admin User',
                  icon: UserCheck,
                },
                { num: 3, label: 'Subscription', icon: Package },
                { num: 4, label: 'KYC Upload (4/4)', icon: FileCheck },
                { num: 5, label: 'Payment', icon: CreditCard },
                { num: 6, label: 'Activation', icon: ShieldCheck },
              ].map((s) => {
                const Icon = s.icon;
                const isCurrent = step === s.num;
                const isDone = step > s.num;
                return (
                  <div
                    key={s.num}
                    className={`flex items-center gap-1.5 ${
                      isCurrent
                        ? 'text-emerald-700 font-bold'
                        : isDone
                        ? 'text-slate-700 font-medium'
                        : 'text-slate-400'
                    }`}
                  >
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold transition-all ${
                        isCurrent
                          ? 'bg-emerald-600 text-white shadow-xs ring-2 ring-emerald-400/40'
                          : isDone
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-500'
                      }`}
                    >
                      {isDone ? <Check className="w-3.5 h-3.5" /> : s.num}
                    </div>
                    <span className="hidden md:inline text-[11px]">{s.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Error notification */}
        {errorMsg && (
          <div className="mx-6 mt-4 p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2.5 shadow-xs">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <span className="font-semibold">Action Required: </span>
              {errorMsg}
            </div>
            <button
              onClick={() => setErrorMsg(null)}
              className="text-rose-500 hover:text-rose-700 cursor-pointer text-xs"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Correction Feedback Sticky Banner when in amendment mode */}
        {step <= 6 && activatedResult?.pharmacy?.approval_status === 'rejected' && (
          <div className="mx-6 mt-4 p-4 bg-rose-50/95 border-2 border-rose-300 rounded-xl text-xs text-rose-950 space-y-2 shadow-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-rose-900">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                <span>Application Under Correction · SuperAdmin Review Feedback:</span>
              </div>
              <button
                type="button"
                onClick={handleResubmitCorrectedApplication}
                disabled={isSubmitting}
                className="py-1 px-3 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg text-[11px] transition-colors flex items-center gap-1 cursor-pointer shadow-xs"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Resubmit Application</span>
              </button>
            </div>
            <div className="p-2.5 bg-white rounded border border-rose-200 font-mono text-[11px] text-rose-950 whitespace-pre-wrap leading-relaxed">
              {activatedResult.pharmacy.rejection_reason || 'Please correct the flagged documents or payment information.'}
            </div>
          </div>
        )}

        {/* Modal Scrollable Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6 text-xs text-slate-700">
          {/* STEP 1: Facility Classification & Information */}
          {step === 1 && (
            <div className="space-y-5 animate-in fade-in">
              {/* Facility Category Selector (A. Pharmacy Facility vs B. Professional Centre) */}
              <div className="space-y-3">
                <div className="border-b border-slate-200 pb-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Select Facility Classification</h3>
                    <p className="text-[11px] text-slate-500">
                      Choose whether you are registering a Pharmacy Facility or a Healthcare Professional Centre.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {/* A. PHARMACY FACILITY */}
                  <button
                    type="button"
                    onClick={() => {
                      setFacilityType('pharmacy');
                      setHasChosenClassification(true);
                    }}
                    className={`p-4 rounded-xl border text-left transition-all cursor-pointer space-y-2 ${
                      facilityType === 'pharmacy'
                        ? 'border-emerald-600 bg-emerald-50/60 ring-1 ring-emerald-500'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                        <Building2 className="w-4 h-4 text-emerald-600" />
                        <span>A. Pharmacy Facility</span>
                      </div>
                      {facilityType === 'pharmacy' && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      For pharmacy owners, pharmacists and pharmacy assistants. Includes inventory, Rx &amp; OTC orders, delivery dispatch, financials, and corporate billing.
                    </p>
                  </button>

                  {/* B. PROFESSIONAL CENTRE */}
                  <button
                    type="button"
                    onClick={() => {
                      setFacilityType('professional_centre');
                      setHasChosenClassification(true);
                    }}
                    className={`p-4 rounded-xl border text-left transition-all cursor-pointer space-y-2 ${
                      facilityType === 'professional_centre'
                        ? 'border-cyan-600 bg-cyan-50/50 ring-1 ring-cyan-500'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                        <Stethoscope className="w-4 h-4 text-cyan-700" />
                        <span>B. Professional Centre</span>
                      </div>
                      {facilityType === 'professional_centre' && (
                        <CheckCircle2 className="w-4 h-4 text-cyan-700 shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      For Independent/corporate practitioners, healthcare and wellness centres, and clinics providers looking to grow and manage their services. Offer in-person and virtual consultations through phone, video and chat, alongside corporate wellness programmes — all from one connected platform.
                    </p>
                  </button>
                </div>

                {facilityType === 'professional_centre' && (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-4">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="block font-bold text-slate-900 text-xs">
                          Select Registration Mode <span className="text-rose-500">*</span>
                        </label>
                        <span className="text-[10px] font-medium text-cyan-800 bg-cyan-50 border border-cyan-200 px-2 py-0.5 rounded">
                          Adaptive Onboarding Workflow
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => setPracticeMode('individual')}
                          className={`p-3 rounded-xl border text-left transition-all cursor-pointer space-y-1 ${
                            practiceMode === 'individual'
                              ? 'border-cyan-600 bg-white ring-1 ring-cyan-500 shadow-xs'
                              : 'border-slate-200 bg-white/70 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 font-bold text-xs text-slate-900">
                              <User className="w-4 h-4 text-cyan-700" />
                              <span>Individual Professional Practice</span>
                            </div>
                            {practiceMode === 'individual' && (
                              <CheckCircle2 className="w-4 h-4 text-cyan-700 shrink-0" />
                            )}
                          </div>
                          <p className="text-[11px] text-slate-600 leading-snug">
                            For independent doctors, clinical officers, pharmacists, nutritionists, counsellors, and psychologists registering their own practice.
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => setPracticeMode('multi_professional')}
                          className={`p-3 rounded-xl border text-left transition-all cursor-pointer space-y-1 ${
                            practiceMode === 'multi_professional'
                              ? 'border-cyan-600 bg-white ring-1 ring-cyan-500 shadow-xs'
                              : 'border-slate-200 bg-white/70 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 font-bold text-xs text-slate-900">
                              <Users className="w-4 h-4 text-cyan-700" />
                              <span>Corporate /Multi-Professional Centre</span>
                            </div>
                            {practiceMode === 'multi_professional' && (
                              <CheckCircle2 className="w-4 h-4 text-cyan-700 shrink-0" />
                            )}
                          </div>
                          <p className="text-[11px] text-slate-600 leading-snug">
                            For clinics, medical centres, and wellness hubs onboarding multiple practitioners across specialties with a Centre Administrator.
                          </p>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1 border-t border-slate-200/80">
                      <div>
                        <label className="block font-semibold text-slate-800 mb-1">
                          {practiceMode === 'individual'
                            ? 'Practitioner Discipline / Category'
                            : 'Primary Clinical Discipline / Category'}{' '}
                          <span className="text-rose-500">*</span>
                        </label>
                        <select
                          value={primaryCategoryId}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            setPrimaryCategoryId(nextId);
                            const matched = professionalCategories.find((c) => c.id === nextId);
                            if (matched?.licensing_body) {
                              setLicensingBody(matched.licensing_body);
                            }
                          }}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-900 font-medium"
                        >
                          {professionalCategories.filter((c) => c.is_active !== false).map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.name}
                            </option>
                          ))}
                        </select>
                        <p className="text-[10px] text-slate-500 mt-1">
                          Supports all AfyaConnect clinical &amp; wellness disciplines (dynamically managed by SuperAdmin).
                        </p>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-800 mb-1">
                          Primary Licensing / Regulatory Body <span className="text-rose-500">*</span>
                        </label>
                        <select
                          value={licensingBody}
                          onChange={(e) => setLicensingBody(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-900 font-medium"
                        >
                          {selectedCategory?.licensing_body &&
                            ![
                              'KMPDC',
                              'PPB',
                              'COC',
                              'KNDI',
                              'KCPA',
                              'KCPA / Psychologists Board',
                              'C&P Board',
                              'Other Regulatory Council',
                            ].includes(selectedCategory.licensing_body) && (
                              <option value={selectedCategory.licensing_body}>
                                {selectedCategory.licensing_body} ({selectedCategory.name})
                              </option>
                            )}
                          <option value="KMPDC">KMPDC (Medical Practitioners &amp; Dentists)</option>
                          <option value="PPB">PPB (Clinical Pharmacists)</option>
                          <option value="COC">Clinical Officers Council (COC)</option>
                          <option value="KNDI">KNDI (Nutritionists &amp; Dietitians)</option>
                          <option value="KCPA">KCPA (Counsellors)</option>
                          <option value="KCPA / Psychologists Board">KCPA / Psychologists Board</option>
                          <option value="C&P Board">Counsellors &amp; Psychologists Board</option>
                          <option value="Other Regulatory Council">Other Health Regulatory Council</option>
                        </select>
                        <p className="text-[10px] text-slate-500 mt-1">
                          Auto-matched to your selected discipline; adjust if your practice holds dual licensing.
                        </p>
                      </div>
                    </div>

                    {practiceMode === 'multi_professional' && (
                      <div className="p-3 bg-white border border-cyan-200 rounded-lg text-[11px] text-slate-700 leading-relaxed">
                        <span className="font-bold text-slate-900">One Organisation Account &amp; Subscription:</span>{' '}
                        Register once as a Professional Centre to manage your <span className="font-semibold">Facility Administrator</span>,{' '}
                        <span className="font-semibold">Clinical Director</span>, and multiple independently licensed practitioners (Doctors, Clinical Officers, Counsellors, Psychologists, Nutritionists, Clinical Pharmacists) under a unified account.
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="border-b border-slate-200 pb-3">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  {facilityType === 'professional_centre' ? (
                    <Stethoscope className="w-5 h-5 text-cyan-700" />
                  ) : (
                    <Building2 className="w-5 h-5 text-emerald-600" />
                  )}
                  <span>
                    {facilityType === 'professional_centre'
                      ? practiceMode === 'individual'
                        ? 'Step 1: Individual Practice & Practitioner Licensing'
                        : 'Step 1: Professional Centre & Clinic Licensing'
                      : 'Step 1: Pharmacy Facility & PPB Licensing Details'}
                  </span>
                </h3>
                <p className="text-slate-500 text-xs mt-0.5">
                  {facilityType === 'professional_centre'
                    ? practiceMode === 'individual'
                      ? `Enter your independent practice trading name, ${licensingBody} practicing license, consultation preferences, and location.`
                      : `Enter your clinic or healthcare centre registration details, lead clinical director license (${licensingBody}), consultation modes, and location.`
                    : 'Enter official pharmacy premise details as recorded with the Kenya Pharmacy and Poisons Board (PPB).'}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    {facilityType === 'professional_centre'
                      ? practiceMode === 'individual'
                        ? 'Practice / Clinic Trading Name'
                        : 'Professional Centre / Clinic Name'
                      : 'Pharmacy Facility Name'}{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={pharmacyName}
                    onChange={(e) => setPharmacyName(e.target.value)}
                    placeholder={
                      facilityType === 'professional_centre'
                        ? practiceMode === 'individual'
                          ? 'e.g. Dr. Jane Kamau Medical & Wellness Practice'
                          : 'e.g. Amani Specialist Medical & Wellness Centre'
                        : 'e.g. Goodlife Apex Chemist'
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                    required
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    {facilityType === 'professional_centre'
                      ? practiceMode === 'individual'
                        ? 'Public name shown to patients and corporate wellness clients.'
                        : 'Registered clinic, medical centre, or wellness hub trading name.'
                      : 'Official registered premise trading name.'}
                  </p>
                </div>

                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    {facilityType === 'professional_centre'
                      ? practiceMode === 'individual'
                        ? 'Practice Permit / Practicing License Number'
                        : 'Clinic / Facility License Number'
                      : 'PPB Premise Registration Number'}{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={regNumber}
                    onChange={(e) => setRegNumber(e.target.value)}
                    placeholder={
                      facilityType === 'professional_centre'
                        ? practiceMode === 'individual'
                          ? `e.g. ${licensingBody}/PRAC/2026/402`
                          : `e.g. ${licensingBody}/FAC/2026/402`
                        : 'e.g. PPB/RET/2026/8941'
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                    required
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    {facilityType === 'professional_centre'
                      ? `Valid regulatory practice or facility permit ID (${licensingBody}).`
                      : 'Valid Pharmacy & Poisons Board premise license ID.'}
                  </p>
                </div>

                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    {facilityType === 'professional_centre'
                      ? practiceMode === 'individual'
                        ? 'Practitioner Full Name'
                        : 'Lead Practitioner / Clinical Director Name'
                      : 'Superintendent Pharmacist Full Name'}{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={superintendentName}
                    onChange={(e) => setSuperintendentName(e.target.value)}
                    placeholder={facilityType === 'professional_centre' ? 'e.g. Dr. Jane Wanjiku Kamau' : 'e.g. Dr. Sarah Muthoni Mwangi'}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                    required
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    {facilityType === 'professional_centre'
                      ? practiceMode === 'individual'
                        ? 'Your legal practitioner name as shown on your regulatory license (auto-fills your Step 2 profile).'
                        : 'Clinically responsible practitioner (additional clinicians can be added from your Centre Dashboard after approval).'
                      : 'Legally responsible supervising pharmacist under Cap 244.'}
                  </p>
                </div>

                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    {facilityType === 'professional_centre'
                      ? `${licensingBody} Board Registration Number`
                      : 'Superintendent PPB Practice Number'}{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={superintendentRegNumber}
                    onChange={(e) => setSuperintendentRegNumber(e.target.value)}
                    placeholder={facilityType === 'professional_centre' ? 'e.g. A12345 / REG-2026' : 'e.g. PS/9482/2026'}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                    required
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Annual practicing license number verified by SuperAdmin before public listing.</p>
                </div>

                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Official Facility Phone <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={facilityPhone}
                      onChange={(e) => setFacilityPhone(e.target.value)}
                      placeholder="+254 7XX XXX XXX"
                      className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                      required
                    />
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">Direct contact line for patient inquiries and deliveries.</p>
                </div>

                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Official Facility Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="email"
                      value={facilityEmail}
                      onChange={(e) => setFacilityEmail(e.target.value)}
                      placeholder="info@pharmacy.co.ke"
                      className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">Official inbox for digital prescriptions and notices.</p>
                </div>
              </div>

              {/* Comprehensive Geolocation & Location Identifiers Section */}
              <div className="mt-4 pt-4 border-t border-slate-200 space-y-4">
                <div className="bg-emerald-50/60 border border-emerald-200/80 rounded-xl p-3.5">
                  <div className="flex items-start gap-2.5">
                    <div className="p-1.5 bg-emerald-600 text-white rounded-lg shrink-0 mt-0.5">
                      <Compass className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                        <span>Precise Physical Location &amp; Customer Geolocation Identifiers</span>
                        <span className="text-[10px] bg-emerald-100 text-emerald-800 font-semibold px-2 py-0.5 rounded-full">
                          Enables Patient "Near Me" Search
                        </span>
                      </h4>
                      <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                        {facilityType === 'professional_centre'
                          ? 'In Kenya, patients rely on prominent landmarks, estates, and GPS coordinates to find your clinic or consultation rooms for in-person appointments.'
                          : 'In Kenya, customers and delivery couriers rely on prominent landmarks, estates, and GPS coordinates to find your dispensary. Fill in these identifiers to optimize patient discovery.'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block font-semibold text-slate-800">
                        County <span className="text-rose-500">*</span>
                      </label>
                      <span className="text-[10px] text-emerald-700 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                        47 Counties
                      </span>
                    </div>
                    <select
                      value={county}
                      onChange={(e) => {
                        const newCounty = e.target.value;
                        setCounty(newCounty);
                        const subs = getSubCountiesForCounty(newCounty);
                        if (subs && subs.length > 0) {
                          setSubCounty(subs[0]);
                          const presets = SUB_COUNTY_ESTATES_PRESETS[subs[0]];
                          if (presets && presets.length > 0) {
                            setTownEstate(presets[0]);
                          }
                        }
                      }}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:ring-1 focus:ring-emerald-500 focus:outline-none bg-white font-medium"
                    >
                      {KENYA_COUNTIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block font-semibold text-slate-800">
                        Sub-County / Constituency <span className="text-rose-500">*</span>
                      </label>
                      <span className="text-[10px] text-slate-500 font-mono">
                        {getSubCountiesForCounty(county).length} Sub-Counties
                      </span>
                    </div>
                    <select
                      value={subCounty}
                      onChange={(e) => {
                        const newSub = e.target.value;
                        setSubCounty(newSub);
                        const presets = SUB_COUNTY_ESTATES_PRESETS[newSub];
                        if (presets && presets.length > 0) {
                          setTownEstate(presets[0]);
                        }
                      }}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:ring-1 focus:ring-emerald-500 focus:outline-none bg-white font-medium"
                      required
                    >
                      <option value="">-- Select Sub-County / Constituency --</option>
                      {getSubCountiesForCounty(county).map((sc) => (
                        <option key={sc} value={sc}>
                          {sc}
                        </option>
                      ))}
                      {subCounty && !getSubCountiesForCounty(county).includes(subCounty) && (
                        <option value={subCounty}>{subCounty} (Custom / Other)</option>
                      )}
                    </select>
                    <p className="text-[10px] text-slate-400 mt-1">Official constituency or municipal sub-county zone.</p>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block font-semibold text-slate-800">
                        Town / Estate / Neighborhood <span className="text-rose-500">*</span>
                      </label>
                      <span className="text-[10px] text-slate-400">Autofill or custom</span>
                    </div>
                    <input
                      type="text"
                      list="estate-suggestions"
                      value={townEstate}
                      onChange={(e) => setTownEstate(e.target.value)}
                      placeholder="e.g. Westlands Commercial Area, Parklands..."
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:ring-1 focus:ring-emerald-500 focus:outline-none bg-white"
                      required
                    />
                    <datalist id="estate-suggestions">
                      {(SUB_COUNTY_ESTATES_PRESETS[subCounty] || []).map((est) => (
                        <option key={est} value={est} />
                      ))}
                    </datalist>
                    <p className="text-[10px] text-slate-400 mt-1">Specific residential or commercial neighborhood.</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      Building, Street &amp; Floor <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={buildingStreet}
                      onChange={(e) => {
                        setBuildingStreet(e.target.value);
                        if (!address) setAddress(e.target.value);
                      }}
                      placeholder="e.g. Sarit Centre, Ground Floor, Mpaka Road"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                      required
                    />
                    <p className="text-[10px] text-slate-400 mt-1">Building name, floor / door number, and street / avenue name.</p>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      Prominent Landmark / Navigation Cue <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Compass className="w-4 h-4 text-emerald-600 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={landmark}
                        onChange={(e) => setLandmark(e.target.value)}
                        placeholder="e.g. Opposite Sarit Centre, next to TotalEnergies Petrol Station"
                        className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                        required
                      />
                    </div>
                    <p className="text-[10px] text-emerald-700 font-medium mt-1">
                      ★ Highlighted to patients in search cards for easy physical navigation.
                    </p>
                  </div>
                </div>

                {/* GPS Coordinates & Auto-Geolocate Module */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-emerald-600" />
                      <span className="font-bold text-slate-900 text-xs">Exact GPS Coordinates &amp; Map Pin</span>
                      <span className="text-[10px] text-slate-500">(Auto-calculates patient distance)</span>
                    </div>

                    <button
                      type="button"
                      onClick={handleAutoDetectGps}
                      disabled={isDetectingGps}
                      className="py-1.5 px-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto shadow-2xs"
                    >
                      <Crosshair className={`w-3.5 h-3.5 ${isDetectingGps ? 'animate-spin' : ''}`} />
                      <span>{isDetectingGps ? 'Detecting GPS...' : 'Auto-Detect Current GPS Coordinates'}</span>
                    </button>
                  </div>

                  {gpsStatusMsg && (
                    <div className="text-[11px] p-2 rounded bg-emerald-100/70 border border-emerald-300/80 text-emerald-900 flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>{gpsStatusMsg}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">Latitude</label>
                      <input
                        type="number"
                        step="0.00001"
                        value={latitude}
                        onChange={(e) => setLatitude(e.target.value)}
                        placeholder="-1.2618"
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs bg-white text-slate-900 font-mono focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">Longitude</label>
                      <input
                        type="number"
                        step="0.00001"
                        value={longitude}
                        onChange={(e) => setLongitude(e.target.value)}
                        placeholder="36.8041"
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs bg-white text-slate-900 font-mono focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                        Google Plus Code / Digital Code
                      </label>
                      <input
                        type="text"
                        value={plusCode}
                        onChange={(e) => setPlusCode(e.target.value)}
                        placeholder="e.g. 877C+4M Nairobi"
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs bg-white text-slate-900 focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                  </div>

                  {/* Preset Locations */}
                  <div>
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                      Quick City Presets (Click to autofill coordinates &amp; zone):
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {PRESET_LOCATIONS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => handleApplyPreset(preset)}
                          className="text-[10px] px-2 py-1 bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border border-slate-200 hover:border-emerald-300 rounded-md transition-colors cursor-pointer"
                        >
                          📍 {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Adaptive Service & Operations Parameters */}
                {facilityType === 'professional_centre' ? (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-1">
                    {/* Consultation Channels Offered */}
                    <div className="border border-slate-200 rounded-xl p-3.5 bg-white space-y-2">
                      <label className="block font-bold text-slate-900 text-xs">
                        Consultation Modes Offered <span className="text-rose-500">*</span>
                      </label>
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 font-medium">
                          <input
                            type="checkbox"
                            checked={consultationModes.physical}
                            onChange={(e) => setConsultationModes((m) => ({ ...m, physical: e.target.checked }))}
                            className="w-3.5 h-3.5 text-cyan-700 rounded border-slate-300"
                          />
                          <MapPin className="w-3 h-3 text-cyan-700 shrink-0" />
                          <span>In-Person</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 font-medium">
                          <input
                            type="checkbox"
                            checked={consultationModes.phone}
                            onChange={(e) => setConsultationModes((m) => ({ ...m, phone: e.target.checked }))}
                            className="w-3.5 h-3.5 text-cyan-700 rounded border-slate-300"
                          />
                          <Phone className="w-3 h-3 text-cyan-700 shrink-0" />
                          <span>Phone Call</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 font-medium">
                          <input
                            type="checkbox"
                            checked={consultationModes.video}
                            onChange={(e) => setConsultationModes((m) => ({ ...m, video: e.target.checked }))}
                            className="w-3.5 h-3.5 text-cyan-700 rounded border-slate-300"
                          />
                          <Video className="w-3 h-3 text-cyan-700 shrink-0" />
                          <span>Video</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 font-medium">
                          <input
                            type="checkbox"
                            checked={consultationModes.chat}
                            onChange={(e) => setConsultationModes((m) => ({ ...m, chat: e.target.checked }))}
                            className="w-3.5 h-3.5 text-cyan-700 rounded border-slate-300"
                          />
                          <MessageSquare className="w-3 h-3 text-cyan-700 shrink-0" />
                          <span>Live Chat</span>
                        </label>
                      </div>
                      <p className="text-[10px] text-slate-400">
                        Patients &amp; corporate members can book these consultation channels.
                      </p>
                    </div>

                    {/* Consultation Fee & Experience */}
                    <div className="border border-slate-200 rounded-xl p-3.5 bg-white space-y-2">
                      <label className="block font-bold text-slate-900 text-xs">
                        Consultation Fee &amp; Experience
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <span className="text-[10px] text-slate-500 block mb-0.5">Standard Fee (KES)</span>
                          <input
                            type="number"
                            min={0}
                            value={consultationFeeKes}
                            onChange={(e) => setConsultationFeeKes(Math.max(0, Number(e.target.value)))}
                            className="w-full px-2 py-1 border border-slate-300 rounded text-xs text-slate-900 font-bold"
                          />
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 block mb-0.5">Years Experience</span>
                          <input
                            type="number"
                            min={0}
                            max={60}
                            value={yearsExperience}
                            onChange={(e) => setYearsExperience(Math.max(0, Number(e.target.value)))}
                            className="w-full px-2 py-1 border border-slate-300 rounded text-xs text-slate-900 font-bold"
                          />
                        </div>
                      </div>
                      <p className="text-[10px] text-slate-400">
                        You can customize per-service &amp; per-clinician fees anytime inside your dashboard.
                      </p>
                    </div>

                    {/* Qualifications & Operating Hours */}
                    <div className="border border-slate-200 rounded-xl p-3.5 bg-white space-y-2">
                      <label className="block font-bold text-slate-900 text-xs flex items-center gap-1.5">
                        <Award className="w-3.5 h-3.5 text-cyan-700" />
                        <span>Qualifications &amp; Clinic Hours</span>
                      </label>
                      <input
                        type="text"
                        value={practitionerQualifications}
                        onChange={(e) => setPractitionerQualifications(e.target.value)}
                        placeholder="e.g. MBChB, MMed, MSc Counselling"
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs text-slate-900 bg-white"
                      />
                      <label className="flex items-center gap-2 cursor-pointer pt-0.5">
                        <input
                          type="checkbox"
                          checked={is24Hours}
                          onChange={(e) => setIs24Hours(e.target.checked)}
                          className="w-3.5 h-3.5 text-cyan-700 rounded border-slate-300"
                        />
                        <span className="text-[11px] font-semibold text-slate-700 flex items-center gap-1">
                          <Clock className="w-3 h-3 text-cyan-700" />
                          <span>24/7 Extended On-Call Care</span>
                        </span>
                      </label>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-1">
                    <div className="border border-slate-200 rounded-xl p-3 bg-white space-y-1.5">
                      <label className="block font-semibold text-slate-800 text-xs">
                        Delivery Coverage Radius
                      </label>
                      <select
                        value={deliveryRadiusKm}
                        onChange={(e) => setDeliveryRadiusKm(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs bg-white text-slate-900 focus:ring-1 focus:ring-emerald-500"
                      >
                        <option value={5}>Within 5 km (Immediate Neighborhood)</option>
                        <option value={10}>Within 10 km (Standard City Radius)</option>
                        <option value={15}>Within 15 km (Extended Suburban)</option>
                        <option value={25}>Within 25 km (Metropolitan Area)</option>
                        <option value={50}>Within 50 km (County-wide Delivery)</option>
                      </select>
                      <p className="text-[10px] text-slate-400">Controls which patients can order doorstep dispatch.</p>
                    </div>

                    <div className="border border-slate-200 rounded-xl p-3 bg-white flex flex-col justify-between">
                      <div>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={is24Hours}
                            onChange={(e) => setIs24Hours(e.target.checked)}
                            className="w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                          />
                          <span className="font-bold text-slate-900 text-xs flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-emerald-600" />
                            <span>24/7 Hours Open / Night Chemist</span>
                          </span>
                        </label>
                        <p className="text-[10px] text-slate-500 mt-1 pl-6">
                          Flags your pharmacy as an emergency 24-hour dispensing facility in patient search.
                        </p>
                      </div>
                      {is24Hours && (
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded self-start mt-2">
                          ✓ Marked as 24-Hour Emergency Dispenser
                        </span>
                      )}
                    </div>

                    <div className="border border-slate-200 rounded-xl p-3 bg-white space-y-1.5">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={deliveryAvailable}
                          onChange={(e) => setDeliveryAvailable(e.target.checked)}
                          className="w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                        />
                        <span className="font-bold text-slate-900 text-xs flex items-center gap-1">
                          <Truck className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Doorstep Delivery Service</span>
                        </span>
                      </label>

                      {deliveryAvailable && (
                        <div className="pt-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-slate-600">Base Delivery Fee:</span>
                            <div className="flex items-center gap-1">
                              <span className="text-xs font-semibold text-slate-500">KES</span>
                              <input
                                type="number"
                                value={deliveryFeeKes}
                                onChange={(e) => setDeliveryFeeKes(Number(e.target.value))}
                                className="w-20 px-2 py-1 border border-slate-300 rounded text-xs text-slate-900 font-bold focus:ring-1 focus:ring-emerald-500"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 2: Administrator / Practitioner User Account */}
          {step === 2 && (
            <div className="space-y-4 animate-in fade-in">
              <div className="border-b border-slate-200 pb-3">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-emerald-600" />
                  <span>
                    {facilityType === 'professional_centre'
                      ? practiceMode === 'individual'
                        ? 'Step 2: Practitioner Login & Practice Profile'
                        : 'Step 2: Professional Centre Administrator Account'
                      : 'Step 2: Administrator & Lead Pharmacist Account'}
                  </span>
                </h3>
                <p className="text-slate-500 text-xs mt-0.5">
                  {facilityType === 'professional_centre'
                    ? practiceMode === 'individual'
                      ? 'Set up your personal practitioner sign-in credentials and brief clinical overview for patients and corporate clients.'
                      : 'Set up the master Centre Administrator credentials for managing practitioners, services, bookings, consultations, and corporate wellness.'
                    : 'Set up the master administrator credentials for managing staff, inventory, dispensing, and communications.'}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    {facilityType === 'professional_centre' && practiceMode === 'individual'
                      ? 'Practitioner Full Name'
                      : 'Administrator Full Name'}{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    placeholder={facilityType === 'professional_centre' ? 'e.g. Dr. Jane Wanjiku Kamau' : 'e.g. Dr. Sarah Muthoni'}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    {facilityType === 'professional_centre' && practiceMode === 'individual'
                      ? 'Practitioner Email (Login Identifier)'
                      : 'Administrator Work Email (Login Identifier)'}{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder={facilityType === 'professional_centre' ? 'doctor@yourclinic.co.ke' : 'admin@yourpharmacy.co.ke'}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                    required
                  />
                  <p className="text-[10px] text-slate-400 mt-1">This will be your primary username for sign-in.</p>
                </div>

                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    {facilityType === 'professional_centre' && practiceMode === 'individual'
                      ? 'Practitioner Mobile Phone'
                      : 'Administrator Mobile Phone'}{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={adminPhone}
                    onChange={(e) => setAdminPhone(e.target.value)}
                    placeholder="+254 7XX XXX XXX"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                    required
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Used for security MFA verification and alerts.</p>
                </div>

                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Role &amp; Permissions
                  </label>
                  <input
                    type="text"
                    value={
                      facilityType === 'professional_centre'
                        ? practiceMode === 'individual'
                          ? `Independent Practitioner (${selectedCategory?.name || 'Clinician'}) · ${licensingBody}`
                          : `Professional Centre Administrator (Multi-Practitioner)`
                        : 'Pharmacy Administrator & Supervising Pharmacist'
                    }
                    disabled
                    className="w-full px-3 py-2 bg-slate-100 border border-slate-300 rounded-lg text-slate-600 cursor-not-allowed"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Master Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full pl-9 pr-9 py-2 border border-slate-300 rounded-lg text-slate-900 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Confirm Master Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full pl-9 pr-9 py-2 border border-slate-300 rounded-lg text-slate-900 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {facilityType === 'professional_centre' && (
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    {practiceMode === 'individual'
                      ? 'Clinical Profile Bio & Specializations (Optional)'
                      : 'Lead Practitioner Bio / Centre Clinical Focus (Optional)'}
                  </label>
                  <textarea
                    rows={2}
                    value={practitionerBio}
                    onChange={(e) => setPractitionerBio(e.target.value)}
                    placeholder={
                      practiceMode === 'individual'
                        ? 'Briefly describe your clinical focus, conditions treated, or corporate wellness expertise...'
                        : 'Describe your centre services and clinical specialties (additional practitioners can be added inside the Centre Dashboard after approval)...'
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:ring-1 focus:ring-cyan-600 focus:outline-none text-xs"
                  />
                </div>
              )}

              {facilityType === 'professional_centre' && practiceMode === 'multi_professional' && (
                <div className="space-y-4 pt-2">
                  {/* Clinical Director Governance Assignment */}
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-cyan-700" />
                          <span>Clinical Director Governance (Clinical Oversight)</span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          By default, the Lead Practitioner entered in Step 1 serves as Clinical Director. Optionally provision a dedicated Clinical Director login under this same facility account.
                        </p>
                      </div>
                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          checked={hasSeparateClinicalDirector}
                          onChange={(e) => setHasSeparateClinicalDirector(e.target.checked)}
                          className="rounded border-slate-300 text-cyan-700"
                        />
                        <span>Separate Clinical Director login</span>
                      </label>
                    </div>

                    {hasSeparateClinicalDirector && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                        <div>
                          <label className="block font-semibold text-slate-800 mb-1">
                            Clinical Director Full Name <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={clinicalDirectorName}
                            onChange={(e) => setClinicalDirectorName(e.target.value)}
                            placeholder="e.g. Dr. Peter Ochieng"
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-800 mb-1">
                            Clinical Discipline &amp; Licensing Body
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              value={clinicalDirectorCategoryId}
                              onChange={(e) => {
                                const id = e.target.value;
                                setClinicalDirectorCategoryId(id);
                                const matched = professionalCategories.find((c) => c.id === id);
                                if (matched?.licensing_body) setClinicalDirectorBody(matched.licensing_body);
                              }}
                              className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-slate-900"
                            >
                              {professionalCategories.filter((c) => c.is_active !== false).map((cat) => (
                                <option key={cat.id} value={cat.id}>
                                  {cat.name}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={clinicalDirectorBody}
                              onChange={(e) => setClinicalDirectorBody(e.target.value)}
                              placeholder="KMPDC"
                              className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-slate-900"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-800 mb-1">
                            Board Registration Number <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={clinicalDirectorReg}
                            onChange={(e) => setClinicalDirectorReg(e.target.value)}
                            placeholder="e.g. A19842"
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-800 mb-1">
                            Clinical Director Work Email <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="email"
                            value={clinicalDirectorEmail}
                            onChange={(e) => setClinicalDirectorEmail(e.target.value)}
                            placeholder="director@yourclinic.co.ke"
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-800 mb-1">Clinical Director Phone</label>
                          <input
                            type="text"
                            value={clinicalDirectorPhone}
                            onChange={(e) => setClinicalDirectorPhone(e.target.value)}
                            placeholder="+254 7XX XXX XXX"
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-800 mb-1">
                            Clinical Director Password (Optional)
                          </label>
                          <div className="relative">
                            <input
                              type={showDirectorPassword ? 'text' : 'password'}
                              value={clinicalDirectorPassword}
                              onChange={(e) => setClinicalDirectorPassword(e.target.value)}
                              placeholder="Defaults to administrator password if blank"
                              className="w-full pl-3 pr-9 py-2 border border-slate-300 rounded-lg bg-white text-slate-900"
                            />
                            <button
                              type="button"
                              onClick={() => setShowDirectorPassword((prev) => !prev)}
                              aria-label={showDirectorPassword ? 'Hide clinical director password' : 'Show clinical director password'}
                              className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              {showDirectorPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Initial Multi-Practitioner Roster */}
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                          <Users className="w-4 h-4 text-cyan-700" />
                          <span>Initial Practitioner Roster (Optional)</span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Add Doctors, Clinical Officers, Counsellors, Psychologists, Nutritionists, or Clinical Pharmacists under this single clinic subscription. Each practitioner undergoes SuperAdmin credential review.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const fallbackCat = professionalCategories.find((c) => c.id !== primaryCategoryId) || professionalCategories[0];
                          setInitialAdditionalPractitioners((prev) => [
                            ...prev,
                            {
                              id: `init-prof-${Date.now()}-${prev.length}`,
                              full_name: '',
                              category_id: fallbackCat?.id || 'cat-gp-doctor',
                              licensing_body: fallbackCat?.licensing_body || 'KMPDC',
                              registration_number: '',
                              consultation_fee_kes: 1500,
                              email: '',
                              phone: '+254 7',
                            },
                          ]);
                        }}
                        className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Practitioner</span>
                      </button>
                    </div>

                    {initialAdditionalPractitioners.length > 0 && (
                      <div className="space-y-2.5 pt-2 border-t border-slate-200">
                        {initialAdditionalPractitioners.map((ap, idx) => (
                          <div
                            key={ap.id}
                            className="p-3 bg-white border border-slate-200 rounded-lg space-y-2.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-slate-700">
                                Additional Practitioner #{idx + 1}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setInitialAdditionalPractitioners((prev) =>
                                    prev.filter((item) => item.id !== ap.id)
                                  )
                                }
                                className="text-[11px] text-rose-600 hover:text-rose-800 font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Remove</span>
                              </button>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              <input
                                type="text"
                                value={ap.full_name}
                                onChange={(e) =>
                                  setInitialAdditionalPractitioners((prev) =>
                                    prev.map((item) =>
                                      item.id === ap.id ? { ...item, full_name: e.target.value } : item
                                    )
                                  )
                                }
                                placeholder="Full Name *"
                                className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-900"
                              />
                              <select
                                value={ap.category_id}
                                onChange={(e) => {
                                  const nextCatId = e.target.value;
                                  const matched = professionalCategories.find((c) => c.id === nextCatId);
                                  setInitialAdditionalPractitioners((prev) =>
                                    prev.map((item) =>
                                      item.id === ap.id
                                        ? {
                                            ...item,
                                            category_id: nextCatId,
                                            licensing_body: matched?.licensing_body || item.licensing_body,
                                          }
                                        : item
                                    )
                                  );
                                }}
                                className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white text-slate-900"
                              >
                                {professionalCategories.filter((c) => c.is_active !== false).map((cat) => (
                                  <option key={cat.id} value={cat.id}>
                                    {cat.name}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                value={ap.registration_number}
                                onChange={(e) =>
                                  setInitialAdditionalPractitioners((prev) =>
                                    prev.map((item) =>
                                      item.id === ap.id ? { ...item, registration_number: e.target.value } : item
                                    )
                                  )
                                }
                                placeholder={`Reg No. (${ap.licensing_body}) *`}
                                className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-900"
                              />
                              <input
                                type="text"
                                value={ap.licensing_body}
                                onChange={(e) =>
                                  setInitialAdditionalPractitioners((prev) =>
                                    prev.map((item) =>
                                      item.id === ap.id ? { ...item, licensing_body: e.target.value } : item
                                    )
                                  )
                                }
                                placeholder="Licensing Body"
                                className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-900"
                              />
                              <input
                                type="number"
                                min={0}
                                value={ap.consultation_fee_kes}
                                onChange={(e) =>
                                  setInitialAdditionalPractitioners((prev) =>
                                    prev.map((item) =>
                                      item.id === ap.id
                                        ? { ...item, consultation_fee_kes: Number(e.target.value) || 0 }
                                        : item
                                    )
                                  )
                                }
                                placeholder="Fee (KES)"
                                className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-900"
                              />
                              <input
                                type="email"
                                value={ap.email}
                                onChange={(e) =>
                                  setInitialAdditionalPractitioners((prev) =>
                                    prev.map((item) =>
                                      item.id === ap.id ? { ...item, email: e.target.value } : item
                                    )
                                  )
                                }
                                placeholder="Practitioner Work Email (optional login)"
                                className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-900"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2.5 text-emerald-900 text-xs">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  <strong>Tenant Data Isolation Guaranteed:</strong>{' '}
                  {facilityType === 'professional_centre'
                    ? 'Your credentials provide strictly isolated access to your practice or centre patient records, consultations, corporate programmes, and billing.'
                    : "Your credentials provide strictly isolated access to your pharmacy's private patient, prescription, and telephony records."}
                </span>
              </div>
            </div>
          )}

          {/* STEP 3: Subscription Plan & Pricing */}
          {step === 3 && (
            <div className="space-y-4 animate-in fade-in">
              <div className="border-b border-slate-200 pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Package className="w-5 h-5 text-emerald-600" />
                    <span>Step 3: Select Subscription Package</span>
                  </h3>
                  <p className="text-slate-500 text-xs mt-0.5">
                    {facilityType === 'professional_centre'
                      ? practiceMode === 'individual'
                        ? 'Choose the subscription edition that best fits your independent clinical practice.'
                        : 'Choose the software edition that best fits your multi-professional clinic and practitioner roster.'
                      : "Choose the software edition that best fits your pharmacy's clinical and dispensing scale."}
                  </p>
                </div>

                {/* Billing cycle toggle */}
                <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setBillingCycle('monthly')}
                    className={`px-3 py-1 rounded-lg font-semibold text-xs transition-colors cursor-pointer ${
                      billingCycle === 'monthly'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Monthly
                  </button>
                  {facilityType === 'professional_centre' && (
                    <button
                      type="button"
                      onClick={() => setBillingCycle('quarterly')}
                      className={`px-3 py-1 rounded-lg font-semibold text-xs transition-colors cursor-pointer ${
                        billingCycle === 'quarterly'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Quarterly
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setBillingCycle('annual')}
                    className={`px-3 py-1 rounded-lg font-semibold text-xs transition-colors cursor-pointer flex items-center gap-1 ${
                      billingCycle === 'annual'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span>Annual</span>
                    <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-emerald-400 text-emerald-950 font-bold">
                      Save 15%
                    </span>
                  </button>
                </div>
              </div>

              {facilityType === 'professional_centre' && nonPharmacyPlans.length > 0 ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {nonPharmacyPlans.map((npPlan) => {
                      const isSelected = currentNonPharmacyPlan?.code === npPlan.code;
                      const rawPrice =
                        billingCycle === 'annual'
                          ? npPlan.annual_price_kes
                          : billingCycle === 'quarterly'
                            ? npPlan.quarterly_price_kes
                            : npPlan.monthly_price_kes;
                      const promo = npPlan.promo_discount_pct || 0;
                      const netPrice = Math.max(0, Math.round(rawPrice - (rawPrice * promo) / 100));
                      return (
                        <div
                          key={npPlan.id}
                          onClick={() => setSelectedPlan(npPlan.code)}
                          className={`p-4 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between relative ${
                            isSelected
                              ? 'border-emerald-600 bg-emerald-50/50 shadow-md ring-1 ring-emerald-500'
                              : 'border-slate-200 hover:border-slate-300 bg-white'
                          }`}
                        >
                          {npPlan.flagship_recommended && (
                            <div className="absolute -top-2.5 right-4 bg-emerald-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider shadow-xs">
                              Flagship Recommended
                            </div>
                          )}
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-sm text-slate-900">{npPlan.name}</span>
                              {isSelected && (
                                <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                                  <Check className="w-3.5 h-3.5" />
                                </span>
                              )}
                            </div>
                            <div className="text-xl font-black text-slate-900 font-mono tabular-nums">
                              KES {netPrice.toLocaleString()}
                              <span className="text-xs font-normal text-slate-500">
                                /{billingCycle === 'monthly' ? 'mo' : billingCycle === 'quarterly' ? 'qtr' : 'yr'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 leading-snug">{npPlan.tagline}</p>
                            <div className="p-2 bg-slate-50 rounded-lg border border-slate-100 text-[10px] text-slate-700 font-mono tabular-nums">
                              {npPlan.included_practitioners} Practitioner{npPlan.included_practitioners === 1 ? '' : 's'} · {npPlan.included_branches} Branch{npPlan.included_branches === 1 ? '' : 'es'} · Extra Seat KES {npPlan.extra_practitioner_fee_kes}/mo
                            </div>
                            <ul className="space-y-1 text-[11px] text-slate-700 pt-1">
                              {(npPlan.feature_highlights || []).slice(0, 5).map((hl, i) => (
                                <li key={i} className="flex items-start gap-1.5">
                                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                  <span>{hl}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {isIndividualTrialEligible && currentNonPharmacyPlan ? (
                    <label className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl flex items-start gap-2.5 cursor-pointer text-xs text-slate-800">
                      <input
                        type="checkbox"
                        checked={startFreeTrial}
                        onChange={(e) => setStartFreeTrial(e.target.checked)}
                        className="mt-0.5 w-4 h-4 text-emerald-600 rounded border-slate-300"
                      />
                      <div>
                        <p className="font-bold text-slate-900">
                          Start with {currentNonPharmacyPlan.trial_days_default}-Day Free Trial (No Upfront Activation Payment)
                        </p>
                        <p className="text-[11px] text-slate-600">
                          SuperAdmin KYC verification is still required before going live; your billing cycle starts after trial expiry.
                        </p>
                      </div>
                    </label>
                  ) : currentNonPharmacyPlan ? (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-[11px] text-slate-600">
                      <span className="font-semibold text-slate-800">Upfront activation payment required:</span> Free trial applies exclusively to the <span className="font-semibold text-slate-800">Individual Professional</span> plan.
                    </div>
                  ) : null}
                </div>
              ) : loadingPackages && !superadminPackages ? (
                <div className="py-12 text-center space-y-2 bg-slate-50 rounded-xl border border-slate-200">
                  <RefreshCw className="w-6 h-6 animate-spin text-emerald-600 mx-auto" />
                  <div className="text-xs font-semibold text-slate-700">Loading authorized commercial packages from SuperAdmin profile...</div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {packageTiers.map((tierKey) => {
                    const pkg = superadminPackages?.[tierKey];
                    if (!pkg || pkg.is_active === false) return null;

                    const isSelected =
                      selectedPlan === tierKey ||
                      (tierKey === 'basic' && (selectedPlan === 'basic' || selectedPlan === 'starter')) ||
                      (tierKey === 'standard' && (selectedPlan === 'standard' || selectedPlan === 'growth')) ||
                      (tierKey === 'premium' && (selectedPlan === 'premium' || selectedPlan === 'pro' || selectedPlan === 'enterprise'));

                    const price =
                      billingCycle === 'annual'
                        ? (pkg.annual_price_kes || pkg.monthly_price_kes * 10)
                        : pkg.monthly_price_kes;

                    const isRecommended =
                      tierKey === 'standard' ||
                      Boolean(pkg.badge && (pkg.badge.toLowerCase().includes('popular') || pkg.badge.toLowerCase().includes('recommend')));

                    return (
                      <div
                        key={tierKey}
                        onClick={() => setSelectedPlan(tierKey)}
                        className={`p-4 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between relative ${
                          isSelected
                            ? 'border-emerald-600 bg-emerald-50/50 shadow-md ring-1 ring-emerald-500'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        {isRecommended && (
                          <div className="absolute -top-2.5 right-4 bg-emerald-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider shadow-xs">
                            {pkg.badge || 'Recommended'}
                          </div>
                        )}
                        {!isRecommended && pkg.badge && (
                          <div className="absolute -top-2.5 right-4 bg-slate-800 text-white text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                            {pkg.badge}
                          </div>
                        )}

                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-sm text-slate-900">{pkg.name}</span>
                            {isSelected && (
                              <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                                <Check className="w-3.5 h-3.5" />
                              </span>
                            )}
                          </div>

                          <div className="text-xl font-black text-slate-900">
                            KES {price.toLocaleString()}
                            <span className="text-xs font-normal text-slate-500">
                              /{billingCycle === 'monthly' ? 'mo' : 'yr'}
                            </span>
                          </div>

                          <p className="text-[11px] text-slate-600 leading-snug">{pkg.description}</p>

                          {/* Limits Capsule */}
                          {pkg.limits && (
                            <div className="p-2 bg-slate-50 rounded-lg border border-slate-100 text-[10px] text-slate-700 flex flex-wrap gap-1 font-mono">
                              <span className="font-semibold text-emerald-800">
                                {pkg.limits.max_staff_users} Staff
                              </span>
                              <span>•</span>
                              <span>{pkg.limits.max_branches} {pkg.limits.max_branches === 1 ? 'Branch' : 'Branches'}</span>
                              <span>•</span>
                              <span>{pkg.limits.max_patient_records.toLocaleString()} Patients</span>
                            </div>
                          )}

                          {/* Dynamic Features List from SuperAdmin Profile */}
                          <ul className="space-y-1.5 text-[11px] text-slate-700 pt-2 border-t border-slate-100">
                            {(pkg.features_summary || []).slice(0, 5).map((feat, idx) => (
                              <li key={idx} className="flex items-start gap-1.5">
                                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                <span>{feat}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="mt-4 pt-3 border-t border-slate-100 text-center">
                          <span
                            className={`text-xs font-bold ${
                              isSelected ? 'text-emerald-700' : 'text-slate-500'
                            }`}
                          >
                            {isSelected ? '✓ Selected Edition' : 'Select This Edition'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* STEP 4: Mandatory Regulatory KYC Verification Documents */}
          {step === 4 && (
            <div className="space-y-4 animate-in fade-in">
              <div className="border-b border-slate-200 pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <FileCheck className="w-5 h-5 text-emerald-600" />
                    <span>Step 4: Mandatory Regulatory KYC Documents</span>
                  </h3>
                  <p className="text-slate-500 text-xs mt-0.5">
                    {facilityType === 'professional_centre'
                      ? `Under ${licensingBody} clinical governance and Kenya ODPC 2019, all 4 compliance documents must be uploaded before SuperAdmin verification.`
                      : 'Under Kenya Pharmacy & Poisons Board (Cap 244) and ODPC 2019, all 4 documents must be uploaded before activation.'}
                  </p>
                </div>

                <div className="flex items-center gap-2 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200">
                  <span className="font-semibold text-slate-700 text-xs">KYC Status:</span>
                  <span
                    className={`font-bold px-2 py-0.5 rounded text-xs ${
                      kycUploadedCount === 4
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {kycUploadedCount} of 4 Uploaded ({Math.round((kycUploadedCount / 4) * 100)}%)
                  </span>
                </div>
              </div>

              {/* Regulatory Notice Banner */}
              <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-950 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <strong>Mandatory Verification Policy:</strong> All 4 legal compliance documents below are strictly required. Profiles cannot be activated without complete regulatory documentation.
                </div>
              </div>

              {/* 4 Mandatory KYC Document Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 1. Facility / Board Registration License */}
                <div
                  className={`p-4 rounded-xl border-2 transition-all ${
                    kycDocs.ppb_license
                      ? 'border-emerald-500 bg-emerald-50/30'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-1.5 font-bold text-slate-900">
                        <FileText className="w-4 h-4 text-emerald-600" />
                        <span>{kycLabels.doc1Title}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">{kycLabels.doc1Desc}</p>
                    </div>
                    {kycDocs.ppb_license ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        Uploaded
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                        Required
                      </span>
                    )}
                  </div>

                  {kycDocs.ppb_license ? (
                    <div className="mt-3 p-2.5 bg-white border border-slate-200 rounded-lg flex items-center justify-between text-[11px]">
                      <div className="truncate mr-2 font-mono text-slate-700">
                        📄 {kycDocs.ppb_license.file_name} ({kycDocs.ppb_license.file_size_kb} KB)
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveKycFile('ppb_license')}
                        className="text-rose-600 hover:text-rose-800 font-semibold cursor-pointer shrink-0"
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <div className="mt-3">
                      <label className="w-full py-2.5 px-3 border border-dashed border-slate-300 hover:border-emerald-500 bg-slate-50/80 hover:bg-emerald-50/30 rounded-lg text-center cursor-pointer text-xs font-semibold text-slate-700 hover:text-emerald-800 transition-all flex items-center justify-center gap-2 shadow-2xs">
                        <Upload className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Upload Official Document (PDF, PNG, JPG)</span>
                        <input
                          type="file"
                          accept=".pdf,.png,.jpg,.jpeg"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleRealFileUpload('ppb_license', f);
                          }}
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* 2. Superintendent / Lead Practitioner License */}
                <div
                  className={`p-4 rounded-xl border-2 transition-all ${
                    kycDocs.superintendent_license
                      ? 'border-emerald-500 bg-emerald-50/30'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-1.5 font-bold text-slate-900">
                        <FileText className="w-4 h-4 text-emerald-600" />
                        <span>{kycLabels.doc2Title}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">{kycLabels.doc2Desc}</p>
                    </div>
                    {kycDocs.superintendent_license ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        Uploaded
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                        Required
                      </span>
                    )}
                  </div>

                  {kycDocs.superintendent_license ? (
                    <div className="mt-3 p-2.5 bg-white border border-slate-200 rounded-lg flex items-center justify-between text-[11px]">
                      <div className="truncate mr-2 font-mono text-slate-700">
                        📄 {kycDocs.superintendent_license.file_name} ({kycDocs.superintendent_license.file_size_kb} KB)
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveKycFile('superintendent_license')}
                        className="text-rose-600 hover:text-rose-800 font-semibold cursor-pointer shrink-0"
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <div className="mt-3">
                      <label className="w-full py-2.5 px-3 border border-dashed border-slate-300 hover:border-emerald-500 bg-slate-50/80 hover:bg-emerald-50/30 rounded-lg text-center cursor-pointer text-xs font-semibold text-slate-700 hover:text-emerald-800 transition-all flex items-center justify-center gap-2 shadow-2xs">
                        <Upload className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Upload Official Document (PDF, PNG, JPG)</span>
                        <input
                          type="file"
                          accept=".pdf,.png,.jpg,.jpeg"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleRealFileUpload('superintendent_license', f);
                          }}
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* 3. Certificate of Incorporation / BRS / Practice Permit */}
                <div
                  className={`p-4 rounded-xl border-2 transition-all ${
                    kycDocs.incorporation_cert
                      ? 'border-emerald-500 bg-emerald-50/30'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-1.5 font-bold text-slate-900">
                        <FileText className="w-4 h-4 text-emerald-600" />
                        <span>{kycLabels.doc3Title}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">{kycLabels.doc3Desc}</p>
                    </div>
                    {kycDocs.incorporation_cert ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        Uploaded
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                        Required
                      </span>
                    )}
                  </div>

                  {kycDocs.incorporation_cert ? (
                    <div className="mt-3 p-2.5 bg-white border border-slate-200 rounded-lg flex items-center justify-between text-[11px]">
                      <div className="truncate mr-2 font-mono text-slate-700">
                        📄 {kycDocs.incorporation_cert.file_name} ({kycDocs.incorporation_cert.file_size_kb} KB)
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveKycFile('incorporation_cert')}
                        className="text-rose-600 hover:text-rose-800 font-semibold cursor-pointer shrink-0"
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <div className="mt-3">
                      <label className="w-full py-2.5 px-3 border border-dashed border-slate-300 hover:border-emerald-500 bg-slate-50/80 hover:bg-emerald-50/30 rounded-lg text-center cursor-pointer text-xs font-semibold text-slate-700 hover:text-emerald-800 transition-all flex items-center justify-center gap-2 shadow-2xs">
                        <Upload className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Upload Official Document (PDF, PNG, JPG)</span>
                        <input
                          type="file"
                          accept=".pdf,.png,.jpg,.jpeg"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleRealFileUpload('incorporation_cert', f);
                          }}
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* 4. KRA PIN Certificate */}
                <div
                  className={`p-4 rounded-xl border-2 transition-all ${
                    kycDocs.kra_pin
                      ? 'border-emerald-500 bg-emerald-50/30'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-1.5 font-bold text-slate-900">
                        <FileText className="w-4 h-4 text-emerald-600" />
                        <span>4. KRA PIN Certificate</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Kenya Revenue Authority Tax Compliance / iTax PIN certificate.
                      </p>
                    </div>
                    {kycDocs.kra_pin ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        Uploaded
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                        Required
                      </span>
                    )}
                  </div>

                  {kycDocs.kra_pin ? (
                    <div className="mt-3 p-2.5 bg-white border border-slate-200 rounded-lg flex items-center justify-between text-[11px]">
                      <div className="truncate mr-2 font-mono text-slate-700">
                        📄 {kycDocs.kra_pin.file_name} ({kycDocs.kra_pin.file_size_kb} KB)
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveKycFile('kra_pin')}
                        className="text-rose-600 hover:text-rose-800 font-semibold cursor-pointer shrink-0"
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <div className="mt-3">
                      <label className="w-full py-2.5 px-3 border border-dashed border-slate-300 hover:border-emerald-500 bg-slate-50/80 hover:bg-emerald-50/30 rounded-lg text-center cursor-pointer text-xs font-semibold text-slate-700 hover:text-emerald-800 transition-all flex items-center justify-center gap-2 shadow-2xs">
                        <Upload className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Upload Official Document (PDF, PNG, JPG)</span>
                        <input
                          type="file"
                          accept=".pdf,.png,.jpg,.jpeg"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleRealFileUpload('kra_pin', f);
                          }}
                        />
                      </label>
                    </div>
                  )}
                </div>
              </div>

              {/* Tax & eTIMS Invoicing Profile (Multi-Seller Compliance) */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3 text-xs">
                <div>
                  <div className="font-bold text-slate-900">Tax &amp; eTIMS Invoicing Profile (Multi-Seller Compliance)</div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Your facility remains the legal seller of record for medical &amp; pharmacy services. Enter your KRA tax coordinates for independent eTIMS invoicing.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">KRA PIN Number</label>
                    <input
                      type="text"
                      value={kraPinNumber}
                      onChange={(e) => setKraPinNumber(e.target.value.toUpperCase())}
                      placeholder="e.g. P051234567X"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">VAT Classification</label>
                    <select
                      value={vatClassification}
                      onChange={(e) => setVatClassification(e.target.value as any)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                    >
                      <option value="EX">EX – Exempt Supply (Medical)</option>
                      <option value="ZR">ZR – Zero-Rated Supply</option>
                      <option value="B_16">B_16 – Standard Rated (16%)</option>
                      <option value="NON_VAT">NON_VAT – Non-VAT Registered</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">eTIMS Mode</label>
                    <select
                      value={etimsParticipationStatus}
                      onChange={(e) => setEtimsParticipationStatus(e.target.value as any)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                    >
                      <option value="pending_setup">Pending eTIMS Setup</option>
                      <option value="api_integrated">API / Control Unit Integrated</option>
                      <option value="manual_upload_only">Manual Invoice Upload Only</option>
                      <option value="exempt_non_etims">Exempt / Non-eTIMS</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      id="signup-vat-reg"
                      type="checkbox"
                      checked={vatRegistered}
                      onChange={(e) => setVatRegistered(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-emerald-600"
                    />
                    <label htmlFor="signup-vat-reg" className="font-semibold text-slate-700 cursor-pointer">
                      VAT Registered Entity
                    </label>
                  </div>
                  {vatRegistered && (
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">VAT Registration Number</label>
                      <input
                        type="text"
                        value={vatRegistrationNumber}
                        onChange={(e) => setVatRegistrationNumber(e.target.value)}
                        placeholder="VAT Reg No."
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono text-xs"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">eTIMS CU Number (Optional)</label>
                    <input
                      type="text"
                      value={etimsControlUnitNumber}
                      onChange={(e) => setEtimsControlUnitNumber(e.target.value)}
                      placeholder="e.g. KRACU0300001234"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono text-xs"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: Mandatory Activation Payment */}
          {step === 5 && (
            <div className="space-y-4 animate-in fade-in">
              <div className="border-b border-slate-200 pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <CreditCard className="w-5 h-5 text-emerald-600" />
                    <span>
                      {effectiveFreeTrial
                        ? `Step 5: ${currentNonPharmacyPlan?.trial_days_default || 14}-Day Free Trial Activation`
                        : 'Step 5: Mandatory Activation Subscription Payment'}
                    </span>
                  </h3>
                  <p className="text-slate-500 text-xs mt-0.5">
                    {effectiveFreeTrial
                      ? 'Your trial activates upon SuperAdmin KYC review with zero upfront charge.'
                      : facilityType === 'professional_centre'
                        ? 'Payment must be completed and verified before your Professional Centre profile becomes active.'
                        : 'Payment must be completed and verified before your pharmacy profile becomes active.'}
                  </p>
                </div>

                <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-xl text-right">
                  <div className="text-[10px] text-slate-500 uppercase font-semibold">Total Amount Due</div>
                  <div className="text-lg font-black text-emerald-950">
                    KES {currentPrice.toLocaleString()}
                  </div>
                </div>
              </div>

              {effectiveFreeTrial && (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 space-y-1.5">
                  <p className="font-bold">
                    Free Trial Selected: {currentNonPharmacyPlan?.name || 'Individual Professional'} ({currentNonPharmacyPlan?.trial_days_default || 14} days)
                  </p>
                  <p>
                    Click <strong>Continue</strong> below to review your compliance acknowledgments and submit your application for SuperAdmin approval.
                  </p>
                </div>
              )}

              {/* Payment Method Selector */}
              {!effectiveFreeTrial && (
                <>
              <div className="grid grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('mpesa')}
                  className={`p-3 rounded-xl border-2 text-center transition-all cursor-pointer ${
                    paymentMethod === 'mpesa'
                      ? 'border-emerald-600 bg-emerald-50/50 shadow-xs ring-1 ring-emerald-500'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <Smartphone className="w-5 h-5 mx-auto text-emerald-600 mb-1" />
                  <div className="font-bold text-slate-900 text-xs">Lipa Na M-Pesa</div>
                  <div className="text-[10px] text-slate-500">STK Push / Paybill</div>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod('card')}
                  className={`p-3 rounded-xl border-2 text-center transition-all cursor-pointer relative ${
                    paymentMethod === 'card'
                      ? 'border-amber-500 bg-amber-50/50 shadow-xs ring-1 ring-amber-400'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <span className="absolute -top-2.5 right-2 px-2 py-0.5 rounded-full bg-amber-500 text-white font-bold text-[9px] uppercase tracking-wider shadow-xs">
                    Coming Soon
                  </span>
                  <CreditCard className="w-5 h-5 mx-auto text-slate-500 mb-1" />
                  <div className="font-bold text-slate-900 text-xs">Debit / Credit Card</div>
                  <div className="text-[10px] text-amber-700 font-semibold">Channel Not Ready</div>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod('bank_transfer')}
                  className={`p-3 rounded-xl border-2 text-center transition-all cursor-pointer ${
                    paymentMethod === 'bank_transfer'
                      ? 'border-emerald-600 bg-emerald-50/50 shadow-xs ring-1 ring-emerald-500'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <Building2 className="w-5 h-5 mx-auto text-slate-700 mb-1" />
                  <div className="font-bold text-slate-900 text-xs">Bank Transfer</div>
                  <div className="text-[10px] text-slate-500">DTB bank / RTGS</div>
                </button>
              </div>

              {/* M-PESA PAYBILL & STK PUSH FLOW */}
              {paymentMethod === 'mpesa' && (
                <div className="p-4 bg-emerald-50/30 border border-emerald-200 rounded-xl space-y-4">
                  {/* Paybill Header with Powered by SasaPay */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-emerald-200">
                    <div>
                      <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
                        <span>Lipa Na M-Pesa (Paybill / STK Push)</span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        Send subscription payment to official {paybillBusinessName} or trigger an STK prompt.
                      </p>
                    </div>

                    <div className="flex flex-col items-start sm:items-end bg-white/80 p-2.5 rounded-lg border border-emerald-300 shadow-2xs">
                      <div className="flex items-center gap-2 font-mono text-xs font-bold text-slate-900">
                        <span className="bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded">
                          Paybill: <strong>{paybillNumber}</strong>
                        </span>
                        <span className="bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded">
                          A/c: <strong>{paybillAccount}</strong>
                        </span>
                      </div>
                      <div className="text-[10px] font-semibold text-emerald-800 mt-1 flex items-center gap-1">
                        <span className="text-slate-500">Gateway:</span>
                        <span className="font-bold bg-emerald-600 text-white px-1.5 py-0.2 rounded text-[9px] uppercase tracking-wide">
                          Powered by SasaPay
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Paybill Instructions Box */}
                  <div className="p-3 bg-white border border-emerald-200 rounded-xl grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    <div className="p-2 bg-slate-50 rounded-lg border border-slate-100">
                      <span className="text-[10px] text-slate-500 uppercase font-mono block">Business No (Paybill)</span>
                      <strong className="text-sm font-mono text-emerald-800 font-bold">{paybillNumber}</strong>
                    </div>
                    <div className="p-2 bg-slate-50 rounded-lg border border-slate-100">
                      <span className="text-[10px] text-slate-500 uppercase font-mono block">Account No (A/c)</span>
                      <strong className="text-sm font-mono text-emerald-800 font-bold">{paybillAccount}</strong>
                    </div>
                    <div className="p-2 bg-slate-50 rounded-lg border border-slate-100">
                      <span className="text-[10px] text-slate-500 uppercase font-mono block">Amount &amp; Network</span>
                      <span className="text-xs font-bold text-slate-900 block">KES {currentPrice.toLocaleString()}</span>
                      <span className="text-[10px] text-emerald-700 font-semibold">Powered by SasaPay</span>
                    </div>
                  </div>

                  {/* USER REQUIREMENT: Slot for payment confirmation details to be pasted by new client */}
                  <div className="p-4 bg-white border-2 border-dashed border-emerald-500/80 rounded-xl space-y-3 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-emerald-600" />
                        <span>Payment Confirmation Details Slot</span>
                        <span className="text-[10px] font-mono text-rose-600 font-bold">*Paste Here</span>
                      </label>
                      <span className="text-[10px] font-medium text-slate-500">M-Pesa SMS / Confirmation Code</span>
                    </div>

                    <textarea
                      rows={3}
                      value={pastedPaymentDetails}
                      onChange={(e) => {
                        setPastedPaymentDetails(e.target.value);
                        const match = e.target.value.match(/\b([A-Z0-9]{8,12})\b/);
                        if (match && !paymentReference) {
                          setPaymentReference(match[1]);
                        }
                      }}
                      placeholder="Paste your M-Pesa payment confirmation SMS here (e.g., 'QHK36083257 Confirmed. Ksh7,500.00 sent to Klinik Telehealth Limited for account 500467 on 20/10/2026. SasaPay ref: 500467')..."
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg text-slate-900 bg-slate-50/50 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />

                    {/* CONFIRMATION TAB / BUTTON (User Requirement) */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-1 border-t border-slate-100">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-slate-500 italic">
                          Paste your official Safaricom M-Pesa transaction confirmation SMS above.
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={handleConfirmPaymentAndSubmit}
                        disabled={!pastedPaymentDetails.trim() || isSubmitting}
                        className="py-2.5 px-5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-2 shadow-sm"
                        title="Click confirmation tab to send new account details to AfyaConnect SuperAdmin"
                      >
                        {isSubmitting ? (
                          <>
                            <RefreshCw className="w-4 h-4 animate-spin" />
                            <span>Submitting to SuperAdmin...</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-emerald-200" />
                            <span>Confirm Payment &amp; Proceed to Legal Acceptance ➔</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* STK Push Option (Alternative) */}
                  <div className="pt-2 border-t border-emerald-200/60">
                    <span className="block text-[11px] font-bold text-slate-700 mb-2">
                      Alternative: Trigger Safaricom M-Pesa STK Push Prompt
                    </span>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <div className="relative flex-1">
                        <Smartphone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          value={mpesaPhone}
                          onChange={(e) => setMpesaPhone(e.target.value)}
                          placeholder="+254 7XX XXX XXX"
                          className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs font-mono text-slate-900"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleInitiateMpesa}
                        disabled={stkPushStep === 'prompt_sent' || stkPushStep === 'verifying'}
                        className="py-2 px-3.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-semibold rounded-lg text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Smartphone className="w-3.5 h-3.5" />
                        <span>Send STK Prompt</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* CARD FLOW - COMING SOON BANNER */}
              {paymentMethod === 'card' && (
                <div className="p-5 bg-gradient-to-br from-amber-50 to-orange-50/40 border-2 border-amber-300 rounded-xl space-y-4 shadow-2xs animate-in fade-in">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                      <Clock className="w-5 h-5" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="bg-amber-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                          Coming Soon
                        </span>
                        <h4 className="font-bold text-slate-900 text-sm">
                          Debit / Credit Card Payment Gateway
                        </h4>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Online Card checkout (Visa &amp; Mastercard) is currently undergoing PCI-DSS clearance and payment gateway integration. This channel is not yet available for subscription onboarding.
                      </p>
                    </div>
                  </div>

                  <div className="p-3.5 bg-white border border-amber-200 rounded-xl space-y-2.5 text-xs text-slate-700">
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>
                        {facilityType === 'professional_centre'
                          ? 'Please use one of the two active payment channels to activate your Professional Centre:'
                          : 'Please use one of the two active payment channels to activate your pharmacy:'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('mpesa')}
                        className="p-3 bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-300 rounded-xl text-left transition-all cursor-pointer flex items-center gap-3 group shadow-2xs"
                      >
                        <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                          <Smartphone className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="font-bold text-emerald-950 text-xs group-hover:text-emerald-800">
                            Lipa Na M-Pesa ➔
                          </div>
                          <div className="text-[10px] text-emerald-700">
                            Paybill {paybillNumber} · SasaPay Integrated
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPaymentMethod('bank_transfer')}
                        className="p-3 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-xl text-left transition-all cursor-pointer flex items-center gap-3 group shadow-2xs"
                      >
                        <div className="w-8 h-8 rounded-lg bg-slate-800 text-white flex items-center justify-center shrink-0">
                          <Building2 className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="font-bold text-slate-900 text-xs group-hover:text-slate-800">
                            {bankName} Transfer ➔
                          </div>
                          <div className="text-[10px] text-slate-600">
                            A/c {bankAccountNumber} · {bankBranch}
                          </div>
                        </div>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* BANK TRANSFER FLOW (Exact User Requirement) */}
              {paymentMethod === 'bank_transfer' && (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                    <div className="font-bold text-slate-900 text-sm">Direct Bank Transfer / RTGS / EFT</div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-bold uppercase border border-emerald-300">
                      {bankName}
                    </span>
                  </div>

                  {/* Bank Account Details */}
                  <div className="p-3.5 bg-white border border-slate-200 rounded-xl space-y-2 text-xs text-slate-800 shadow-2xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <span className="text-slate-500 text-[10px] uppercase font-mono block">Account Name</span>
                        <strong className="text-slate-900 text-xs">{bankAccountName}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 text-[10px] uppercase font-mono block">Bank</span>
                        <strong className="text-slate-900 text-xs">{bankName}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 text-[10px] uppercase font-mono block">Branch</span>
                        <strong className="text-slate-900 text-xs">{bankBranch}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 text-[10px] uppercase font-mono block">Account No (A/c)</span>
                        <strong className="text-emerald-800 font-mono text-sm font-bold">{bankAccountNumber}</strong>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
                      <span>Total Amount Payable:</span>
                      <strong className="font-mono text-slate-900 text-xs font-bold">
                        KES {currentPrice.toLocaleString()}
                      </strong>
                    </div>
                  </div>

                  {/* USER REQUIREMENT: Slot for bank payment confirmation details to be pasted by client */}
                  <div className="p-4 bg-white border-2 border-dashed border-slate-300 rounded-xl space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-emerald-600" />
                        <span>Paste Bank Slip / Transfer Confirmation Details</span>
                        <span className="text-[10px] font-mono text-rose-600 font-bold">*Paste Here</span>
                      </label>
                      <span className="text-[10px] font-medium text-slate-500">Bank Ref / RTGS Code</span>
                    </div>

                    <textarea
                      rows={3}
                      value={pastedPaymentDetails}
                      onChange={(e) => {
                        setPastedPaymentDetails(e.target.value);
                        if (!paymentReference && e.target.value.trim()) {
                          setPaymentReference(e.target.value.trim().slice(0, 16));
                        }
                      }}
                      placeholder="Paste your DTB bank deposit slip, RTGS confirmation code, or electronic transfer receipt here..."
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg text-slate-900 bg-slate-50/50 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />

                    {/* Confirmation Tab / Button */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-1 border-t border-slate-100">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-slate-500 italic">
                          Paste your genuine DTB bank deposit slip or RTGS confirmation above.
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={handleConfirmPaymentAndSubmit}
                        disabled={!pastedPaymentDetails.trim() || isSubmitting}
                        className="py-2.5 px-5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-2 shadow-sm"
                        title="Click confirmation tab to send new account details to AfyaConnect SuperAdmin"
                      >
                        {isSubmitting ? (
                          <>
                            <RefreshCw className="w-4 h-4 animate-spin" />
                            <span>Submitting to SuperAdmin...</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                            <span>Confirm Payment &amp; Proceed to Legal Acceptance ➔</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}
                </>
              )}
            </div>
          )}

          {/* STEP 6: Review & Final Activation */}
          {step === 6 && (
            <div className="space-y-4 animate-in fade-in">
              <div className="border-b border-slate-200 pb-3">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-600" />
                  <span>
                    {facilityType === 'professional_centre'
                      ? 'Step 6: Review & Submit Professional Centre Application'
                      : 'Step 6: Review & Activate Pharmacy Profile'}
                  </span>
                </h3>
                <p className="text-slate-500 text-xs mt-0.5">
                  Confirm all details below before submitting to AfyaConnect SuperAdmin for activation.
                </p>
              </div>

              {/* Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Facility Summary */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-emerald-600" />
                    <span>
                      {facilityType === 'professional_centre'
                        ? `Professional Centre (${practiceMode === 'individual' ? 'Individual Practice' : 'Corporate /Multi-Professional Centre'})`
                        : 'Pharmacy Facility'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-700"><strong>Name:</strong> {pharmacyName}</div>
                  {facilityType === 'professional_centre' && (
                    <div className="text-xs text-slate-700">
                      <strong>Discipline &amp; Body:</strong> {selectedCategory?.name} ({licensingBody})
                    </div>
                  )}
                  <div className="text-xs text-slate-700"><strong>License No:</strong> {regNumber}</div>
                  <div className="text-xs text-slate-700">
                    <strong>
                      {facilityType === 'professional_centre'
                        ? practiceMode === 'individual'
                          ? 'Practitioner:'
                          : 'Lead Practitioner:'
                        : 'Superintendent:'}
                    </strong>{' '}
                    {superintendentName} ({superintendentRegNumber})
                  </div>
                  {facilityType === 'professional_centre' && (
                    <div className="text-xs text-slate-700">
                      <strong>Consultations:</strong>{' '}
                      {[
                        consultationModes.physical && 'In-Person',
                        consultationModes.phone && 'Phone',
                        consultationModes.video && 'Video',
                        consultationModes.chat && 'Chat',
                      ]
                        .filter(Boolean)
                        .join(', ')}{' '}
                      · KES {Number(consultationFeeKes || 1500).toLocaleString()}
                    </div>
                  )}
                  <div className="text-xs text-slate-700"><strong>Location:</strong> {county} · {address || townEstate}</div>
                  <div className="text-xs text-slate-700"><strong>Facility Phone:</strong> {facilityPhone}</div>
                </div>

                {/* Administrator & Subscription */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4 text-emerald-600" />
                    <span>
                      {facilityType === 'professional_centre' && practiceMode === 'individual'
                        ? 'Practitioner Account & Subscription'
                        : 'Administrator & Subscription'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-700">
                    <strong>{facilityType === 'professional_centre' && practiceMode === 'individual' ? 'Practitioner:' : 'Admin Name:'}</strong>{' '}
                    {adminName}
                  </div>
                  <div className="text-xs text-slate-700"><strong>Login Email:</strong> {adminEmail}</div>
                  <div className="text-xs text-slate-700">
                    <strong>Commercial Plan:</strong>{' '}
                    {facilityType === 'professional_centre'
                      ? `${currentNonPharmacyPlan?.name || selectedPlan} (${billingCycle === 'annual' ? 'Annual Plan' : billingCycle === 'quarterly' ? 'Quarterly Plan' : 'Monthly Plan'} · KES ${currentPrice.toLocaleString()})`
                      : `${currentPackage?.name || selectedPlan.toUpperCase()} (${billingCycle === 'annual' ? 'Annual Plan' : 'Monthly Plan'} · KES ${currentPrice.toLocaleString()})`}
                  </div>
                  <div className="text-xs text-slate-700"><strong>Cloud Telephony:</strong> RP Digital Phone Assigned</div>
                </div>

                {/* KYC Verification Verified Card */}
                <div className="p-3.5 bg-emerald-50/60 border border-emerald-300 rounded-xl space-y-1.5">
                  <div className="font-bold text-emerald-950 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    <span>KYC Regulatory Documents (4 of 4 Verified)</span>
                  </div>
                  <div className="text-[11px] text-slate-700 space-y-0.5">
                    <div>✓ {kycDocs.ppb_license?.file_name} ({kycLabels.doc1Short})</div>
                    <div>✓ {kycDocs.superintendent_license?.file_name} ({kycLabels.doc2Short})</div>
                    <div>✓ {kycDocs.incorporation_cert?.file_name} ({kycLabels.doc3Short})</div>
                    <div>✓ {kycDocs.kra_pin?.file_name} ({kycLabels.doc4Short})</div>
                  </div>
                </div>

                {/* Payment Record Card */}
                <div className="p-3.5 bg-emerald-50/60 border border-emerald-300 rounded-xl space-y-1.5">
                  <div className="font-bold text-emerald-950 flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4 text-emerald-700" />
                    <span>
                      {effectiveFreeTrial
                        ? `${currentNonPharmacyPlan?.trial_days_default || 14}-Day Free Trial Enrollment`
                        : 'Activation Payment Reference Submitted'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-700 space-y-0.5">
                    <div><strong>Amount Due Now:</strong> KES {currentPrice.toLocaleString()}</div>
                    <div>
                      <strong>Method:</strong>{' '}
                      {effectiveFreeTrial
                        ? 'FREE TRIAL'
                        : paymentMethod.toUpperCase()}
                    </div>
                    {!effectiveFreeTrial && (
                      <div><strong>Receipt / Reference:</strong> <span className="font-mono">{paymentReference || 'Pending Verification'}</span></div>
                    )}
                    <div>
                      <strong>Status:</strong>{' '}
                      <span className="font-bold text-emerald-800">
                        {effectiveFreeTrial
                          ? 'FREE TRIAL (PENDING KYC APPROVAL)'
                          : 'PENDING SUPERADMIN VERIFICATION'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Schedule 1–3 Partner Legal Agreement & Privacy Policy Acceptance */}
              <div className="p-4 bg-slate-50 border border-slate-300 rounded-xl space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-emerald-700" />
                      <span>Partner Legal Agreements &amp; Schedule 3 Electronic Acceptance</span>
                    </h4>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Applying Partners must review and electronically accept both agreements prior to SuperAdmin verification.
                    </p>
                  </div>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-900 text-white w-fit shrink-0">
                    Effective 20 Nov 2026 · v1.0
                  </span>
                </div>

                {/* Two Official Documents Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3 bg-white border border-slate-200 rounded-xl flex flex-col justify-between space-y-2.5">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-bold text-slate-900 text-xs">
                          1. Facility &amp; Pharmacy Partner Terms of Service
                        </div>
                        {hasOpenedTerms && (
                          <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 shrink-0">
                            ✓ REVIEWED
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        v1.0 · Binding contractual framework between Facility Partner &amp; Klinik Telehealth Limited (Sections 1–25, Schedules 1–3).
                      </p>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => openAgreementReader('facility-partner-terms')}
                        className="flex-1 py-1.5 px-2.5 text-[11px] font-bold text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Read Full Terms</span>
                      </button>
                      <a
                        href={FACILITY_PARTNER_TERMS_PDF_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setHasOpenedTerms(true)}
                        className="py-1.5 px-2.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>PDF</span>
                      </a>
                    </div>
                  </div>

                  <div className="p-3 bg-white border border-slate-200 rounded-xl flex flex-col justify-between space-y-2.5">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-bold text-slate-900 text-xs">
                          2. Facility Privacy Policy &amp; Data Protection Notice
                        </div>
                        {hasOpenedPrivacy && (
                          <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 shrink-0">
                            ✓ REVIEWED
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        v1.0 · Kenya DPA 2019 notice governing Facility data, Controller/Processor duties &amp; sensitive health data protection (Sections 1–9).
                      </p>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => openAgreementReader('facility-privacy-policy')}
                        className="flex-1 py-1.5 px-2.5 text-[11px] font-bold text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Read Full Notice</span>
                      </button>
                      <a
                        href={FACILITY_PRIVACY_POLICY_PDF_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setHasOpenedPrivacy(true)}
                        className="py-1.5 px-2.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>PDF</span>
                      </a>
                    </div>
                  </div>
                </div>

                {/* Schedule 3 Execution Inputs */}
                <div className="p-3.5 bg-white border border-slate-200 rounded-xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-slate-800">
                      Schedule 3: Partner Acceptance Particulars
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">
                      Date of Acceptance: {new Date().toISOString().slice(0, 10)} · {adminEmail}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Schedule 1 Facility Category *
                      </label>
                      <select
                        value={schedule1Category}
                        onChange={(e) => setSchedule1Category(e.target.value)}
                        className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      >
                        {SCHEDULE1_FACILITY_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Authorised Representative *
                      </label>
                      <input
                        type="text"
                        value={authorisedRepresentative}
                        onChange={(e) => setAuthorisedRepresentative(e.target.value)}
                        placeholder="Full legal name of signatory"
                        className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Designation / Capacity *
                      </label>
                      <input
                        type="text"
                        value={representativeDesignation}
                        onChange={(e) => setRepresentativeDesignation(e.target.value)}
                        placeholder="e.g. Director / Superintendent Pharmacist"
                        className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Binding Acceptance Checkboxes */}
                  <div className="space-y-2.5 pt-1">
                    <label className="flex items-start gap-2.5 cursor-pointer text-xs text-slate-800 p-2.5 rounded-lg bg-slate-50 border border-slate-200 hover:border-emerald-300 transition-colors">
                      <input
                        type="checkbox"
                        checked={agreePpbCompliance}
                        onChange={(e) => setAgreePpbCompliance(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span className="leading-relaxed">
                        <strong>I Agree and Accept — Partner Terms of Service (Schedule 3, Clauses 1–5):</strong> I confirm that (1) I am authorised to represent the applying Facility; (2) all supplied information and regulatory documents are genuine and authentic; (3) the Facility holds or will obtain before activation all licences required for its intended activities (
                        {facilityType === 'professional_centre'
                          ? `${licensingBody} & Digital Health Agency`
                          : 'PPB Cap 244 & Good Pharmacy Practice'}
                        ); (4) I have read and understood the <strong>AfyaConnect Facility &amp; Pharmacy Partner Terms of Service (v1.0)</strong>; and (5) the Facility agrees to comply with all obligations applicable to <strong>{schedule1Category}</strong>.
                      </span>
                    </label>

                    <label className="flex items-start gap-2.5 cursor-pointer text-xs text-slate-800 p-2.5 rounded-lg bg-slate-50 border border-slate-200 hover:border-emerald-300 transition-colors">
                      <input
                        type="checkbox"
                        checked={agreeOdpcPrivacy}
                        onChange={(e) => setAgreeOdpcPrivacy(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span className="leading-relaxed">
                        <strong>I Agree and Accept — Facility Privacy Policy &amp; Data Protection Notice (Schedule 3, Clause 6):</strong> I acknowledge the <strong>AfyaConnect Facility Privacy Policy and Data Protection Notice (v1.0)</strong> and commit to Kenya Data Protection Act, 2019 safeguards, strict tenant isolation, and patient health-data confidentiality.
                      </span>
                    </label>

                    <label className="flex items-start gap-2.5 cursor-pointer text-xs text-slate-800 p-2.5 rounded-lg bg-slate-50 border border-slate-200 hover:border-emerald-300 transition-colors">
                      <input
                        type="checkbox"
                        checked={agreeProviderDpa}
                        onChange={(e) => setAgreeProviderDpa(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span className="leading-relaxed">
                        <strong>I Execute &amp; Accept — Provider Data Processing Agreement (DPA v1.0 &amp; Schedule 1 Sub-processors):</strong> As Clinical Data Controller, our Facility executes the 22-clause{' '}
                        <a
                          href="/provider-dpa"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-emerald-700 underline font-semibold"
                        >
                          Provider Data Processing Agreement (v1.0)
                        </a>{' '}
                        and acknowledges Schedule 1 authorised sub-processors governing clinical record hosting by Klinik Telehealth Limited.
                      </span>
                    </label>
                  </div>

                  {/* Electronic Signature */}
                  <div className="pt-1 flex flex-col sm:flex-row sm:items-end gap-3">
                    <div className="flex-1">
                      <label className="block text-[11px] font-bold text-slate-900 mb-1">
                        Electronic Signature / Acceptance (Type Full Legal Name) *
                      </label>
                      <input
                        type="text"
                        value={electronicSignature}
                        onChange={(e) => setElectronicSignature(e.target.value)}
                        placeholder={authorisedRepresentative ? `Type "${authorisedRepresentative}" to sign electronically` : 'Type your full legal name as electronic signature'}
                        className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-emerald-50/30 text-slate-900 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      />
                    </div>
                    {authorisedRepresentative.trim() && electronicSignature.trim() !== authorisedRepresentative.trim() && (
                      <button
                        type="button"
                        onClick={() => setElectronicSignature(authorisedRepresentative.trim())}
                        className="py-2 px-3 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg text-[11px] font-semibold text-slate-800 cursor-pointer shrink-0"
                      >
                        Sign as {authorisedRepresentative.trim()}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <HoneypotFields controller={botDefense} />
              <BotDefenseGuard controller={botDefense} />
            </div>
          )}

          {/* STEP 7: Client Account Pending Approval & Congratulations Screen */}
          {step === 7 && activatedResult && (
            <div className="py-6 px-4 space-y-5 animate-in zoom-in-95">
              {!isApprovedLive ? (
                activatedResult.pharmacy.approval_status === 'rejected' ? (
                  /* APPLICATION REJECTED / ACTION REQUIRED (USER REQUIREMENT) */
                  <div className="text-center space-y-4 max-w-xl mx-auto animate-in zoom-in-95">
                    <div className="w-16 h-16 rounded-full bg-rose-100 text-rose-700 mx-auto flex items-center justify-center shadow-lg ring-8 ring-rose-50">
                      <AlertTriangle className="w-10 h-10" />
                    </div>

                    <div>
                      <span className="text-[11px] font-mono uppercase font-bold px-3 py-1 rounded-full bg-rose-100 text-rose-900 border border-rose-300">
                        Action Required: Application Needs Correction
                      </span>
                      <h3 className="text-xl sm:text-2xl font-black text-slate-900 mt-2.5">
                        Application Reviewed — Corrections Required
                      </h3>
                      <p className="text-xs text-slate-600 max-w-md mx-auto mt-1 leading-relaxed">
                        AfyaConnect SuperAdmin reviewed the submission for <strong>{activatedResult.pharmacy.name}</strong> and requested specific corrections before your account can be approved.
                      </p>
                    </div>

                    {/* Rejection Feedback Box */}
                    <div className="p-4 bg-rose-50 border-2 border-rose-300 rounded-xl text-left space-y-2.5 text-xs shadow-2xs">
                      <div className="flex items-center justify-between border-b border-rose-200 pb-2">
                        <div className="flex items-center gap-1.5 font-bold text-rose-950">
                          <AlertCircle className="w-4 h-4 text-rose-600" />
                          <span>SuperAdmin Feedback &amp; Rejection Reason:</span>
                        </div>
                        {activatedResult.pharmacy.rejected_at && (
                          <span className="text-[10px] text-rose-700 font-mono">
                            {new Date(activatedResult.pharmacy.rejected_at).toLocaleString()}
                          </span>
                        )}
                      </div>

                      <div className="p-3 bg-white rounded-lg border border-rose-200 text-rose-950 font-mono text-xs whitespace-pre-wrap leading-relaxed shadow-inner">
                        {activatedResult.pharmacy.rejection_reason || 'Please review your uploaded KYC documents or payment confirmation details.'}
                      </div>

                      <div className="text-[11px] text-rose-800 pt-1 font-medium">
                        Click the buttons below to amend the flagged documents or payment confirmation details. All your previously entered information has been preserved.
                      </div>
                    </div>

                    {statusCheckMessage && (
                      <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-lg text-emerald-900 text-xs font-semibold animate-in fade-in">
                        {statusCheckMessage}
                      </div>
                    )}

                    {/* Action buttons for corrections */}
                    <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setStep(4)}
                        className="w-full sm:w-auto py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Correct KYC Documents (Step 4)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setStep(5)}
                        className="w-full sm:w-auto py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>Update Payment Slip (Step 5)</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleCheckLiveApprovalStatus}
                        disabled={isCheckingStatus}
                        className="w-full sm:w-auto py-2.5 px-4 border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold rounded-xl text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isCheckingStatus ? 'animate-spin' : ''}`} />
                        <span>Check Status</span>
                      </button>

                      <button
                        type="button"
                        onClick={onClose}
                        className="w-full sm:w-auto py-2.5 px-4 border border-slate-200 hover:bg-slate-100 text-slate-600 font-medium rounded-xl text-xs transition-colors cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                  </div>
                ) : (
                  /* CLIENT ACCOUNT PENDING APPROVAL (User Requirement) */
                  <div className="text-center space-y-4 max-w-xl mx-auto">
                    <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-700 mx-auto flex items-center justify-center shadow-lg ring-8 ring-amber-50 animate-pulse">
                      <Clock className="w-10 h-10" />
                    </div>

                    <div>
                      <span className="text-[11px] font-mono uppercase font-bold px-3 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                        Client Account Pending SuperAdmin Approval
                      </span>
                      <h3 className="text-xl sm:text-2xl font-black text-slate-900 mt-2.5">
                        Account Submitted — Pending SuperAdmin Approval
                      </h3>
                      <p className="text-xs text-slate-600 max-w-md mx-auto mt-1 leading-relaxed">
                        Thank you for registering <strong>{activatedResult.pharmacy.name}</strong>. Your regulatory KYC documents and payment confirmation details have been safely transmitted to <strong>AfyaConnect SuperAdmin</strong> for review &amp; approval.
                      </p>
                    </div>

                    {/* Submission Details Card */}
                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-left space-y-2.5 text-xs shadow-2xs">
                      <div className="flex justify-between border-b border-slate-200 pb-1.5">
                        <span className="text-slate-500 font-medium">Facility Assigned Code:</span>
                        <strong className="font-mono text-emerald-800 font-bold">{activatedResult.pharmacy.pharmacy_code}</strong>
                      </div>
                      <div className="flex justify-between border-b border-slate-200 pb-1.5">
                        <span className="text-slate-500 font-medium">
                          {activatedResult.pharmacy.facility_type === 'professional_centre' || facilityType === 'professional_centre'
                            ? 'Professional Centre / Practice:'
                            : 'Pharmacy Facility Name:'}
                        </span>
                        <strong className="text-slate-900">{activatedResult.pharmacy.name}</strong>
                      </div>
                      <div className="flex justify-between border-b border-slate-200 pb-1.5">
                        <span className="text-slate-500 font-medium">
                          {activatedResult.pharmacy.facility_type === 'professional_centre' || facilityType === 'professional_centre'
                            ? practiceMode === 'individual'
                              ? 'Practitioner:'
                              : 'Lead Practitioner:'
                            : 'Superintendent Pharmacist:'}
                        </span>
                        <strong className="text-slate-900">{activatedResult.pharmacy.superintendent_name}</strong>
                      </div>
                      <div className="flex justify-between border-b border-slate-200 pb-1.5">
                        <span className="text-slate-500 font-medium">
                          {activatedResult.pharmacy.facility_type === 'professional_centre' && practiceMode === 'individual'
                            ? 'Practitioner Login Email:'
                            : 'Administrator Login Email:'}
                        </span>
                        <strong className="text-slate-900 font-mono">{activatedResult.user.email}</strong>
                      </div>
                      <div className="flex justify-between border-b border-slate-200 pb-1.5">
                        <span className="text-slate-500 font-medium">Payment Channel Used:</span>
                        <strong className="text-slate-800">
                          {paymentMethod === 'bank_transfer'
                            ? `${bankName} (${bankAccountNumber})`
                            : `${paybillBusinessName}: ${paybillNumber} · A/c: ${paybillAccount}`}
                        </strong>
                      </div>
                      <div className="flex justify-between border-b border-slate-200 pb-1.5">
                        <span className="text-slate-500 font-medium">Amount Confirmed:</span>
                        <strong className="font-mono text-emerald-800 font-bold">KES {currentPrice.toLocaleString()}</strong>
                      </div>
                      {(activatedResult.partner_acceptance || activatedResult.pharmacy.partner_acceptance) && (
                        <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg space-y-1">
                          <div className="flex justify-between">
                            <span className="text-emerald-800 font-medium">Schedule 3 Acceptance Ref:</span>
                            <strong className="font-mono text-emerald-950 font-bold">
                              {(activatedResult.partner_acceptance || activatedResult.pharmacy.partner_acceptance)?.acceptance_reference}
                            </strong>
                          </div>
                          <div className="flex justify-between text-[11px] text-emerald-800">
                            <span>Signed By ({(activatedResult.partner_acceptance || activatedResult.pharmacy.partner_acceptance)?.designation}):</span>
                            <strong className="font-mono">
                              {(activatedResult.partner_acceptance || activatedResult.pharmacy.partner_acceptance)?.electronic_signature}
                            </strong>
                          </div>
                          <div className="flex items-center gap-3 pt-1 text-[11px]">
                            <a
                              href={FACILITY_PARTNER_TERMS_PDF_URL}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-emerald-700 hover:underline font-semibold flex items-center gap-1"
                            >
                              <ExternalLink className="w-3 h-3" /> Partner Terms v1.0 PDF
                            </a>
                            <a
                              href={FACILITY_PRIVACY_POLICY_PDF_URL}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-emerald-700 hover:underline font-semibold flex items-center gap-1"
                            >
                              <ExternalLink className="w-3 h-3" /> Facility Privacy Policy v1.0 PDF
                            </a>
                          </div>
                        </div>
                      )}

                      {/* Pasted Confirmation Details Display */}
                      <div className="pt-1">
                        <span className="text-slate-500 font-medium block text-[11px] mb-1">
                          Pasted Payment Confirmation Details:
                        </span>
                        <div className="p-2.5 bg-slate-900 text-emerald-400 rounded-lg font-mono text-[11px] whitespace-pre-wrap border border-slate-800">
                          {pastedPaymentDetails || paymentReference}
                        </div>
                      </div>
                    </div>

                    {/* Status Note */}
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2.5 text-left">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <strong className="block font-semibold">SuperAdmin Review in Progress</strong>
                        <span>
                          Once SuperAdmin approves your account, an automated congratulations notification will be sent to <strong>{activatedResult.user.phone || mpesaPhone}</strong> with clearance to sign in. Standard turnaround: 15–30 minutes.
                        </span>
                      </div>
                    </div>

                    {statusCheckMessage && (
                      <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-lg text-emerald-900 text-xs font-semibold animate-in fade-in">
                        {statusCheckMessage}
                      </div>
                    )}

                    {/* Status Checker & Action Buttons */}
                    <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={handleCheckLiveApprovalStatus}
                        disabled={isCheckingStatus}
                        className="w-full sm:w-auto py-2.5 px-5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-xl text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-2xs"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isCheckingStatus ? 'animate-spin' : ''}`} />
                        <span>Check Live Approval Status</span>
                      </button>

                      <button
                        type="button"
                        onClick={onClose}
                        className="w-full sm:w-auto py-2.5 px-5 border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold rounded-xl text-xs transition-colors cursor-pointer"
                      >
                        Return to Sign In
                      </button>
                    </div>
                  </div>
                )
              ) : (
                /* CONGRATULATIONS SCREEN (Triggered Once SuperAdmin Approves) */
                <div className="text-center space-y-4 max-w-xl mx-auto animate-in zoom-in-95">
                  <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center shadow-lg ring-8 ring-emerald-50">
                    <CheckCircle2 className="w-10 h-10" />
                  </div>

                  <div>
                    <span className="text-[11px] font-mono uppercase font-bold px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                      Profile Officially Approved &amp; Active
                    </span>
                    <h3 className="text-xl sm:text-2xl font-black text-slate-900 mt-2.5">
                      🎉 Congratulations! {activatedResult.pharmacy.name} is Live
                    </h3>
                    <p className="text-xs text-slate-600 max-w-md mx-auto mt-1 leading-relaxed">
                      {activatedResult.pharmacy.facility_type === 'professional_centre' || facilityType === 'professional_centre'
                        ? 'AfyaConnect SuperAdmin has verified your practitioner credentials and approved your subscription. Your Professional Centre account is cleared to sign in and accept bookings.'
                        : 'AfyaConnect SuperAdmin has reviewed your regulatory documents and approved your subscription payment confirmation. Congratulations notification has been sent for the new pharmacy admin to log in to their account.'}
                    </p>
                  </div>

                  {/* Provisioned credentials box */}
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-left space-y-2 text-xs shadow-2xs">
                    <div className="flex justify-between border-b border-slate-200 pb-1.5">
                      <span className="text-slate-500">Facility Code:</span>
                      <strong className="font-mono text-emerald-800 font-bold">{activatedResult.pharmacy.pharmacy_code}</strong>
                    </div>
                    <div className="flex justify-between border-b border-slate-200 pb-1.5">
                      <span className="text-slate-500">Telephony DID Number:</span>
                      <strong className="font-mono text-slate-800">{activatedResult.pharmacy.communications?.did_number || '+254 20 701 3414'}</strong>
                    </div>
                    <div className="flex justify-between border-b border-slate-200 pb-1.5">
                      <span className="text-slate-500">Login Email:</span>
                      <strong className="text-slate-800 font-mono">{activatedResult.user.email}</strong>
                    </div>
                    <div className="flex justify-between border-b border-slate-200 pb-1.5">
                      <span className="text-slate-500">Subscription Edition:</span>
                      <strong className="capitalize text-emerald-700 font-bold">{activatedResult.pharmacy.subscription_plan}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Payment Reference:</span>
                      <strong className="font-mono text-slate-700">{paymentReference}</strong>
                    </div>
                  </div>

                  <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => onSuccess(activatedResult.user, activatedResult.pharmacy)}
                      className="w-full sm:w-auto py-3 px-6 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 text-sm"
                    >
                      <span>
                        {activatedResult.pharmacy.facility_type === 'professional_centre' || facilityType === 'professional_centre'
                          ? practiceMode === 'individual'
                            ? 'Log In to Practitioner Workspace'
                            : 'Log In to Professional Centre Dashboard'
                          : 'Log In to Pharmacy Account Now'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Bottom Footer Navigation */}
        {step <= 6 && (
          <div className="bg-slate-50 p-3.5 sm:p-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div>
              {step > 1 ? (
                <button
                  type="button"
                  onClick={handlePrev}
                  className="min-h-[42px] py-2 px-3.5 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100 font-semibold transition-colors flex items-center gap-1.5 cursor-pointer text-xs"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] py-2 px-3.5 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100 font-semibold transition-colors text-xs cursor-pointer"
                >
                  Return to Sign In
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-400 font-medium hidden sm:inline">Step {step} of 6</span>

              {activatedResult?.pharmacy?.id && activatedResult.pharmacy.approval_status === 'rejected' && (
                <button
                  type="button"
                  onClick={handleResubmitCorrectedApplication}
                  disabled={isSubmitting}
                  className="min-h-[42px] py-2 px-3.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer text-xs shadow-xs"
                  title="Resubmit your corrected documents directly to SuperAdmin"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Resubmitting...</span>
                    </>
                  ) : (
                    <>
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Resubmit Corrected Application</span>
                    </>
                  )}
                </button>
              )}

              {step < 6 ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="min-h-[42px] py-2 px-4 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer text-xs"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinalSubmit}
                  disabled={
                    isSubmitting ||
                    (botDefense.status === 'locked' && botDefense.lockCountdown > 0) ||
                    !agreePpbCompliance ||
                    !agreeOdpcPrivacy ||
                    !agreeProviderDpa ||
                    !authorisedRepresentative.trim() ||
                    !representativeDesignation.trim() ||
                    !electronicSignature.trim()
                  }
                  className="min-h-[44px] py-2 px-5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-lg transition-colors flex items-center gap-2 cursor-pointer text-xs shadow-xs"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Submitting Application...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>
                        {facilityType === 'professional_centre'
                          ? 'I Agree & Submit Application'
                          : 'I Agree & Activate Pharmacy Application'}
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* IN-MODAL FULL LEGAL AGREEMENT READER */}
      {legalReaderSlug && legalReaderDoc && (
        <div className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[88vh] flex flex-col border border-slate-300 overflow-hidden">
            <div className="p-4 sm:p-5 bg-slate-900 text-white flex items-start justify-between gap-3 shrink-0">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono uppercase font-bold px-2 py-0.5 rounded bg-emerald-500 text-white">
                    v{legalReaderDoc.version}
                  </span>
                  <span className="text-[11px] font-mono text-slate-300">
                    Effective: {legalReaderDoc.effective_date} · Republic of Kenya
                  </span>
                </div>
                <h3 className="text-base font-bold mt-1">{legalReaderDoc.document_title}</h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={
                    legalReaderDoc.pdf_url ||
                    (legalReaderSlug === 'facility-partner-terms'
                      ? FACILITY_PARTNER_TERMS_PDF_URL
                      : FACILITY_PRIVACY_POLICY_PDF_URL)
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Official PDF</span>
                </a>
                <button
                  type="button"
                  onClick={() => setLegalReaderSlug(null)}
                  className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-700 leading-relaxed flex-1">
              {legalReaderDoc.sections.map((sec) => (
                <section key={sec.id} className="space-y-1.5 border-b border-slate-100 pb-3 last:border-b-0">
                  <h4 className="text-sm font-bold text-slate-900">
                    {sec.number ? `${sec.number}. ` : ''}
                    {sec.title}
                  </h4>
                  <p className="text-slate-700">{sec.content}</p>
                  {sec.bullets && sec.bullets.length > 0 && (
                    <ul className="list-disc pl-5 space-y-1 text-slate-600">
                      {sec.bullets.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  )}
                  {sec.subsections && sec.subsections.length > 0 && (
                    <div className="pl-3 space-y-2 border-l-2 border-slate-200 mt-2">
                      {sec.subsections.map((sub, si) => (
                        <div key={si} className="space-y-1">
                          <div className="font-bold text-slate-800">{sub.subtitle}</div>
                          <p className="text-slate-600">{sub.content}</p>
                          {sub.bullets && sub.bullets.length > 0 && (
                            <ul className="list-disc pl-5 space-y-0.5 text-slate-600">
                              {sub.bullets.map((sb, bi) => (
                                <li key={bi}>{sb}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              ))}
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
              <span className="text-[11px] text-slate-500">
                Operator: Klinik Telehealth Limited · Platform: AfyaConnect
              </span>
              <button
                type="button"
                onClick={() => setLegalReaderSlug(null)}
                className="py-2 px-4 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg cursor-pointer"
              >
                Close &amp; Return to Acceptance Form
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
