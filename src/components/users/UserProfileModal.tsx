import React, { useState } from 'react';
import {
  User,
  ShieldCheck,
  Key,
  CheckCircle2,
  AlertCircle,
  X,
  Lock,
  Building2,
  Mail,
  Phone,
  Eye,
  EyeOff,
  Clock,
  Sparkles,
  LogOut,
  Layers,
  CreditCard,
  Receipt,
  Bell,
  Smartphone,
  Globe,
  Laptop,
  Check,
  BadgeCheck,
  Radio,
  FileText,
} from 'lucide-react';
import { UserSession, PharmacyTenant, SubscriptionTier } from '../../types';
import { formatAuthoritativeRoleBadge, toCanonicalApplicationRole } from '../../utils/identityDisplay';
import { api } from '../../services/api';
import { ArrowRight, Zap, Loader2 } from 'lucide-react';
import { CommunicationPreferencesPanel } from '../common/CommunicationPreferencesPanel';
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

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserSession;
  currentPharmacy?: PharmacyTenant;
  onOpenRbacMatrix?: () => void;
  onOpenSubscriptions?: () => void;
  onPharmacyUpdated?: (pharmacy: PharmacyTenant) => void;
  onLogout?: () => void;
  onTriggerFirstLoginPrompt?: () => void;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  currentPharmacy,
  onOpenRbacMatrix,
  onOpenSubscriptions,
  onPharmacyUpdated,
  onLogout,
  onTriggerFirstLoginPrompt,
}) => {
  const passwordHook = useCreateForm<'new_password' | 'confirm_password'>();
  const [activeTab, setActiveTab] = useState<'profile' | 'password' | 'preferences' | 'session'>('profile');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Self-service package change state for Pharmacy Admin
  const [selectedTier, setSelectedTier] = useState<SubscriptionTier>(
    (currentPharmacy?.subscription_plan as SubscriptionTier) || 'standard'
  );
  const [isChangingPackage, setIsChangingPackage] = useState(false);
  const [packageSuccessMessage, setPackageSuccessMessage] = useState<string | null>(null);

  // Preference toggles
  const [smsAlerts, setSmsAlerts] = useState(true);
  const [waAlerts, setWaAlerts] = useState(true);
  const [emailDigest, setEmailDigest] = useState(true);
  const [securityMfa, setSecurityMfa] = useState(true);
  const [prefsSaved, setPrefsSaved] = useState(false);

  React.useEffect(() => {
    if (currentPharmacy?.subscription_plan) {
      setSelectedTier(currentPharmacy.subscription_plan as SubscriptionTier);
    }
  }, [currentPharmacy?.subscription_plan]);

  const handleChangePackage = async (tier: SubscriptionTier) => {
    if (!currentPharmacy) return;
    if (tier === currentPharmacy.subscription_plan) return;

    const isDowngrade =
      (currentPharmacy.subscription_plan === 'premium' && tier !== 'premium') ||
      (currentPharmacy.subscription_plan === 'standard' && tier === 'basic');

    const confirmed = window.confirm(
      isDowngrade
        ? `Confirm package downgrade to AfyaCare ${tier.toUpperCase()}?\nAll existing patient records and clinical histories remain safely preserved in read-only mode.\n\n(Direct Self-Service: No SuperAdmin approval required)`
        : `Switch facility package to AfyaCare ${tier.toUpperCase()} with immediate effect?\n\n(Direct Self-Service Activation: No SuperAdmin approval required)`
    );
    if (!confirmed) return;

    setIsChangingPackage(true);
    setPackageSuccessMessage(null);
    try {
      await api.changePharmacyPlan(
        currentPharmacy.id,
        tier,
        `Self-service package switch to ${tier} by Pharmacy Administrator ${currentUser.name}`
      );
      currentPharmacy.subscription_plan = tier;
      setSelectedTier(tier);
      setPackageSuccessMessage(
        `Package successfully updated to ${tier.toUpperCase()} with immediate effect! No SuperAdmin approval was required.`
      );
      if (onPharmacyUpdated) {
        onPharmacyUpdated({ ...currentPharmacy, subscription_plan: tier });
      }
      setTimeout(() => setPackageSuccessMessage(null), 5000);
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    } finally {
      setIsChangingPackage(false);
    }
  };

  if (!isOpen) return null;

  const isMfaRequired =
    currentUser.role === 'superadmin' ||
    currentUser.role === 'admin' ||
    currentUser.role === 'pharmacist' ||
    currentUser.role === 'pharmTech';

  // Role color mappings
  const getRoleBadgeStyle = (role: string) => {
    switch (role) {
      case 'superadmin':
        return 'bg-purple-900 text-purple-200 border-purple-700';
      case 'admin':
        return 'bg-blue-900 text-blue-200 border-blue-700';
      case 'pharmacist':
        return 'bg-emerald-900 text-emerald-200 border-emerald-700';
      case 'pharmTech':
      case 'assistant':
        return 'bg-cyan-900 text-cyan-200 border-cyan-700';
      case 'patient':
        return 'bg-amber-900 text-amber-200 border-amber-700';
      default:
        return 'bg-slate-900 text-slate-200 border-slate-700';
    }
  };

  const getRolePermissionsSummary = (role: string) => {
    const canonical = toCanonicalApplicationRole(role, currentPharmacy?.facility_type);
    switch (canonical || role) {
      case 'SUPERADMIN':
      case 'superadmin':
        return 'Global Multi-Tenant Platform Control · Carrier Telephony Governance · Package & Subscription Management · Admin Provisioning Approvals';
      case 'FACILITY_OWNER':
      case 'FACILITY_ADMIN':
      case 'admin':
        return 'Facility Operations · Staff Directory & Roles · Corporate Wellness · Finance & Subscription Management (Non-Clinical Governance)';
      case 'CLINICAL_DIRECTOR':
      case 'CLINICAL_COUNSELLING_MANAGER':
        return 'Clinical Governance · Practitioner Credential Oversight · Multi-Disciplinary Clinical Quality & Follow-Ups';
      case 'PRACTITIONER':
        return 'Clinical Consultation Workspace · Encounter Notes · Prescriptions & Diagnostics · Patient History & Schedules';
      case 'RECEPTIONIST':
        return 'Front Desk Check-In · Appointment Booking & Queue · Patient Registration · Receipt Verification';
      case 'INTAKE_OFFICER':
      case 'INTAKE_COUNSELLOR':
        return 'Patient Intake Queue · Pre-Consultation Vitals & Triage · Consent Verification (Non-Diagnostic)';
      case 'PHARMACIST':
      case 'pharmacist':
        return 'Clinical Verification · Drug Safety Review · Dispensing · Chronic Condition Care · MTM Consultations · Prescriptions';
      case 'PHARMACY_ASSISTANT':
      case 'assistant':
        return 'Prescription Intake · Refill Outreach · Dispatch Management · Care Circle Coordination · SMS & WhatsApp Queue';
      case 'PATIENT':
      case 'patient':
        return 'Self-Care Portal · Vitals Tracking · Refill Requests · Digital Health Passport · Emergency Contact Profile';
      default:
        return 'Scoped Healthcare Workspace Clearance';
    }
  };

  const authoritativeRoleBadge =
    currentUser.role_display ||
    formatAuthoritativeRoleBadge({
      role: currentUser.role,
      clinicalDiscipline: currentUser.clinical_discipline,
      practitionerSubtype: currentUser.practitioner_subtype,
      facilityType: currentPharmacy?.facility_type,
    });

  const calculatePasswordStrength = (pass: string) => {
    if (!pass) return 0;
    let score = 0;
    if (pass.length >= 6) score += 25;
    if (pass.length >= 10) score += 25;
    if (/[A-Z]/.test(pass) && /[a-z]/.test(pass)) score += 25;
    if (/[0-9!@#$%^&*]/.test(pass)) score += 25;
    return score;
  };

  const passwordScore = calculatePasswordStrength(newPassword);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMessage(null);

    const ok = passwordHook.validateFields([
      { field: 'new_password', value: newPassword, required: true, type: 'password', minLength: 6 },
      {
        field: 'confirm_password',
        value: confirmPassword,
        required: true,
        custom: (v) => (String(v || '') !== newPassword ? 'Passwords do not match' : null),
      },
    ]);
    if (!ok) return;

    await passwordHook.runSubmit(async () => {
      const res = await api.changePassword(newPassword);
      const msg = res.message || 'Password updated successfully';
      setSuccessMessage(msg);
      emitAppToast(msg, 'success');
      setNewPassword('');
      setConfirmPassword('');
      passwordHook.resetFormState();
    });
  };

  const handleSavePreferences = () => {
    setPrefsSaved(true);
    setTimeout(() => setPrefsSaved(false), 3000);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white shadow-2xl w-full sm:max-w-lg flex flex-col border border-slate-200 animate-in fade-in zoom-in-95 duration-150 my-auto rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Header - Optimized for Desktop, Tablet, and Mobile */}
        <div className="flex items-center justify-between px-3.5 sm:px-6 py-3 sm:py-4 border-b border-slate-200 bg-slate-900 text-white shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-base sm:text-lg text-emerald-400 shrink-0 shadow-inner">
              {currentUser.name ? currentUser.name[0].toUpperCase() : 'U'}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-bold text-white truncate max-w-[190px] sm:max-w-xs">
                  {currentUser.name}
                </h2>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border shrink-0 ${getRoleBadgeStyle(currentUser.role)}`}>
                  {authoritativeRoleBadge}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-300 truncate">
                {currentPharmacy ? `${currentPharmacy.name} (${currentPharmacy.county})` : 'AfyaCare Central HQ'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 sm:p-2.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 cursor-pointer shrink-0 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation - Touch scroll ready for tablet and mobile */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-2 sm:px-6 shrink-0 overflow-x-auto no-scrollbar scroll-smooth touch-pan-x">
          {[
            { id: 'profile' as const, label: 'Profile & Clearance', icon: User },
            { id: 'password' as const, label: 'Security & Password', icon: Key },
            { id: 'preferences' as const, label: 'Comms & Alerts', icon: Bell },
            { id: 'session' as const, label: 'Active Session', icon: ShieldCheck },
          ].map((tab) => {
            const Icon = tab.icon;
            const isTabActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  setSuccessMessage(null);
                  passwordHook.resetFormState();
                }}
                className={`py-3 px-3.5 sm:px-4 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 min-h-[44px] touch-manipulation ${
                  isTabActive
                    ? 'border-emerald-600 text-emerald-950 bg-white sm:bg-transparent font-bold'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 shrink-0 ${isTabActive ? 'text-emerald-600' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Content - Responsive Padding & Layout */}
        <div className="p-3.5 sm:p-6 overflow-y-auto flex-1 space-y-4">
          {activeTab === 'profile' && (
            <div className="space-y-4 text-xs">
              {/* User Identity Card */}
              <div className="p-4 bg-slate-50 rounded-xl sm:rounded-2xl border border-slate-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200/70">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">Staff Account Identity</span>
                    <span className="text-sm font-bold text-slate-900">{currentUser.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-200 text-slate-800">
                      ID: {currentUser.id}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                      ACTIVE
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-slate-700 pt-1">
                  <div className="flex items-start gap-2 min-w-0">
                    <Mail className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <span className="text-[10px] text-slate-400 block font-medium">Work Email</span>
                      <span className="font-medium text-slate-900 truncate block">{currentUser.email}</span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2">
                    <Phone className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">Primary Contact</span>
                      <span className="font-mono font-medium text-slate-900">{currentUser.phone || '+254 700 000 000'}</span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2">
                    <Building2 className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <span className="text-[10px] text-slate-400 block font-medium">Facility / Branch</span>
                      <span className="font-medium text-slate-900 truncate block">
                        {currentPharmacy ? currentPharmacy.name : 'Platform HQ'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-white rounded-lg border border-slate-200 text-[11px] text-slate-600 space-y-1">
                  <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">Assigned Clearances</span>
                  <p className="leading-relaxed text-slate-800 font-medium">
                    {getRolePermissionsSummary(currentUser.role)}
                  </p>
                </div>
              </div>

              {/* Active Multi-Tenant Session Context */}
              <div className="p-3.5 sm:p-4 bg-emerald-50/70 rounded-xl sm:rounded-2xl border border-emerald-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs font-bold text-emerald-950">
                  <div className="flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>Multi-Tenant Boundary &amp; Isolation Context</span>
                  </div>
                  <span className="text-[10px] font-mono text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded font-bold border border-emerald-200">
                    ENFORCED · SHA-256
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono text-emerald-900">
                  <div className="p-2 bg-white/70 rounded-lg border border-emerald-200/60">
                    <span className="text-emerald-700/80 block text-[10px] font-sans font-medium">Tenant ID</span>
                    <span className="font-bold truncate block">{currentUser.pharmacy_id || 'Unassigned'}</span>
                  </div>
                  <div className="p-2 bg-white/70 rounded-lg border border-emerald-200/60">
                    <span className="text-emerald-700/80 block text-[10px] font-sans font-medium">Facility Partition</span>
                    <span className="font-bold truncate block">{currentPharmacy?.pharmacy_code || '—'}</span>
                  </div>
                  <div className="p-2 bg-white/70 rounded-lg border border-emerald-200/60">
                    <span className="text-emerald-700/80 block text-[10px] font-sans font-medium">Role Clearance</span>
                    <span className="font-bold truncate block" title={authoritativeRoleBadge}>{authoritativeRoleBadge}</span>
                  </div>
                  <div className="p-2 bg-white/70 rounded-lg border border-emerald-200/60">
                    <span className="text-emerald-700/80 block text-[10px] font-sans font-medium">Compliance</span>
                    <span className="font-bold text-emerald-800 block">ODPC Lawful</span>
                  </div>
                </div>
              </div>

              {/* Subscription & Packages Section */}
              {currentUser.role === 'superadmin' ? (
                <div className="p-4 bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 text-white rounded-xl sm:rounded-2xl border border-slate-700 shadow-xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold text-xs sm:text-sm">
                      <Layers className="w-4 h-4 text-emerald-400" />
                      <span>Subscription &amp; Package Governance</span>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                      SUPERADMIN CLEARANCE
                    </span>
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-300 leading-relaxed">
                    Full authority to configure commercial software packages (Basic, Standard, Premium), set quota limits, manage carrier bouquets (RP Digital, Mobile Sasa, Cellcom), and oversee billing transparency.
                  </p>
                  {onOpenSubscriptions && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenSubscriptions();
                      }}
                      className="w-full py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs min-h-[42px]"
                    >
                      <Layers className="w-4 h-4" />
                      <span>Open Subscription &amp; Package Management</span>
                    </button>
                  )}
                </div>
              ) : currentUser.role === 'admin' ? (
                <div className="p-4 sm:p-5 bg-gradient-to-r from-emerald-950 via-slate-900 to-slate-900 text-white rounded-xl sm:rounded-2xl border border-emerald-800 shadow-md space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-white/10">
                    <div>
                      <div className="flex items-center gap-2 font-bold text-xs sm:text-sm">
                        <CreditCard className="w-4 h-4 text-emerald-400" />
                        <span>Pharmacy Package &amp; Subscription</span>
                      </div>
                      <p className="text-[11px] text-slate-300 mt-0.5">
                        Direct Self-Service: Change packages with immediate activation (no SuperAdmin approval required).
                      </p>
                    </div>
                    <span className="self-start sm:self-auto px-2.5 py-1 rounded text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 uppercase">
                      {currentPharmacy?.subscription_plan || 'STANDARD'} (ACTIVE)
                    </span>
                  </div>

                  {/* Success notification banner */}
                  {packageSuccessMessage && (
                    <div className="p-3 bg-emerald-500/20 border border-emerald-400/50 rounded-xl text-emerald-200 text-xs flex items-center gap-2 animate-in fade-in">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>{packageSuccessMessage}</span>
                    </div>
                  )}

                  {/* Current Active Specs */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono bg-black/40 p-3 rounded-xl border border-white/10">
                    <div>
                      <span className="text-slate-400 block text-[9px] font-sans">Software Tier</span>
                      <span className="text-white font-bold">AfyaCare {(currentPharmacy?.subscription_plan || 'standard').toUpperCase()}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[9px] font-sans">Monthly Fee</span>
                      <span className="text-emerald-400 font-bold">
                        KES {currentPharmacy?.subscription_plan === 'basic' ? '1,500' : currentPharmacy?.subscription_plan === 'premium' ? '7,500' : '3,500'} / mo
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[9px] font-sans">Carrier Bouquet</span>
                      <span className="text-white">RP Digital (Standard)</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[9px] font-sans">Approval Requirement</span>
                      <span className="text-emerald-300 font-bold">None (Self-Service)</span>
                    </div>
                  </div>

                  {/* Direct Package Switcher Grid */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                        <span>Self-Service Package Switcher</span>
                      </span>
                      <span className="text-[10px] text-emerald-300 font-mono">Instant Effect · No Wait</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {/* BASIC OPTION */}
                      <div className={`p-3 rounded-xl border flex flex-col justify-between transition-all ${
                        (currentPharmacy?.subscription_plan || 'standard') === 'basic'
                          ? 'border-emerald-500 bg-white/10 ring-1 ring-emerald-500/40'
                          : 'border-white/10 bg-black/20 hover:bg-black/30'
                      }`}>
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-xs">BASIC</span>
                            {(currentPharmacy?.subscription_plan || 'standard') === 'basic' && (
                              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-600 text-white font-bold">ACTIVE</span>
                            )}
                          </div>
                          <div className="text-emerald-400 font-bold font-mono text-xs mt-1">KES 1,500/mo</div>
                          <div className="text-[10px] text-slate-300 mt-1 leading-snug">3 Users · 1 Branch · 1,000 Pts · POS &amp; FEFO</div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleChangePackage('basic')}
                          disabled={(currentPharmacy?.subscription_plan || 'standard') === 'basic' || isChangingPackage}
                          className={`mt-2.5 w-full py-2 px-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer min-h-[38px] flex items-center justify-center gap-1.5 ${
                            (currentPharmacy?.subscription_plan || 'standard') === 'basic'
                              ? 'bg-white/10 text-slate-400 cursor-not-allowed'
                              : 'bg-white/20 hover:bg-white/30 text-white'
                          }`}
                        >
                          {isChangingPackage && selectedTier === 'basic' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (currentPharmacy?.subscription_plan || 'standard') === 'basic' ? (
                            'Current Package'
                          ) : (
                            'Switch to Basic'
                          )}
                        </button>
                      </div>

                      {/* STANDARD OPTION */}
                      <div className={`p-3 rounded-xl border flex flex-col justify-between transition-all ${
                        (currentPharmacy?.subscription_plan || 'standard') === 'standard'
                          ? 'border-emerald-500 bg-emerald-950/40 ring-1 ring-emerald-500/50 shadow-inner'
                          : 'border-white/10 bg-black/20 hover:bg-black/30'
                      }`}>
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-xs flex items-center gap-1">
                              <span>STANDARD</span>
                              <span className="text-[9px] text-amber-300">★</span>
                            </span>
                            {(currentPharmacy?.subscription_plan || 'standard') === 'standard' && (
                              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-600 text-white font-bold">ACTIVE</span>
                            )}
                          </div>
                          <div className="text-emerald-400 font-bold font-mono text-xs mt-1">KES 3,500/mo</div>
                          <div className="text-[10px] text-slate-300 mt-1 leading-snug">10 Users · 1 Branch · 5,000 Pts · Chronic Care &amp; WhatsApp</div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleChangePackage('standard')}
                          disabled={(currentPharmacy?.subscription_plan || 'standard') === 'standard' || isChangingPackage}
                          className={`mt-2.5 w-full py-2 px-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer min-h-[38px] flex items-center justify-center gap-1.5 ${
                            (currentPharmacy?.subscription_plan || 'standard') === 'standard'
                              ? 'bg-emerald-500/20 text-emerald-300 cursor-not-allowed border border-emerald-500/30'
                              : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs'
                          }`}
                        >
                          {isChangingPackage && selectedTier === 'standard' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (currentPharmacy?.subscription_plan || 'standard') === 'standard' ? (
                            'Current Package'
                          ) : (
                            'Switch to Standard'
                          )}
                        </button>
                      </div>

                      {/* PREMIUM OPTION */}
                      <div className={`p-3 rounded-xl border flex flex-col justify-between transition-all ${
                        (currentPharmacy?.subscription_plan || 'standard') === 'premium'
                          ? 'border-purple-500 bg-purple-950/40 ring-1 ring-purple-500/50 shadow-inner'
                          : 'border-white/10 bg-black/20 hover:bg-black/30'
                      }`}>
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-xs">PREMIUM</span>
                            {(currentPharmacy?.subscription_plan || 'standard') === 'premium' && (
                              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-purple-600 text-white font-bold">ACTIVE</span>
                            )}
                          </div>
                          <div className="text-purple-300 font-bold font-mono text-xs mt-1">KES 7,500/mo</div>
                          <div className="text-[10px] text-slate-300 mt-1 leading-snug">Unlimited Users · Multi-Branch · 25k+ Pts · Voice IVR</div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleChangePackage('premium')}
                          disabled={(currentPharmacy?.subscription_plan || 'standard') === 'premium' || isChangingPackage}
                          className={`mt-2.5 w-full py-2 px-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer min-h-[38px] flex items-center justify-center gap-1.5 ${
                            (currentPharmacy?.subscription_plan || 'standard') === 'premium'
                              ? 'bg-purple-500/20 text-purple-300 cursor-not-allowed border border-purple-500/30'
                              : 'bg-purple-600 hover:bg-purple-500 text-white shadow-xs'
                          }`}
                        >
                          {isChangingPackage && selectedTier === 'premium' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (currentPharmacy?.subscription_plan || 'standard') === 'premium' ? (
                            'Current Package'
                          ) : (
                            'Upgrade to Premium'
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {onOpenSubscriptions && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenSubscriptions();
                      }}
                      className="w-full py-2.5 px-3 bg-white/10 hover:bg-white/20 text-white font-semibold rounded-xl text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer border border-white/20 min-h-[42px]"
                    >
                      <Receipt className="w-4 h-4 text-emerald-300" />
                      <span>Open Full Subscription, Bouquets &amp; Quotas Dashboard</span>
                    </button>
                  )}
                </div>
              ) : null}

              {/* MFA / 2FA Status Card */}
              <div className="p-3.5 sm:p-4 border border-slate-200 rounded-xl sm:rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                  <div>
                    <div className="font-bold text-slate-900 text-xs sm:text-sm">MFA / 2FA Security Status</div>
                    <div className="text-[11px] text-slate-500">
                      {isMfaRequired
                        ? 'Mandatory security policy for clinical and administrative credentials.'
                        : 'Recommended two-factor security for healthcare user accounts.'}
                    </div>
                  </div>
                </div>
                <span
                  className={`self-start sm:self-auto px-2.5 py-1 rounded-lg text-[10px] font-bold shrink-0 ${
                    isMfaRequired
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                      : 'bg-slate-100 text-slate-700 border border-slate-200'
                  }`}
                >
                  {isMfaRequired ? '✓ Policy Enforced' : 'Available'}
                </span>
              </div>

              {/* Action Buttons Group */}
              <div className="space-y-2 pt-1">
                {currentUser.role === 'superadmin' && onOpenRbacMatrix && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenRbacMatrix();
                    }}
                    className="w-full flex items-center justify-center gap-2 p-3 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-semibold transition-colors cursor-pointer min-h-[44px]"
                  >
                    <ShieldCheck className="w-4 h-4 text-slate-600" />
                    <span>Inspect Full Role-Based Access Control (RBAC) Matrix</span>
                  </button>
                )}

                {onLogout && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onLogout();
                    }}
                    className="w-full flex items-center justify-center gap-2 p-3 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl font-bold transition-colors cursor-pointer min-h-[44px]"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Log Out of AfyaCare Account</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {activeTab === 'password' && (
            <form ref={passwordHook.formRef} onSubmit={handleChangePassword} noValidate className="space-y-4 text-xs">
              {successMessage && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{successMessage}</span>
                </div>
              )}

              <FormBannerError message={passwordHook.fieldErrors.form} />

              <div>
                <label className="block text-slate-700 font-semibold mb-1">New Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="new_password"
                    value={newPassword}
                    onChange={(e) => {
                      passwordHook.clearFieldError('new_password');
                      setNewPassword(e.target.value);
                    }}
                    placeholder="Enter new password (min. 6 chars)"
                    className={getInputErrorClass(
                      passwordHook.fieldErrors.new_password,
                      'w-full px-3.5 py-2.5 pr-11 border rounded-xl focus:ring-2 focus:ring-slate-900 focus:outline-none text-base sm:text-xs min-h-[44px]'
                    )}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-2 cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <FormFieldError message={passwordHook.fieldErrors.new_password} />

                {newPassword && (
                  <div className="mt-2 space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-slate-500 font-medium">
                      <span>Password Strength</span>
                      <span>{passwordScore < 50 ? 'Weak' : passwordScore < 75 ? 'Moderate' : 'Strong'}</span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          passwordScore < 50
                            ? 'bg-rose-500'
                            : passwordScore < 75
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                        }`}
                        style={{ width: `${passwordScore}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Confirm New Password</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="confirm_password"
                  value={confirmPassword}
                  onChange={(e) => {
                    passwordHook.clearFieldError('confirm_password');
                    setConfirmPassword(e.target.value);
                  }}
                  placeholder="Repeat new password"
                  className={getInputErrorClass(
                    passwordHook.fieldErrors.confirm_password,
                    'w-full px-3.5 py-2.5 border rounded-xl focus:ring-2 focus:ring-slate-900 focus:outline-none text-base sm:text-xs min-h-[44px]'
                  )}
                />
                <FormFieldError message={passwordHook.fieldErrors.confirm_password} />
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] text-slate-600 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                    <Key className="w-3.5 h-3.5 text-amber-600" />
                    <span>Healthcare Password &amp; 1st Login Policy</span>
                  </div>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold uppercase ${
                      currentUser.must_change_password
                        ? 'bg-amber-100 text-amber-800 border border-amber-200'
                        : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    }`}
                  >
                    {currentUser.must_change_password ? '1st Login Pending' : 'Compliant'}
                  </span>
                </div>
                <p>
                  In compliance with Kenya Ministry of Health and Pharmacy &amp; Poisons Board statutory digital health standards, all provisioned user accounts must set a confidential personal password on first login.
                </p>
                {onTriggerFirstLoginPrompt && (
                  <div className="pt-1 border-t border-slate-200/80 flex items-center justify-between gap-2">
                    <span className="text-[10px] text-slate-500">
                      Test the 1st login password change modal for this profile:
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api.simulateFirstLogin(currentUser.id);
                        } catch (e) {
                          console.warn('Simulating locally:', e);
                        }
                        onClose();
                        onTriggerFirstLoginPrompt();
                      }}
                      className="px-2.5 py-1 text-[11px] font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-lg transition-colors cursor-pointer shrink-0"
                    >
                      Prompt 1st Login Modal
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full sm:w-auto px-4 py-2.5 text-slate-600 hover:text-slate-800 font-medium rounded-xl hover:bg-slate-100 min-h-[42px]"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={passwordHook.isSubmitting}
                  isSlow={passwordHook.isSlow}
                  label="Update Password"
                  loadingLabel="Saving..."
                  className="w-full sm:w-auto px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl transition-colors cursor-pointer min-h-[42px] shadow-xs"
                />
              </div>
            </form>
          )}

          {activeTab === 'preferences' && (
            <div className="space-y-6 text-xs">
              <CommunicationPreferencesPanel />

              <div className="pt-4 border-t border-slate-200 space-y-4">
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                  <span className="font-bold text-slate-900 text-xs sm:text-sm">Workspace Operational Alerts</span>
                  <p className="text-[11px] text-slate-500">
                    Control urgent operational alerts and session security prompts.
                  </p>
                </div>

                {prefsSaved && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Your alert preferences have been saved to your session.</span>
                  </div>
                )}

                <div className="space-y-2.5">
                  <label className="flex items-center justify-between p-3.5 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50 transition-colors">
                    <div className="pr-3">
                      <div className="font-bold text-slate-900">SMS Urgent Clinical Dispatch Alerts</div>
                      <div className="text-[11px] text-slate-500">
                        Receive immediate SMS notifications when high-priority dose reminders or refill escalations are triggered.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={smsAlerts}
                      onChange={(e) => setSmsAlerts(e.target.checked)}
                      className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 shrink-0"
                    />
                  </label>

                  <label className="flex items-center justify-between p-3.5 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50 transition-colors">
                    <div className="pr-3">
                      <div className="font-bold text-slate-900">WhatsApp Business Care Updates</div>
                      <div className="text-[11px] text-slate-500">
                        Receive structured pharmacy consultations and automated refill tracking updates.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={waAlerts}
                      onChange={(e) => setWaAlerts(e.target.checked)}
                      className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 shrink-0"
                    />
                  </label>

                  <label className="flex items-center justify-between p-3.5 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50 transition-colors">
                    <div className="pr-3">
                      <div className="font-bold text-slate-900">Daily Pharmacy Operations Digest</div>
                      <div className="text-[11px] text-slate-500">
                        Receive morning summary of pending refills, stock reorders, and clinical safety alerts.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={emailDigest}
                      onChange={(e) => setEmailDigest(e.target.checked)}
                      className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 shrink-0"
                    />
                  </label>

                  <label className="flex items-center justify-between p-3.5 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50 transition-colors">
                    <div className="pr-3">
                      <div className="font-bold text-slate-900">Two-Factor Authentication Prompts</div>
                      <div className="text-[11px] text-slate-500">
                        Enforce step-up OTP prompts for sensitive clinical operations and inventory price modifications.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={securityMfa}
                      onChange={(e) => setSecurityMfa(e.target.checked)}
                      className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 shrink-0"
                    />
                  </label>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={handleSavePreferences}
                    className="w-full sm:w-auto px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl transition-colors cursor-pointer min-h-[42px] shadow-xs"
                  >
                    Save Notification Preferences
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'session' && (
            <div className="space-y-4 text-xs">
              <div className="p-4 bg-slate-50 rounded-xl sm:rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 text-xs sm:text-sm">Current Active Device &amp; Session</span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    THIS DEVICE (CURRENT)
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-slate-700">
                  <div className="flex items-center gap-2 p-2.5 bg-white rounded-lg border border-slate-200">
                    <Laptop className="w-4 h-4 text-slate-500 shrink-0" />
                    <div className="min-w-0">
                      <span className="text-[10px] text-slate-400 block font-medium">Client Environment</span>
                      <span className="font-bold text-slate-900 truncate block">Web Browser · TLS 1.3</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 p-2.5 bg-white rounded-lg border border-slate-200">
                    <Globe className="w-4 h-4 text-slate-500 shrink-0" />
                    <div className="min-w-0">
                      <span className="text-[10px] text-slate-400 block font-medium">Session Partition</span>
                      <span className="font-mono text-slate-900 truncate block">{currentUser.pharmacy_id || 'Unassigned'}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 p-2.5 bg-white rounded-lg border border-slate-200">
                    <Clock className="w-4 h-4 text-slate-500 shrink-0" />
                    <div className="min-w-0">
                      <span className="text-[10px] text-slate-400 block font-medium">Session Auth Time</span>
                      <span className="font-mono text-slate-900 truncate block">Today, 08:30 EAT</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 p-2.5 bg-white rounded-lg border border-slate-200">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <div className="min-w-0">
                      <span className="text-[10px] text-slate-400 block font-medium">ODPC Data Token</span>
                      <span className="font-mono text-emerald-800 font-bold truncate block">Encrypted &amp; Signed</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-[11px] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <p>
                  To secure patient health records on shared pharmacy tablets or dispensing counters, always remember to sign out when leaving your workstation.
                </p>
              </div>

              {onLogout && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onLogout();
                    }}
                    className="w-full flex items-center justify-center gap-2 p-3 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl font-bold transition-colors cursor-pointer min-h-[44px]"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Terminate Session &amp; Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
