import React, { useState } from 'react';
import {
  X,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Building2,
  Image as ImageIcon,
  Users,
  ShieldCheck,
  Pill,
  CreditCard,
  Save,
  Check,
  Upload,
  AlertCircle,
  HelpCircle,
  Phone,
  Mail,
  MapPin,
  Sparkles,
} from 'lucide-react';
import { PharmacyTenant, PharmacyBranch, Role } from '../../types';
import { api } from '../../services/api';

interface PharmacySetupWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  pharmacy: PharmacyTenant | null;
  onPharmacyUpdated?: (pharmacy: PharmacyTenant) => void;
  onRefresh?: () => void;
  onOpenCreateStaff?: () => void;
  onOpenAddBranch?: () => void;
}

export const PharmacySetupWizardModal: React.FC<PharmacySetupWizardModalProps> = ({
  isOpen,
  onClose,
  pharmacy,
  onPharmacyUpdated,
  onRefresh,
  onOpenCreateStaff,
  onOpenAddBranch,
}) => {
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [saving, setSaving] = useState<boolean>(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Step 1: Pharmacy Info
  const [facilityName, setFacilityName] = useState(pharmacy?.name || '');
  const [regNumber, setRegNumber] = useState(pharmacy?.registration_number || '');
  const [phone, setPhone] = useState(pharmacy?.phone || '');
  const [email, setEmail] = useState(pharmacy?.email || '');
  const [address, setAddress] = useState(pharmacy?.address || '');
  const [county, setCounty] = useState(pharmacy?.county || 'Nairobi');

  // Step 2: Branding
  const [brandColor, setBrandColor] = useState(pharmacy?.brand_color || '#059669');
  const [logoUrl, setLogoUrl] = useState(pharmacy?.logo_url || '');

  // Step 3: Branch setup
  const [mainBranchName, setMainBranchName] = useState(
    pharmacy?.branches?.[0]?.name || `${pharmacy?.name || 'Main'} Dispensary`
  );

  // Step 4: Staff registration
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffRole, setStaffRole] = useState<Role>('pharmacist');

  // Step 5: Staff permissions
  const [allowPosAccess, setAllowPosAccess] = useState(true);
  const [allowDispensing, setAllowDispensing] = useState(true);
  const [allowInventoryEdit, setAllowInventoryEdit] = useState(true);
  const [allowReportsView, setAllowReportsView] = useState(false);

  // Step 6: Opening stock
  const [medicineName, setMedicineName] = useState('');
  const [medicineQty, setMedicineQty] = useState('');
  const [medicinePrice, setMedicinePrice] = useState('');

  // Step 7: Payment & Communication
  const [mpesaTillPaybill, setMpesaTillPaybill] = useState('');
  const [smsSenderId, setSmsSenderId] = useState('');

  if (!isOpen) return null;

  const totalSteps = 7;
  const progressPct = Math.round((currentStep / totalSteps) * 100);

  const stepsList = [
    { num: 1, label: 'Pharmacy Information', mandatory: true },
    { num: 2, label: 'Logo & Branding', mandatory: false },
    { num: 3, label: 'Branch Setup', mandatory: true },
    { num: 4, label: 'Staff Registration', mandatory: true },
    { num: 5, label: 'Staff Permissions', mandatory: true },
    { num: 6, label: 'Opening Stock', mandatory: false },
    { num: 7, label: 'Payment & SMS', mandatory: false },
  ];

  const handleSaveProgress = async () => {
    setSaving(true);
    setSuccessMessage(null);
    try {
      if (pharmacy) {
        const updated: PharmacyTenant = {
          ...pharmacy,
          name: facilityName || pharmacy.name,
          registration_number: regNumber || pharmacy.registration_number,
          phone: phone || pharmacy.phone,
          email: email || pharmacy.email,
          address: address || pharmacy.address,
          county: county || pharmacy.county,
          brand_color: brandColor,
          logo_url: logoUrl || pharmacy.logo_url,
        };
        await api.updatePharmacy(pharmacy.id, updated);
        if (onPharmacyUpdated) onPharmacyUpdated(updated);
        if (onRefresh) onRefresh();
      }
      setSuccessMessage('Setup progress saved successfully.');
      setTimeout(() => setSuccessMessage(null), 3500);
    } catch (err: any) {
      console.error('Failed to save wizard progress', err);
    } finally {
      setSaving(false);
    }
  };

  const handleNext = () => {
    if (currentStep < totalSteps) {
      setCurrentStep(currentStep + 1);
    } else {
      handleSaveProgress();
      onClose();
    }
  };

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white w-full shadow-2xl border border-slate-200 flex flex-col animate-in fade-in duration-150 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Wizard Header */}
        <div className="p-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 uppercase tracking-wider">
              <span>Guided Setup Wizard</span>
              <span>·</span>
              <span>Step {currentStep} of {totalSteps}</span>
            </div>
            <h2 className="text-base font-bold text-slate-900 mt-0.5">
              {stepsList[currentStep - 1].label}
            </h2>
            <p className="text-xs text-slate-500">
              Configure your pharmacy in simple, structured steps. Save at any time and return later.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200/60 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Progress Bar & Step Tracker */}
        <div className="bg-slate-100 border-b border-slate-200 px-5 py-2.5">
          <div className="flex items-center justify-between text-xs mb-1.5 font-medium text-slate-600">
            <span>{progressPct}% Completed</span>
            <span className={stepsList[currentStep - 1].mandatory ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
              {stepsList[currentStep - 1].mandatory ? 'Mandatory Step' : 'Optional Step'}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full bg-emerald-700 rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between mt-2.5 overflow-x-auto scrollbar-none gap-1">
            {stepsList.map((s) => (
              <button
                key={s.num}
                onClick={() => setCurrentStep(s.num)}
                className={`text-[11px] font-medium px-2 py-0.5 rounded transition whitespace-nowrap cursor-pointer ${
                  currentStep === s.num
                    ? 'bg-emerald-800 text-white font-bold'
                    : currentStep > s.num
                    ? 'text-emerald-800 bg-emerald-50'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {s.num}. {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Success Message Banner */}
        {successMessage && (
          <div className="mx-5 mt-4 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Wizard Step Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4 text-xs">
          {/* STEP 1: PHARMACY INFORMATION */}
          {currentStep === 1 && (
            <div className="space-y-4">
              <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-200 text-slate-700 leading-relaxed">
                Provide the official statutory details of your pharmacy facility as registered with the Pharmacy and Poisons Board (PPB) Kenya.
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Official Facility / Pharmacy Name <span className="text-emerald-700 font-bold">*</span>
                </label>
                <input
                  type="text"
                  value={facilityName}
                  onChange={(e) => setFacilityName(e.target.value)}
                  placeholder="e.g. Newman Pharmacy Limited"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-1 focus:ring-emerald-700"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    PPB Premise Registration / License # <span className="text-emerald-700 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    value={regNumber}
                    onChange={(e) => setRegNumber(e.target.value)}
                    placeholder="e.g. PPB/PREM/2026/894"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-1 focus:ring-emerald-700"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    County of Operation <span className="text-emerald-700 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    value={county}
                    onChange={(e) => setCounty(e.target.value)}
                    placeholder="e.g. Nairobi, Mombasa, Kisumu"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-1 focus:ring-emerald-700"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Official Pharmacy Phone <span className="text-emerald-700 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. +254 700 000 000"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-1 focus:ring-emerald-700"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Official Dispensary Email <span className="text-emerald-700 font-bold">*</span>
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="e.g. info@newmanpharmacy.co.ke"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-1 focus:ring-emerald-700"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Physical Street Address <span className="text-emerald-700 font-bold">*</span>
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g. Ground Floor, Plaza House, Moi Avenue, Nairobi"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-1 focus:ring-emerald-700"
                  required
                />
              </div>
            </div>
          )}

          {/* STEP 2: LOGO AND BRANDING */}
          {currentStep === 2 && (
            <div className="space-y-4">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-slate-600">
                Customize your customer receipts, patient prescriptions, and invoices with your pharmacy logo and primary brand color.
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Primary Brand Color</label>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    value={brandColor}
                    onChange={(e) => setBrandColor(e.target.value)}
                    className="w-10 h-10 rounded border border-slate-300 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={brandColor}
                    onChange={(e) => setBrandColor(e.target.value)}
                    className="w-32 px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                  />
                  <span className="text-slate-500">Receipts and buttons will use this theme color.</span>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Pharmacy Logo URL / Image Link</label>
                <input
                  type="text"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="https://example.com/logo.png"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-1 focus:ring-emerald-700"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  You can also upload your logo file directly at any time from Settings &gt; Logo &amp; Branding.
                </p>
              </div>
            </div>
          )}

          {/* STEP 3: BRANCH SETUP */}
          {currentStep === 3 && (
            <div className="space-y-4">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-slate-600">
                Define your primary retail dispensary. If your subscription allows multi-branch, you can register additional branches later.
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Main Dispensary / Flagship Branch Name</label>
                <input
                  type="text"
                  value={mainBranchName}
                  onChange={(e) => setMainBranchName(e.target.value)}
                  placeholder="e.g. Main Dispensary HQ"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                />
              </div>

              <div className="p-3.5 bg-emerald-50 rounded-xl border border-emerald-200 text-emerald-900">
                <div className="font-semibold flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-emerald-700" />
                  <span>Centralized Stock Tracking Enabled</span>
                </div>
                <p className="text-[11px] text-emerald-800 mt-1">
                  All branches benefit from synchronized FEFO batch inventory, staff transfers, and unified reporting.
                </p>
              </div>
            </div>
          )}

          {/* STEP 4: STAFF REGISTRATION */}
          {currentStep === 4 && (
            <div className="space-y-4">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-slate-600">
                Register key pharmacy staff members (Pharmacists, Technicians, or Dispensary Assistants).
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Staff Full Name</label>
                <input
                  type="text"
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  placeholder="e.g. Faith Wanjiru"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Work Email</label>
                  <input
                    type="email"
                    value={staffEmail}
                    onChange={(e) => setStaffEmail(e.target.value)}
                    placeholder="e.g. faith@pharmacy.co.ke"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mobile Phone (for login SMS)</label>
                  <input
                    type="text"
                    value={staffPhone}
                    onChange={(e) => setStaffPhone(e.target.value)}
                    placeholder="07XXXXXXXX"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Primary Role</label>
                <select
                  value={staffRole}
                  onChange={(e: any) => setStaffRole(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                >
                  <option value="pharmacist">Clinical Pharmacist (Full Rx Verification & Dispensing)</option>
                  <option value="pharmTech">Pharmacy Technician (Dispensing & Stock Management)</option>
                  <option value="assistant">Pharmacy Assistant (Customer Care & Deliveries)</option>
                </select>
              </div>
            </div>
          )}

          {/* STEP 5: STAFF PERMISSIONS */}
          {currentStep === 5 && (
            <div className="space-y-4">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-slate-600">
                Configure role access levels in plain language. Decide what tasks staff members can perform.
              </div>

              <div className="space-y-2.5">
                <label className="flex items-start gap-3 p-3 bg-white border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={allowPosAccess}
                    onChange={(e) => setAllowPosAccess(e.target.checked)}
                    className="mt-0.5 rounded text-emerald-700 focus:ring-emerald-700"
                  />
                  <div>
                    <span className="font-semibold text-slate-900 block">Allow Point of Sale (POS) Sales</span>
                    <span className="text-slate-500 text-[11px]">Staff can record walk-in counter sales and issue M-Pesa receipts.</span>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-3 bg-white border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={allowDispensing}
                    onChange={(e) => setAllowDispensing(e.target.checked)}
                    className="mt-0.5 rounded text-emerald-700 focus:ring-emerald-700"
                  />
                  <div>
                    <span className="font-semibold text-slate-900 block">Allow Prescription Dispensing</span>
                    <span className="text-slate-500 text-[11px]">Staff can review doctor prescriptions and verify medication batches.</span>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-3 bg-white border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={allowInventoryEdit}
                    onChange={(e) => setAllowInventoryEdit(e.target.checked)}
                    className="mt-0.5 rounded text-emerald-700 focus:ring-emerald-700"
                  />
                  <div>
                    <span className="font-semibold text-slate-900 block">Allow Stock Adjustments & Pricing</span>
                    <span className="text-slate-500 text-[11px]">Staff can adjust stock quantities and edit item selling prices.</span>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-3 bg-white border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={allowReportsView}
                    onChange={(e) => setAllowReportsView(e.target.checked)}
                    className="mt-0.5 rounded text-emerald-700 focus:ring-emerald-700"
                  />
                  <div>
                    <span className="font-semibold text-slate-900 block">Allow Viewing Financial Reports</span>
                    <span className="text-slate-500 text-[11px]">Allow staff to see total pharmacy profits, sales, and overhead statements.</span>
                  </div>
                </label>
              </div>
            </div>
          )}

          {/* STEP 6: OPENING STOCK SETUP */}
          {currentStep === 6 && (
            <div className="space-y-4">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-slate-600">
                (Optional) Seed initial dispensary medicines. You can also import stock via spreadsheet or add medicines from the inventory screen.
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Sample Medicine Name</label>
                <input
                  type="text"
                  value={medicineName}
                  onChange={(e) => setMedicineName(e.target.value)}
                  placeholder="e.g. Paracetamol 500mg Tablets"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Opening Units</label>
                  <input
                    type="number"
                    value={medicineQty}
                    onChange={(e) => setMedicineQty(e.target.value)}
                    placeholder="e.g. 100"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Retail Price per Unit (KES)</label>
                  <input
                    type="number"
                    value={medicinePrice}
                    onChange={(e) => setMedicinePrice(e.target.value)}
                    placeholder="e.g. 10"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 7: PAYMENT & COMMUNICATION CONFIGURATION */}
          {currentStep === 7 && (
            <div className="space-y-4">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-slate-600">
                (Optional) Configure customer payment collections and SMS reminder channels.
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">M-Pesa Paybill or Till Number</label>
                <input
                  type="text"
                  value={mpesaTillPaybill}
                  onChange={(e) => setMpesaTillPaybill(e.target.value)}
                  placeholder="e.g. 756756 or Till Number"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">SMS Sender ID</label>
                <input
                  type="text"
                  value={smsSenderId}
                  onChange={(e) => setSmsSenderId(e.target.value)}
                  placeholder="e.g. AFYACONNECT or your Pharmacy Name"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Automated refill alerts and delivery confirmations will be delivered via this sender identity.
                </p>
              </div>

              <div className="p-3.5 bg-emerald-50 rounded-xl border border-emerald-200 text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                <span>You're all set! Click Finish Setup below to complete your pharmacy onboarding.</span>
              </div>
            </div>
          )}
        </div>

        {/* Wizard Footer Controls */}
        <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <button
            type="button"
            onClick={handleSaveProgress}
            disabled={saving}
            className="px-3.5 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-100 flex items-center gap-1.5 transition"
          >
            <Save className="w-3.5 h-3.5 text-slate-500" />
            <span>{saving ? 'Saving...' : 'Save & Continue Later'}</span>
          </button>

          <div className="flex items-center gap-2">
            {currentStep > 1 && (
              <button
                type="button"
                onClick={handleBack}
                className="px-3 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-100 flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Back
              </button>
            )}

            <button
              type="button"
              onClick={handleNext}
              disabled={saving}
              className="px-4 py-2 bg-emerald-800 text-white rounded-lg text-xs font-semibold hover:bg-emerald-900 flex items-center gap-1.5 shadow-sm"
            >
              <span>{currentStep === totalSteps ? 'Finish Setup' : 'Next Step'}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
