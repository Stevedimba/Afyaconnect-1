import React, { useState, useEffect } from 'react';
import {
  Users,
  ShieldAlert,
  Building,
  DollarSign,
  HeartPulse,
  HeartHandshake,
  Lock,
  Unlock,
  CheckCircle2,
  AlertTriangle,
  Plus,
  RefreshCw,
  Search,
  ExternalLink,
  Phone,
  Mail,
  Shield,
  FileText,
  FileCheck2,
  Calendar,
  Layers,
  ArrowRight,
  UserCheck,
  X,
  CreditCard,
  Building2,
  Eye,
  EyeOff,
  Truck,
  Sparkles,
  Info,
} from 'lucide-react';
import {
  Sponsor,
  Payer,
  Caregiver,
  PatientCareCircle,
  PatientRecord,
  PharmacyTenant,
} from '../../types';
import { api } from '../../services/api';
import {
  useCreateForm,
  FRIENDLY_FORM_ERRORS,
  phonesMatchKenyan,
  emitAppToast,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface CareCircleCoverageManagementProps {
  patients: PatientRecord[];
  activePharmacy?: PharmacyTenant | null;
  onRefresh: () => void;
}

export const CareCircleCoverageManagement: React.FC<CareCircleCoverageManagementProps> = ({
  patients,
  activePharmacy,
  onRefresh,
}) => {
  const [activeTab, setActiveTab] = useState<'circles' | 'sponsors' | 'payers' | 'caregivers' | 'permissions'>('circles');
  const [careCircles, setCareCircles] = useState<PatientCareCircle[]>([]);
  const [sponsors, setSponsors] = useState<Sponsor[]>([]);
  const [payers, setPayers] = useState<Payer[]>([]);
  const [caregivers, setCaregivers] = useState<Caregiver[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [notification, setNotification] = useState<string | null>(null);

  // Modals state
  const [showAddSponsorModal, setShowAddSponsorModal] = useState(false);
  const [showAddPayerModal, setShowAddPayerModal] = useState(false);
  const [showAddCaregiverModal, setShowAddCaregiverModal] = useState(false);
  const [showLinkCircleModal, setShowLinkCircleModal] = useState(false);
  const [selectedCircleForDossier, setSelectedCircleForDossier] = useState<PatientCareCircle | null>(null);
  const [dpaModalData, setDpaModalData] = useState<{ circle: PatientCareCircle; key: keyof PatientCareCircle['permissions'] } | null>(null);

  // New Sponsor Form
  const [newSponsorForm, setNewSponsorForm] = useState({
    name: '',
    type: 'employer' as Sponsor['type'],
    contact_person: '',
    phone: '',
    email: '',
    relationship_to_patient: '',
    payment_method: 'corporate_invoice' as Sponsor['payment_method'],
    coverage_limit_kes: 300000,
  });

  // New Payer Form
  const [newPayerForm, setNewPayerForm] = useState({
    name: '',
    type: 'private_insurance' as Payer['type'],
    scheme_code: '',
    contact_person: '',
    phone: '',
    email: '',
    policy_number: '',
    coverage_limit_kes: 250000,
    copay_percentage: 10,
    preauth_required: true,
  });

  // New Caregiver Form
  const [newCaregiverForm, setNewCaregiverForm] = useState({
    patient_id: patients[0]?.id || '',
    name: '',
    relationship: 'spouse' as Caregiver['relationship'],
    phone: '',
    email: '',
    can_receive_deliveries: true,
    can_view_adherence_schedule: true,
    can_log_vitals: false,
    preferred_language: 'swahili' as const,
  });

  const sponsorForm = useCreateForm<
    'name' | 'contact_person' | 'phone' | 'coverage_limit_kes'
  >({ identifierLabel: 'Sponsor' });
  const payerForm = useCreateForm<
    'name' | 'scheme_code' | 'copay_percentage' | 'coverage_limit_kes'
  >({ identifierLabel: 'Scheme Code' });
  const caregiverForm = useCreateForm<
    'patient_id' | 'name' | 'phone'
  >({ identifierLabel: 'Caregiver' });

  const closeSponsorModal = () => {
    if (sponsorForm.isSubmitting) return;
    sponsorForm.resetFormState();
    setShowAddSponsorModal(false);
  };

  const closePayerModal = () => {
    if (payerForm.isSubmitting) return;
    payerForm.resetFormState();
    setShowAddPayerModal(false);
  };

  const closeCaregiverModal = () => {
    if (caregiverForm.isSubmitting) return;
    caregiverForm.resetFormState();
    setShowAddCaregiverModal(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const showToast = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3500);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [circlesList, sList, pList, cList] = await Promise.all([
        api.getCareCircles(),
        api.getSponsors(),
        api.getPayers(),
        api.getCaregivers(),
      ]);
      setCareCircles(circlesList);
      setSponsors(sList);
      setPayers(pList);
      setCaregivers(cList);
    } catch (e) {
      console.error('Error loading care circle data:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleTogglePermission = async (
    circle: PatientCareCircle,
    key: keyof PatientCareCircle['permissions']
  ) => {
    if (key === 'sponsor_can_view_clinical' && !circle.permissions.sponsor_can_view_clinical) {
      // Kenya Data Protection Act 2019 barrier - trigger in-app legal clearance confirmation
      setDpaModalData({ circle, key });
      return;
    }

    await executePermissionToggle(circle, key);
  };

  const executePermissionToggle = async (
    circle: PatientCareCircle,
    key: keyof PatientCareCircle['permissions']
  ) => {
    const updatedPermissions = {
      ...circle.permissions,
      [key]: !circle.permissions[key],
    };

    try {
      const updated = await api.updateCareCirclePermissions(circle.id, updatedPermissions);
      setCareCircles((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      showToast(`Updated permissions for ${circle.patient_name}'s Care Circle.`);
    } catch (e: any) {
      showToast(`Error updating permissions: ${e.message}`);
    }
  };

  const handleCreateSponsor = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = sponsorForm.validateFields([
      { field: 'name', value: newSponsorForm.name, required: true },
      { field: 'contact_person', value: newSponsorForm.contact_person, required: true },
      { field: 'phone', value: newSponsorForm.phone, required: true, type: 'phone' },
    ]);
    if (!ok) return;

    const dupPhone = sponsors.some((s) => phonesMatchKenyan(s.phone, newSponsorForm.phone));
    if (dupPhone) {
      sponsorForm.failField('phone', FRIENDLY_FORM_ERRORS.DUPLICATE_PHONE);
      return;
    }

    await sponsorForm.runSubmit(async () => {
      const created = await api.createSponsor({
        ...newSponsorForm,
        name: newSponsorForm.name.trim(),
        contact_person: newSponsorForm.contact_person.trim(),
        phone: newSponsorForm.phone.trim(),
        pharmacy_id: activePharmacy?.id || '',
      });
      setSponsors((prev) => [...prev, created]);
      setShowAddSponsorModal(false);
      sponsorForm.resetFormState();
      emitAppToast(`Sponsor ${created.name} created successfully`, 'success');
      showToast(`Sponsor ${created.name} created successfully`);
      setNewSponsorForm({
        name: '',
        type: 'employer',
        contact_person: '',
        phone: '',
        email: '',
        relationship_to_patient: '',
        payment_method: 'corporate_invoice',
        coverage_limit_kes: 300000,
      });
    });
  };

  const handleCreatePayer = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = payerForm.validateFields([
      { field: 'name', value: newPayerForm.name, required: true },
      { field: 'scheme_code', value: newPayerForm.scheme_code, required: true },
    ]);
    if (!ok) return;

    const cleanCode = newPayerForm.scheme_code.trim().toLowerCase();
    const dupCode = payers.some((p) => (p.scheme_code || '').trim().toLowerCase() === cleanCode);
    if (dupCode) {
      payerForm.failField('scheme_code', FRIENDLY_FORM_ERRORS.duplicateIdentifier('Scheme Code'));
      return;
    }

    await payerForm.runSubmit(async () => {
      const created = await api.createPayer({
        ...newPayerForm,
        name: newPayerForm.name.trim(),
        scheme_code: newPayerForm.scheme_code.trim(),
        pharmacy_id: activePharmacy?.id || '',
      });
      setPayers((prev) => [...prev, created]);
      setShowAddPayerModal(false);
      payerForm.resetFormState();
      emitAppToast(`Payer ${created.name} created successfully`, 'success');
      showToast(`Payer ${created.name} created successfully`);
      setNewPayerForm({
        name: '',
        type: 'private_insurance',
        scheme_code: '',
        contact_person: '',
        phone: '',
        email: '',
        policy_number: '',
        coverage_limit_kes: 250000,
        copay_percentage: 10,
        preauth_required: true,
      });
    });
  };

  const handleCreateCaregiver = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = caregiverForm.validateFields([
      { field: 'patient_id', value: newCaregiverForm.patient_id, required: true },
      { field: 'name', value: newCaregiverForm.name, required: true },
      { field: 'phone', value: newCaregiverForm.phone, required: true, type: 'phone' },
    ]);
    if (!ok) return;

    const dupPhone = caregivers.some((c) => phonesMatchKenyan(c.phone, newCaregiverForm.phone));
    if (dupPhone) {
      caregiverForm.failField('phone', FRIENDLY_FORM_ERRORS.DUPLICATE_PHONE);
      return;
    }

    await caregiverForm.runSubmit(async () => {
      const targetPatient = patients.find((p) => p.id === newCaregiverForm.patient_id);
      const created = await api.createCaregiver({
        ...newCaregiverForm,
        name: newCaregiverForm.name.trim(),
        phone: newCaregiverForm.phone.trim(),
        patient_name: targetPatient?.name || 'Assigned Patient',
        is_primary: true,
      });
      setCaregivers((prev) => [...prev, created]);
      setShowAddCaregiverModal(false);
      caregiverForm.resetFormState();
      emitAppToast(`Caregiver ${created.name} created successfully`, 'success');
      showToast(`Caregiver ${created.name} created successfully`);
      setNewCaregiverForm({
        patient_id: patients[0]?.id || '',
        name: '',
        relationship: 'spouse',
        phone: '',
        email: '',
        can_receive_deliveries: true,
        can_view_adherence_schedule: true,
        can_log_vitals: false,
        preferred_language: 'swahili',
      });
    });
  };

  return (
    <div className="space-y-6">
      {/* Toast */}
      {notification && (
        <div className="bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-xl border border-slate-800 flex items-center justify-between">
          <span className="font-medium">✓ {notification}</span>
          <button onClick={() => setNotification(null)} className="text-slate-400 hover:text-white cursor-pointer ml-3">
            ✕
          </button>
        </div>
      )}

      {/* Module Banner with Conceptual Explanation */}
      <div className="p-5 rounded-xl border border-slate-200 bg-gradient-to-r from-slate-900 via-slate-850 to-slate-900 text-white shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold uppercase tracking-wider">
                Kenya Digital Health Architecture
              </span>
              <span className="text-[11px] font-mono text-slate-300">
                Data Protection Act 2019 (ODPC Compliant)
              </span>
            </div>
            <h2 className="text-lg font-bold tracking-tight text-white flex items-center gap-2">
              <span>Patient Coverage &amp; Care Circle Architecture</span>
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Decoupling financial patronage from clinical dossiers. In Kenyan healthcare, a patient operates with three distinct, segregated entities with independent clearance boundaries:
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setShowAddSponsorModal(true)}
              className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Sponsor</span>
            </button>
            <button
              onClick={() => setShowAddPayerModal(true)}
              className="px-3 py-1.5 text-xs font-semibold bg-white text-slate-900 hover:bg-slate-100 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Payer</span>
            </button>
          </div>
        </div>

        {/* 3 Pillars Explanatory Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-4 mt-4 border-t border-slate-800 text-xs">
          {/* Pillar 1: Sponsor */}
          <div className="p-3 rounded-lg bg-slate-800/70 border border-slate-700/80 space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-bold text-amber-300 flex items-center gap-1.5">
                <span>💼</span> 1. SPONSOR
              </span>
              <span className="text-[10px] uppercase font-mono px-1.5 py-0.2 rounded bg-amber-400/20 text-amber-300 font-semibold">
                Financial Payer
              </span>
            </div>
            <p className="text-[11px] text-slate-300">
              Person/organisation paying for care (e.g. <strong>Employer</strong>, <strong>Diaspora relative</strong>, <strong>Charity</strong>).
            </p>
            <div className="pt-1 text-[10px] text-rose-300 flex items-center gap-1 font-medium">
              <EyeOff className="w-3 h-3 text-rose-400 shrink-0" />
              <span>Cannot view clinical notes or diagnosis simply because they pay!</span>
            </div>
          </div>

          {/* Pillar 2: Payer */}
          <div className="p-3 rounded-lg bg-slate-800/70 border border-slate-700/80 space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-bold text-blue-300 flex items-center gap-1.5">
                <span>🏛️</span> 2. PAYER
              </span>
              <span className="text-[10px] uppercase font-mono px-1.5 py-0.2 rounded bg-blue-400/20 text-blue-300 font-semibold">
                Underwriting Scheme
              </span>
            </div>
            <p className="text-[11px] text-slate-300">
              Insurance / medical scheme / national fund (e.g. <strong>SHA / NHIF</strong>, <strong>Jubilee</strong>, <strong>AAR</strong>).
            </p>
            <div className="pt-1 text-[10px] text-slate-300 flex items-center gap-1">
              <FileCheck2 className="w-3 h-3 text-blue-400 shrink-0" />
              <span>Pre-auth claims validation clearance with copay percentage.</span>
            </div>
          </div>

          {/* Pillar 3: Caregiver */}
          <div className="p-3 rounded-lg bg-slate-800/70 border border-slate-700/80 space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                <span>🩺</span> 3. CAREGIVER
              </span>
              <span className="text-[10px] uppercase font-mono px-1.5 py-0.2 rounded bg-emerald-400/20 text-emerald-300 font-semibold">
                Daily Care Partner
              </span>
            </div>
            <p className="text-[11px] text-slate-300">
              Person involved in daily care (e.g. <strong>Spouse</strong>, <strong>Adult Child</strong>, <strong>Home Nurse / CHP</strong>).
            </p>
            <div className="pt-1 text-[10px] text-emerald-300 flex items-center gap-1">
              <Truck className="w-3 h-3 text-emerald-400 shrink-0" />
              <span>Authorized to receive medication, see dosing schedule &amp; refill alerts.</span>
            </div>
          </div>
        </div>
      </div>

      {/* Module Navigation Tabs */}
      <div className="flex items-center justify-between border-b border-slate-200 pb-2 gap-2 overflow-x-auto">
        <div className="flex items-center gap-1.5">
          {[
            { id: 'circles', label: 'Patient Care Circles', count: careCircles.length },
            { id: 'sponsors', label: '1. Sponsors (Paying for Care)', count: sponsors.length },
            { id: 'payers', label: '2. Payers (Insurance & Schemes)', count: payers.length },
            { id: 'caregivers', label: '3. Caregivers (Care Partners)', count: caregivers.length },
            { id: 'permissions', label: 'Privacy & Permissions Guard', badge: 'DPA' },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                      isActive ? 'bg-slate-700 text-white' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
                {tab.badge && (
                  <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          onClick={loadData}
          className="p-1.5 text-slate-500 hover:text-slate-800 rounded-md hover:bg-slate-100 cursor-pointer"
          title="Refresh Data"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: PATIENT CARE CIRCLES (The 3-Pillar Triad Hierarchy) */}
      {/* ========================================================================= */}
      {activeTab === 'circles' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Active Patient Care &amp; Coverage Circles
              </h3>
              <p className="text-xs text-slate-500">
                Every patient mapped to their Sponsor (paying), Payer (scheme), and Caregiver (daily support)
              </p>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Filter patient circle..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-md w-60 focus:outline-none focus:ring-1 focus:ring-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {careCircles
              .filter(
                (c) =>
                  c.patient_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                  c.sponsor.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                  c.payer.name.toLowerCase().includes(searchQuery.toLowerCase())
              )
              .map((circle) => (
                <div
                  key={circle.id}
                  className="bg-white rounded-xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all p-5 space-y-4"
                >
                  {/* Patient Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-sm shrink-0">
                        {circle.patient_name.charAt(0)}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-base font-bold text-slate-900">
                            {circle.patient_name}
                          </h4>
                          <span className="text-[11px] font-mono font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                            {circle.patient_number}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500">
                          Primary Chronic Care Dossier · Scoped facility care
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <button
                        onClick={() => setSelectedCircleForDossier(circle)}
                        className="px-3 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Inspect Triad Dossier</span>
                      </button>
                    </div>
                  </div>

                  {/* Visual 3-Pillar Tree Structure */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200 font-sans text-xs">
                    {/* Branch 1: Sponsor */}
                    <div className="p-3 bg-white rounded-lg border border-slate-200 shadow-2xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-amber-900 flex items-center gap-1.5">
                          <span>├── 💼</span> Sponsor
                        </span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 capitalize">
                          {circle.sponsor.type.replace('_', ' ')}
                        </span>
                      </div>
                      <div>
                        <div className="font-semibold text-slate-900 text-sm">
                          {circle.sponsor.name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {circle.sponsor.relationship_to_patient || 'Financing Partner'}
                        </div>
                      </div>
                      <div className="pt-1 border-t border-slate-100 text-[11px] space-y-1">
                        <div className="flex items-center justify-between text-slate-600">
                          <span>Limit:</span>
                          <span className="font-mono font-bold text-slate-900">
                            KES {circle.sponsor.coverage_limit_kes.toLocaleString()}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-slate-600">
                          <span>Method:</span>
                          <span className="font-mono text-slate-700 capitalize">
                            {circle.sponsor.payment_method?.replace('_', ' ')}
                          </span>
                        </div>
                      </div>
                      <div className="pt-1.5 flex items-center gap-1 text-[10px] font-semibold text-rose-700 bg-rose-50 px-2 py-1 rounded border border-rose-100">
                        <Lock className="w-3 h-3 text-rose-600 shrink-0" />
                        <span>Clinical records blocked</span>
                      </div>
                    </div>

                    {/* Branch 2: Payer */}
                    <div className="p-3 bg-white rounded-lg border border-slate-200 shadow-2xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-blue-900 flex items-center gap-1.5">
                          <span>├── 🏛️</span> Payer
                        </span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                          {circle.payer.copay_percentage}% Copay
                        </span>
                      </div>
                      <div>
                        <div className="font-semibold text-slate-900 text-sm">
                          {circle.payer.name}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          Policy: {circle.payer.policy_number}
                        </div>
                      </div>
                      <div className="pt-1 border-t border-slate-100 text-[11px] space-y-1">
                        <div className="flex items-center justify-between text-slate-600">
                          <span>Scheme Code:</span>
                          <span className="font-mono text-slate-800 font-bold">{circle.payer.scheme_code}</span>
                        </div>
                        <div className="flex items-center justify-between text-slate-600">
                          <span>Pre-Auth:</span>
                          <span className="font-bold text-slate-800">
                            {circle.payer.preauth_required ? 'Required' : 'Automated'}
                          </span>
                        </div>
                      </div>
                      <div className="pt-1.5 flex items-center gap-1 text-[10px] font-semibold text-blue-700 bg-blue-50 px-2 py-1 rounded border border-blue-100">
                        <Shield className="w-3 h-3 text-blue-600 shrink-0" />
                        <span>Pre-auth claims clearance</span>
                      </div>
                    </div>

                    {/* Branch 3: Caregiver */}
                    <div className="p-3 bg-white rounded-lg border border-slate-200 shadow-2xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-emerald-900 flex items-center gap-1.5">
                          <span>└── 🩺</span> Caregiver
                        </span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 capitalize">
                          {circle.caregiver.relationship}
                        </span>
                      </div>
                      <div>
                        <div className="font-semibold text-slate-900 text-sm">
                          {circle.caregiver.name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Phone: <span className="font-mono text-slate-700">{circle.caregiver.phone}</span>
                        </div>
                      </div>
                      <div className="pt-1 border-t border-slate-100 text-[11px] space-y-1">
                        <div className="flex items-center justify-between text-slate-600">
                          <span>Receive Courier:</span>
                          <span className="font-bold text-emerald-700">
                            {circle.caregiver.can_receive_deliveries ? '✓ Authorized' : 'No'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-slate-600">
                          <span>Adherence Schedule:</span>
                          <span className="font-bold text-emerald-700">
                            {circle.caregiver.can_view_adherence_schedule ? '✓ Granted' : 'No'}
                          </span>
                        </div>
                      </div>
                      <div className="pt-1.5 flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-1 rounded border border-emerald-100">
                        <Truck className="w-3 h-3 text-emerald-600 shrink-0" />
                        <span>Physical care &amp; courier receiving</span>
                      </div>
                    </div>
                  </div>

                  {/* Granular Permission Toggles Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="text-slate-500 font-medium text-[11px]">Live Permissions Guard:</span>
                      <button
                        onClick={() => handleTogglePermission(circle, 'sponsor_can_view_clinical')}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                          circle.permissions.sponsor_can_view_clinical
                            ? 'bg-rose-50 text-rose-800 border-rose-200'
                            : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                        title="Click to toggle (Kenya DPA 2019 consent check enforced)"
                      >
                        {circle.permissions.sponsor_can_view_clinical ? (
                          <>
                            <Unlock className="w-3 h-3 text-rose-600" />
                            <span>Sponsor Clinical: UNLOCKED (Proxy Active)</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-3 h-3 text-slate-600" />
                            <span>Sponsor Clinical: BLOCKED (Safe)</span>
                          </>
                        )}
                      </button>

                      <button
                        onClick={() => handleTogglePermission(circle, 'sponsor_can_view_billing')}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        <span>Sponsor Invoices &amp; Balances: GRANTED</span>
                      </button>

                      <button
                        onClick={() => handleTogglePermission(circle, 'caregiver_can_receive_delivery')}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 cursor-pointer"
                      >
                        <Truck className="w-3 h-3 text-emerald-600" />
                        <span>Caregiver Delivery Sign-off: GRANTED</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: SPONSORS (Person or Organisation Paying for Care) */}
      {/* ========================================================================= */}
      {activeTab === 'sponsors' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base">💼</span>
                <h3 className="text-sm font-bold text-slate-900">
                  Registered Care Sponsors (Financing Entities)
                </h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Persons or organisations funding medication regimens (Employers, Diaspora Remittance Sponsors, Charities)
              </p>
            </div>
            <button
              onClick={() => setShowAddSponsorModal(true)}
              className="px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Register New Care Sponsor</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {sponsors.map((s) => (
              <div key={s.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">{s.name}</h4>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {s.relationship_to_patient || 'Financing Partner'}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-100 text-amber-900 border border-amber-200">
                    {s.type.replace('_', ' ')}
                  </span>
                </div>

                <div className="space-y-1.5 text-[11px] bg-white p-3 rounded-lg border border-slate-200">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Contact Person:</span>
                    <span className="font-medium text-slate-900">{s.contact_person}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Phone:</span>
                    <span className="font-mono text-slate-700">{s.phone}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Payment Method:</span>
                    <span className="font-mono capitalize text-slate-800">{s.payment_method?.replace('_', ' ')}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 pt-1 border-t border-slate-100">
                    <span>Coverage Benefit Cap:</span>
                    <span className="font-mono font-bold text-slate-900">
                      KES {s.coverage_limit_kes.toLocaleString()}
                    </span>
                  </div>
                  {s.balance_remaining_kes !== undefined && (
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Available Balance:</span>
                      <span className="font-mono font-bold text-emerald-700">
                        KES {s.balance_remaining_kes.toLocaleString()}
                      </span>
                    </div>
                  )}
                </div>

                <div className="p-2 bg-rose-50 rounded-lg border border-rose-200 text-[10px] text-rose-900 flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                    <span>Clinical records access: <strong>STRICTLY LOCKED</strong></span>
                  </div>
                  <span className="font-mono font-semibold text-rose-800">DPA Sec 29</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: PAYERS (Insurance / Medical Schemes / Public SHA Fund) */}
      {/* ========================================================================= */}
      {activeTab === 'payers' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base">🏛️</span>
                <h3 className="text-sm font-bold text-slate-900">
                  Medical Schemes, Insurers &amp; Institutional Payers
                </h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Claims adjudicators, national schemes (Social Health Authority), and corporate HMO underwriters
              </p>
            </div>
            <button
              onClick={() => setShowAddPayerModal(true)}
              className="px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Medical Scheme / Payer</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {payers.map((p) => (
              <div key={p.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">{p.name}</h4>
                    <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                      Scheme Code: {p.scheme_code}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-100 text-blue-900 border border-blue-200">
                    {p.type.replace('_', ' ')}
                  </span>
                </div>

                <div className="space-y-1.5 text-[11px] bg-white p-3 rounded-lg border border-slate-200">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Contact Liaison:</span>
                    <span className="font-medium text-slate-900">{p.contact_person}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Phone:</span>
                    <span className="font-mono text-slate-700">{p.phone}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Copay Rate:</span>
                    <span className="font-mono font-bold text-slate-900">{p.copay_percentage}% Copayment</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Pre-Authorization:</span>
                    <span className="font-semibold text-slate-800">
                      {p.preauth_required ? 'Required for High-Cost Chronic' : 'Automated Dispense'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 pt-1 border-t border-slate-100">
                    <span>Annual Scheme Cap:</span>
                    <span className="font-mono font-bold text-slate-900">
                      KES {p.coverage_limit_kes.toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="p-2 bg-blue-50 rounded-lg border border-blue-200 text-[10px] text-blue-900 flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>Access clearance: <strong>Pre-auth claims justification only</strong></span>
                  </div>
                  {p.claims_portal_url && (
                    <a
                      href={p.claims_portal_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-700 underline flex items-center gap-0.5"
                    >
                      <span>Portal</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: CAREGIVERS (Person Involved in Daily Care & Adherence) */}
      {/* ========================================================================= */}
      {activeTab === 'caregivers' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base">🩺</span>
                <h3 className="text-sm font-bold text-slate-900">
                  Primary Caregivers &amp; Adherence Partners
                </h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Spouses, adult children, community health promoters (CHPs), and home nurses assisting the patient
              </p>
            </div>
            <button
              onClick={() => setShowAddCaregiverModal(true)}
              className="px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Register New Caregiver</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {caregivers.map((c) => (
              <div key={c.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">{c.name}</h4>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Assigned to: <strong className="text-slate-800">{c.patient_name || 'Patient'}</strong>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-100 text-emerald-900 border border-emerald-200">
                    {c.relationship}
                  </span>
                </div>

                <div className="space-y-1.5 text-[11px] bg-white p-3 rounded-lg border border-slate-200">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Phone:</span>
                    <span className="font-mono text-slate-800">{c.phone}</span>
                  </div>
                  {c.address && (
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Delivery Address:</span>
                      <span className="text-slate-700 truncate max-w-xs">{c.address}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Preferred Language:</span>
                    <span className="capitalize font-medium text-slate-800">{c.preferred_language || 'swahili'}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 pt-1 border-t border-slate-100">
                    <span>Authorized to Receive Meds:</span>
                    <span className={`font-bold ${c.can_receive_deliveries ? 'text-emerald-700' : 'text-slate-500'}`}>
                      {c.can_receive_deliveries ? '✓ Authorized Signatory' : 'Patient Only'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Adherence Schedule Visibility:</span>
                    <span className={`font-bold ${c.can_view_adherence_schedule ? 'text-emerald-700' : 'text-slate-500'}`}>
                      {c.can_view_adherence_schedule ? '✓ Dosage Timetable & Reminders' : 'Hidden'}
                    </span>
                  </div>
                </div>

                <div className="p-2 bg-emerald-50 rounded-lg border border-emerald-200 text-[10px] text-emerald-900 flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Alerts: {c.notification_channels.join(', ')}</span>
                  </div>
                  <span className="font-mono text-emerald-800 font-semibold">Active Caregiver</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 5: PRIVACY & PERMISSIONS MATRIX (Kenya DPA 2019 Section 29 Compliance) */}
      {/* ========================================================================= */}
      {activeTab === 'permissions' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-emerald-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Kenya Data Protection Act 2019 · Healthcare Information Boundary Matrix
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Enforcing non-disclosure of medical records to financial entities (Employers, Diaspora Remittance Payers)
            </p>
          </div>

          <div className="p-4 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 space-y-2">
            <div className="font-bold flex items-center gap-1.5 text-amber-950">
              <Info className="w-4 h-4 text-amber-700" />
              <span>The Cardinal Privacy Rule for Kenyan Healthtech:</span>
            </div>
            <p className="text-xs leading-relaxed text-amber-900">
              &quot;A sponsor must not automatically see the patient&apos;s clinical information simply because they pay.&quot; Under Section 29 &amp; 30 of the Kenya Data Protection Act (2019) and the Digital Health Act (2023), health data constitutes sensitive personal data. While an employer or diaspora family member has legitimate financial interest in invoices and payment verification, clinical diagnoses, SOAP notes, and sensitive lab values are strictly sealed unless explicit proxy power of attorney is recorded.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border border-slate-200 rounded-lg overflow-hidden">
              <thead className="bg-slate-900 text-white">
                <tr>
                  <th className="px-4 py-3">Category of Information</th>
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">💼 Sponsor (e.g. Employer)</th>
                  <th className="px-4 py-3">🏛️ Payer (e.g. Insurance/SHA)</th>
                  <th className="px-4 py-3">🩺 Caregiver (e.g. Spouse)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-sans">
                <tr>
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    Clinical SOAP Notes &amp; Consultations
                  </td>
                  <td className="px-4 py-3 text-emerald-700 font-bold">✓ Full Access</td>
                  <td className="px-4 py-3 text-rose-700 font-bold bg-rose-50/50">
                    🚫 STRICTLY BLOCKED
                  </td>
                  <td className="px-4 py-3 text-slate-500">🚫 Blocked (Formal Pre-Auth only)</td>
                  <td className="px-4 py-3 text-amber-700 font-medium">⚠️ Proxy Consent Required</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    Diagnosis &amp; Chronic ICD-10 Codes
                  </td>
                  <td className="px-4 py-3 text-emerald-700 font-bold">✓ Full Access</td>
                  <td className="px-4 py-3 text-rose-700 font-bold bg-rose-50/50">
                    🚫 STRICTLY BLOCKED
                  </td>
                  <td className="px-4 py-3 text-blue-700 font-bold">✓ Pre-Auth Justification Only</td>
                  <td className="px-4 py-3 text-amber-700 font-medium">⚠️ Proxy Consent Required</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    Medication Dosage Timetable &amp; Schedule
                  </td>
                  <td className="px-4 py-3 text-emerald-700 font-bold">✓ Full Access</td>
                  <td className="px-4 py-3 text-slate-400">🚫 Not Needed</td>
                  <td className="px-4 py-3 text-slate-400">🚫 Not Needed</td>
                  <td className="px-4 py-3 text-emerald-700 font-bold bg-emerald-50/50">
                    ✓ GRANTED (Daily Care)
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    Courier Delivery Manifest &amp; Sign-off
                  </td>
                  <td className="px-4 py-3 text-emerald-700 font-bold">✓ Full Access</td>
                  <td className="px-4 py-3 text-blue-700 font-medium">✓ Proof of Delivery Received</td>
                  <td className="px-4 py-3 text-slate-400">🚫 Not Required</td>
                  <td className="px-4 py-3 text-emerald-700 font-bold bg-emerald-50/50">
                    ✓ AUTHORIZED RECEIVER
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    Financial Invoices, Statements &amp; M-Pesa Balances
                  </td>
                  <td className="px-4 py-3 text-slate-700 font-medium">✓ View Balance</td>
                  <td className="px-4 py-3 text-emerald-700 font-bold bg-emerald-50/50">
                    ✓ FULL FINANCIAL ACCESS
                  </td>
                  <td className="px-4 py-3 text-blue-700 font-bold">✓ Claims Adjudication Ledger</td>
                  <td className="px-4 py-3 text-slate-500">Copay receipts only</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: ADD SPONSOR MODAL */}
      {/* ========================================================================= */}
      {showAddSponsorModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full p-4 sm:p-6 space-y-4 animate-in zoom-in-95 duration-150 max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="text-lg">💼</span>
                <h3 className="text-base font-bold text-slate-900">
                  Register Care Sponsor (Paying for Care)
                </h3>
              </div>
              <button
                type="button"
                disabled={sponsorForm.isSubmitting}
                onClick={closeSponsorModal}
                className="text-slate-400 hover:text-slate-600 rounded-lg p-1 cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form ref={sponsorForm.formRef} onSubmit={handleCreateSponsor} noValidate className="space-y-3 text-xs">
              <FormBannerError message={sponsorForm.fieldErrors.form} />

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Sponsor Name / Organization *
                </label>
                <input
                  type="text"
                  name="name"
                  placeholder="e.g. Safaricom PLC Wellness, Kelvin Kimani (Diaspora Son)"
                  value={newSponsorForm.name}
                  onChange={(e) => {
                    setNewSponsorForm({ ...newSponsorForm, name: e.target.value });
                    sponsorForm.clearFieldError('name');
                  }}
                  className={getInputErrorClass(sponsorForm.fieldErrors.name, 'w-full p-2 border rounded-lg text-xs focus:outline-none')}
                />
                <FormFieldError message={sponsorForm.fieldErrors.name} />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Sponsor Category
                  </label>
                  <select
                    value={newSponsorForm.type}
                    onChange={(e) => setNewSponsorForm({ ...newSponsorForm, type: e.target.value as any })}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                  >
                    <option value="employer">Employer / Corporate</option>
                    <option value="diaspora_relative">Diaspora Relative</option>
                    <option value="family">Family Member</option>
                    <option value="foundation">Charity / Foundation</option>
                    <option value="self_paying">Self-Paying Patient</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Relationship / Role
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Adult Son in US, Employer HR"
                    value={newSponsorForm.relationship_to_patient}
                    onChange={(e) => setNewSponsorForm({ ...newSponsorForm, relationship_to_patient: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Contact Person *
                  </label>
                  <input
                    type="text"
                    name="contact_person"
                    placeholder="e.g. Evans Kipkoech"
                    value={newSponsorForm.contact_person}
                    onChange={(e) => {
                      setNewSponsorForm({ ...newSponsorForm, contact_person: e.target.value });
                      sponsorForm.clearFieldError('contact_person');
                    }}
                    className={getInputErrorClass(sponsorForm.fieldErrors.contact_person, 'w-full p-2 border rounded-lg text-xs focus:outline-none')}
                  />
                  <FormFieldError message={sponsorForm.fieldErrors.contact_person} />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Phone (M-Pesa / WhatsApp) *
                  </label>
                  <input
                    type="tel"
                    name="phone"
                    placeholder="0712 345 678"
                    value={newSponsorForm.phone}
                    onChange={(e) => {
                      setNewSponsorForm({ ...newSponsorForm, phone: e.target.value });
                      sponsorForm.clearFieldError('phone');
                    }}
                    className={getInputErrorClass(sponsorForm.fieldErrors.phone, 'w-full p-2 border rounded-lg text-xs focus:outline-none')}
                  />
                  <FormFieldError message={sponsorForm.fieldErrors.phone} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Payment Channel
                  </label>
                  <select
                    value={newSponsorForm.payment_method}
                    onChange={(e) => setNewSponsorForm({ ...newSponsorForm, payment_method: e.target.value as any })}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                  >
                    <option value="corporate_invoice">Corporate Invoice</option>
                    <option value="mpesa_paybill">M-Pesa Paybill / Till</option>
                    <option value="credit_card">International Card / Remittance</option>
                    <option value="bank_transfer">Bank Transfer (EFT/RTGS)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Coverage Benefit Cap (KES)
                  </label>
                  <input
                    type="number"
                    value={newSponsorForm.coverage_limit_kes}
                    onChange={(e) => setNewSponsorForm({ ...newSponsorForm, coverage_limit_kes: Number(e.target.value) })}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs font-mono font-bold"
                  />
                </div>
              </div>

              <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 text-[11px] text-amber-900 space-y-1">
                <span className="font-bold flex items-center gap-1 text-amber-950">
                  <Lock className="w-3 h-3 text-amber-700" />
                  <span>Privacy Notice (Kenya DPA 2019):</span>
                </span>
                <p>
                  This sponsor will receive invoices and payment receipts only. Clinical medical records, diagnoses, and doctor notes will remain strictly segregated and inaccessible to the sponsor.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={sponsorForm.isSubmitting}
                  onClick={closeSponsorModal}
                  className="px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={sponsorForm.isSubmitting}
                  isSlow={sponsorForm.isSlow}
                  label="Register Sponsor"
                  loadingLabel="Creating..."
                  className="px-4 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shadow-xs"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: ADD PAYER MODAL */}
      {/* ========================================================================= */}
      {showAddPayerModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full p-4 sm:p-6 space-y-4 animate-in zoom-in-95 duration-150 max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="text-lg">🏛️</span>
                <h3 className="text-base font-bold text-slate-900">
                  Register Payer (Insurance / Scheme)
                </h3>
              </div>
              <button
                type="button"
                disabled={payerForm.isSubmitting}
                onClick={closePayerModal}
                className="text-slate-400 hover:text-slate-600 rounded-lg p-1 cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form ref={payerForm.formRef} onSubmit={handleCreatePayer} noValidate className="space-y-3 text-xs">
              <FormBannerError message={payerForm.fieldErrors.form} />

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Scheme / Insurer Name *
                </label>
                <input
                  type="text"
                  name="name"
                  placeholder="e.g. Social Health Authority (SHA), Jubilee Health Insurance"
                  value={newPayerForm.name}
                  onChange={(e) => {
                    setNewPayerForm({ ...newPayerForm, name: e.target.value });
                    payerForm.clearFieldError('name');
                  }}
                  className={getInputErrorClass(payerForm.fieldErrors.name, 'w-full p-2 border rounded-lg text-xs focus:outline-none')}
                />
                <FormFieldError message={payerForm.fieldErrors.name} />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Scheme Type
                  </label>
                  <select
                    value={newPayerForm.type}
                    onChange={(e) => setNewPayerForm({ ...newPayerForm, type: e.target.value as any })}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                  >
                    <option value="private_insurance">Private Insurance Underwriter</option>
                    <option value="sha_public">Social Health Authority (SHA)</option>
                    <option value="employer_self_funded">Employer Self-Funded Scheme</option>
                    <option value="micro_insurance">Community / Micro-Insurance</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Scheme Code / Provider Ref *
                  </label>
                  <input
                    type="text"
                    name="scheme_code"
                    placeholder="e.g. SHA-NAT-01, JUB-MED-CORP"
                    value={newPayerForm.scheme_code}
                    onChange={(e) => {
                      setNewPayerForm({ ...newPayerForm, scheme_code: e.target.value });
                      payerForm.clearFieldError('scheme_code');
                    }}
                    className={getInputErrorClass(payerForm.fieldErrors.scheme_code, 'w-full p-2 border rounded-lg text-xs focus:outline-none')}
                  />
                  <FormFieldError message={payerForm.fieldErrors.scheme_code} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Copayment Rate (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={newPayerForm.copay_percentage}
                    onChange={(e) => setNewPayerForm({ ...newPayerForm, copay_percentage: Number(e.target.value) })}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Annual Scheme Cap (KES)
                  </label>
                  <input
                    type="number"
                    value={newPayerForm.coverage_limit_kes}
                    onChange={(e) => setNewPayerForm({ ...newPayerForm, coverage_limit_kes: Number(e.target.value) })}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs font-mono font-bold"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="preauth_req"
                  checked={newPayerForm.preauth_required}
                  onChange={(e) => setNewPayerForm({ ...newPayerForm, preauth_required: e.target.checked })}
                  className="rounded text-slate-900"
                />
                <label htmlFor="preauth_req" className="text-slate-700 font-medium">
                  Pre-authorization required for chronic medication refills
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={payerForm.isSubmitting}
                  onClick={closePayerModal}
                  className="px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={payerForm.isSubmitting}
                  isSlow={payerForm.isSlow}
                  label="Register Payer"
                  loadingLabel="Creating..."
                  className="px-4 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shadow-xs"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: ADD CAREGIVER MODAL */}
      {/* ========================================================================= */}
      {showAddCaregiverModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full p-4 sm:p-6 space-y-4 animate-in zoom-in-95 duration-150 max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="text-lg">🩺</span>
                <h3 className="text-base font-bold text-slate-900">
                  Register Caregiver (Daily Care Partner)
                </h3>
              </div>
              <button
                type="button"
                disabled={caregiverForm.isSubmitting}
                onClick={closeCaregiverModal}
                className="text-slate-400 hover:text-slate-600 rounded-lg p-1 cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form ref={caregiverForm.formRef} onSubmit={handleCreateCaregiver} noValidate className="space-y-3 text-xs">
              <FormBannerError message={caregiverForm.fieldErrors.form} />

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Assign to Patient *
                </label>
                <select
                  name="patient_id"
                  value={newCaregiverForm.patient_id}
                  onChange={(e) => {
                    setNewCaregiverForm({ ...newCaregiverForm, patient_id: e.target.value });
                    caregiverForm.clearFieldError('patient_id');
                  }}
                  className={getInputErrorClass(caregiverForm.fieldErrors.patient_id, 'w-full p-2 border rounded-lg text-xs focus:outline-none')}
                >
                  {patients.length === 0 && <option value="">-- No patients available --</option>}
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.patient_number})
                    </option>
                  ))}
                </select>
                <FormFieldError message={caregiverForm.fieldErrors.patient_id} />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Caregiver Full Name *
                </label>
                <input
                  type="text"
                  name="name"
                  placeholder="e.g. Mary Wambui Kimani"
                  value={newCaregiverForm.name}
                  onChange={(e) => {
                    setNewCaregiverForm({ ...newCaregiverForm, name: e.target.value });
                    caregiverForm.clearFieldError('name');
                  }}
                  className={getInputErrorClass(caregiverForm.fieldErrors.name, 'w-full p-2 border rounded-lg text-xs focus:outline-none')}
                />
                <FormFieldError message={caregiverForm.fieldErrors.name} />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Relationship
                  </label>
                  <select
                    value={newCaregiverForm.relationship}
                    onChange={(e) => setNewCaregiverForm({ ...newCaregiverForm, relationship: e.target.value as any })}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                  >
                    <option value="spouse">Spouse</option>
                    <option value="child">Adult Son / Daughter</option>
                    <option value="parent">Parent</option>
                    <option value="sibling">Sibling</option>
                    <option value="home_nurse">Home Nurse</option>
                    <option value="community_health_worker">Community Health Promoter (CHP)</option>
                    <option value="guardian">Legal Guardian</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Phone (SMS / Calls) *
                  </label>
                  <input
                    type="tel"
                    name="phone"
                    placeholder="0712 345 678"
                    value={newCaregiverForm.phone}
                    onChange={(e) => {
                      setNewCaregiverForm({ ...newCaregiverForm, phone: e.target.value });
                      caregiverForm.clearFieldError('phone');
                    }}
                    className={getInputErrorClass(caregiverForm.fieldErrors.phone, 'w-full p-2 border rounded-lg text-xs focus:outline-none')}
                  />
                  <FormFieldError message={caregiverForm.fieldErrors.phone} />
                </div>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <label className="block font-semibold text-slate-700">
                  Caregiver Permissions &amp; Delegated Clearances:
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="rec_del"
                    checked={newCaregiverForm.can_receive_deliveries}
                    onChange={(e) => setNewCaregiverForm({ ...newCaregiverForm, can_receive_deliveries: e.target.checked })}
                    className="rounded text-slate-900"
                  />
                  <label htmlFor="rec_del" className="text-slate-700">
                    Authorized to physically receive and sign for medication deliveries
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="view_sched"
                    checked={newCaregiverForm.can_view_adherence_schedule}
                    onChange={(e) => setNewCaregiverForm({ ...newCaregiverForm, can_view_adherence_schedule: e.target.checked })}
                    className="rounded text-slate-900"
                  />
                  <label htmlFor="view_sched" className="text-slate-700">
                    Receive dosage timetable &amp; monthly refill readiness alerts
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="log_vits"
                    checked={newCaregiverForm.can_log_vitals}
                    onChange={(e) => setNewCaregiverForm({ ...newCaregiverForm, can_log_vitals: e.target.checked })}
                    className="rounded text-slate-900"
                  />
                  <label htmlFor="log_vits" className="text-slate-700">
                    Authorized to measure and submit BP / blood sugar readings
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={caregiverForm.isSubmitting}
                  onClick={closeCaregiverModal}
                  className="px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={caregiverForm.isSubmitting}
                  isSlow={caregiverForm.isSlow}
                  label="Register Caregiver"
                  loadingLabel="Creating..."
                  className="px-4 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shadow-xs"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 4: INSPECT CARE CIRCLE DOSSIER */}
      {/* ========================================================================= */}
      {selectedCircleForDossier && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full p-4 sm:p-6 space-y-4 animate-in zoom-in-95 duration-150 max-w-[calc(100vw-1rem)] sm:max-w-xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {selectedCircleForDossier.patient_name}&apos;s Care Circle Dossier
                </h3>
                <span className="text-[11px] font-mono text-slate-500">
                  Patient ID: {selectedCircleForDossier.patient_number}
                </span>
              </div>
              <button
                onClick={() => setSelectedCircleForDossier(null)}
                className="text-slate-400 hover:text-slate-600 rounded-lg p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Tree Summary */}
            <div className="space-y-3 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div className="font-bold text-slate-900 border-b border-slate-200 pb-1.5">
                Circle Hierarchy &amp; Segregated Clearance:
              </div>

              {/* Sponsor */}
              <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-900">├── 💼 Sponsor: {selectedCircleForDossier.sponsor.name}</span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800">
                    KES {selectedCircleForDossier.sponsor.coverage_limit_kes.toLocaleString()}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500">
                  Contact: {selectedCircleForDossier.sponsor.contact_person} ({selectedCircleForDossier.sponsor.phone})
                </div>
                <div className="text-[10px] text-rose-700 font-semibold flex items-center gap-1 pt-1">
                  <Lock className="w-3 h-3 text-rose-600" />
                  <span>Clinical Records: STRICTLY BLOCKED (Data Protection Act 2019 Section 29)</span>
                </div>
              </div>

              {/* Payer */}
              <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-blue-900">├── 🏛️ Payer: {selectedCircleForDossier.payer.name}</span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-800">
                    {selectedCircleForDossier.payer.copay_percentage}% Copay
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 font-mono">
                  Scheme Code: {selectedCircleForDossier.payer.scheme_code} · Policy: {selectedCircleForDossier.payer.policy_number}
                </div>
                <div className="text-[10px] text-blue-700 font-semibold flex items-center gap-1 pt-1">
                  <Shield className="w-3 h-3 text-blue-600" />
                  <span>Pre-auth claims adjudication only</span>
                </div>
              </div>

              {/* Caregiver */}
              <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-900">└── 🩺 Caregiver: {selectedCircleForDossier.caregiver.name}</span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 capitalize">
                    {selectedCircleForDossier.caregiver.relationship}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500">
                  Phone: <span className="font-mono text-slate-800">{selectedCircleForDossier.caregiver.phone}</span>
                </div>
                <div className="text-[10px] text-emerald-700 font-semibold flex items-center gap-1 pt-1">
                  <Truck className="w-3 h-3 text-emerald-600" />
                  <span>Authorized to sign for deliveries &amp; manage medication timetable</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setSelectedCircleForDossier(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                Close Dossier
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 5: KENYA DATA PROTECTION ACT (DPA 2019) CONSENT VERIFICATION MODAL */}
      {/* ========================================================================= */}
      {dpaModalData && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl shadow-2xl border-2 border-rose-500 w-full p-4 sm:p-6 space-y-4 animate-in zoom-in-95 duration-150 max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-rose-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-rose-100 text-rose-700">
                  <ShieldAlert className="w-5 h-5 text-rose-600" />
                </span>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">
                    Kenya DPA 2019 Compliance Warning
                  </h3>
                  <p className="text-[11px] text-rose-700 font-semibold font-mono">
                    Statutory Medical Confidentiality (Section 29)
                  </p>
                </div>
              </div>
              <button
                onClick={() => setDpaModalData(null)}
                className="text-slate-400 hover:text-slate-600 rounded-lg p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-700 leading-relaxed">
              <div className="p-3 bg-rose-50 rounded-lg border border-rose-200 space-y-2">
                <div className="font-bold text-rose-950 flex items-center gap-1.5">
                  <Lock className="w-4 h-4 text-rose-700 shrink-0" />
                  <span>Sponsor Paying vs. Clinical Records Access</span>
                </div>
                <p className="text-[11px] text-rose-900">
                  You are attempting to grant <strong>{dpaModalData.circle.sponsor.name}</strong> access to clinical dossiers, chronic diagnoses, and prescription histories for <strong>{dpaModalData.circle.patient_name}</strong>.
                </p>
                <p className="text-[11px] text-rose-900 font-medium">
                  Under the Kenya Data Protection Act 2019, paying for medication does NOT confer automatic rights to view a patient&apos;s medical information.
                </p>
              </div>

              <div className="space-y-1.5 bg-slate-50 p-3 rounded-lg border border-slate-200 text-[11px]">
                <div className="font-semibold text-slate-900">Compliance Check Requirements:</div>
                <ul className="list-disc pl-4 space-y-1 text-slate-600">
                  <li>Explicit written or digital patient proxy consent must be on file.</li>
                  <li>Access will be logged permanently in the AfyaCare cryptographic audit trail.</li>
                  <li>Sponsor may only review medical notes if authorized as legal guardian or medical proxy.</li>
                </ul>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDpaModalData(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer text-center"
              >
                Keep Clinical Data Blocked (Safe)
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = dpaModalData;
                  setDpaModalData(null);
                  await executePermissionToggle(target.circle, target.key);
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs text-center"
              >
                <Unlock className="w-4 h-4" />
                <span>Confirm Legal Consent &amp; Authorize</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
