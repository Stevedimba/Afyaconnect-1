import React, { useState, useEffect } from 'react';
import {
  Building2,
  X,
  Plus,
  AlertTriangle,
  Lock,
  ArrowRight,
  MapPin,
  Phone,
  Mail,
  UserCheck,
  FileCheck,
  Zap,
} from 'lucide-react';
import { PharmacyTenant, PharmacyBranch, PharmacyQuotaStatus, SubscriptionTier } from '../../types';
import { api } from '../../services/api';
import { KENYA_COUNTIES } from '../../data/kenyaLocations';
import {
  useCreateForm,
  emitAppToast,
  FRIENDLY_FORM_ERRORS,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface AddBranchModalProps {
  isOpen: boolean;
  onClose: () => void;
  pharmacy: PharmacyTenant | null;
  onBranchAdded: (newBranch: PharmacyBranch, updatedBranches: PharmacyBranch[]) => void;
  quotaStatus?: PharmacyQuotaStatus | null;
  onOpenUpgradeModal?: () => void;
}

type BranchField =
  | 'name'
  | 'branch_code'
  | 'premise_license_number'
  | 'supervising_pharmacist_name'
  | 'address'
  | 'phone'
  | 'email';

export const AddBranchModal: React.FC<AddBranchModalProps> = ({
  isOpen,
  onClose,
  pharmacy,
  onBranchAdded,
  quotaStatus,
  onOpenUpgradeModal,
}) => {
  const currentPlan = (pharmacy?.subscription_plan as SubscriptionTier) || 'basic';
  const isPremium = currentPlan === 'premium';

  // Branch Cap Calculations
  const currentBranchesCount = pharmacy?.branches?.length || 1;
  const maxBranchesLimit = quotaStatus?.quotas?.branches?.limit ?? (isPremium ? 10 : 1);
  const isCapReached = isPremium && maxBranchesLimit > 0 && currentBranchesCount >= maxBranchesLimit;

  // Next suggested branch code
  const nextBranchCode = `BR-0${currentBranchesCount + 1}`;

  const [formData, setFormData] = useState({
    name: '',
    branch_code: nextBranchCode,
    premise_license_number: '',
    supervising_pharmacist_name: '',
    phone: pharmacy?.phone || '',
    email: '',
    address: '',
    county: pharmacy?.county || 'Nairobi County',
  });

  const form = useCreateForm<BranchField>({
    identifierLabel: 'Branch Code / Licence',
  });

  useEffect(() => {
    if (isOpen && pharmacy) {
      setFormData({
        name: '',
        branch_code: `BR-0${(pharmacy?.branches?.length || 1) + 1}`,
        premise_license_number: '',
        supervising_pharmacist_name: '',
        phone: pharmacy.phone || '',
        email: '',
        address: '',
        county: pharmacy.county || 'Nairobi County',
      });
      form.resetFormState();
    }
  }, [isOpen, pharmacy?.id, form.resetFormState]);

  if (!isOpen || !pharmacy) return null;

  const handleClose = () => {
    if (form.isSubmitting) return;
    form.resetFormState();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.isSubmitting) return;

    if (!isPremium) {
      const msg = 'AfyaCare Premium is required to establish multiple pharmacy branches.';
      form.setFieldError('form', msg);
      emitAppToast(msg, 'error');
      return;
    }

    if (isCapReached) {
      const msg = `Branch ceiling reached (${currentBranchesCount}/${maxBranchesLimit}). Please contact platform support.`;
      form.setFieldError('form', msg);
      emitAppToast(msg, 'error');
      return;
    }

    const cleanName = formData.name.trim();
    const cleanCode = formData.branch_code.trim();
    const cleanLicense = formData.premise_license_number.trim();
    const cleanPharmacist = formData.supervising_pharmacist_name.trim();
    const cleanAddress = formData.address.trim();
    const cleanPhone = formData.phone.trim();
    const cleanEmail = formData.email.trim().toLowerCase();

    const valid = form.validateFields([
      { field: 'name', value: cleanName, required: true },
      { field: 'premise_license_number', value: cleanLicense, required: true },
      { field: 'supervising_pharmacist_name', value: cleanPharmacist, required: true },
      { field: 'address', value: cleanAddress, required: true },
      { field: 'phone', value: cleanPhone, required: true, type: 'phone' },
      ...(cleanEmail ? [{ field: 'email' as const, value: cleanEmail, type: 'email' as const }] : []),
    ]);
    if (!valid) return;

    // Local duplicate check against existing branches
    const existingBranches = pharmacy.branches || [];
    if (
      cleanCode &&
      existingBranches.some((b) => (b.branch_code || '').trim().toLowerCase() === cleanCode.toLowerCase())
    ) {
      form.failField('branch_code', FRIENDLY_FORM_ERRORS.duplicateIdentifier('Branch Code'));
      return;
    }
    if (
      existingBranches.some(
        (b) => (b.premise_license_number || '').trim().toLowerCase() === cleanLicense.toLowerCase()
      )
    ) {
      form.failField('premise_license_number', FRIENDLY_FORM_ERRORS.duplicateIdentifier('Licence Number'));
      return;
    }

    await form.runSubmit(async () => {
      const res = await api.addPharmacyBranch(pharmacy.id, {
        name: cleanName,
        branch_code: cleanCode || nextBranchCode,
        premise_license_number: cleanLicense,
        supervising_pharmacist_name: cleanPharmacist,
        phone: cleanPhone,
        email: cleanEmail || pharmacy.email,
        address: cleanAddress || pharmacy.address,
        county: formData.county,
      });

      emitAppToast(`Branch ${res.branch.name} created successfully`, 'success');
      onBranchAdded(res.branch, res.branches);
      form.resetFormState();
      onClose();
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex justify-center animate-in fade-in duration-150 items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white border border-slate-200 shadow-2xl w-full text-slate-800 my-8 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        
        {/* Header */}
        <div className="bg-slate-900 text-white p-5 sm:p-6 relative">
          <button
            type="button"
            onClick={handleClose}
            disabled={form.isSubmitting}
            className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
            aria-label="Close branch modal"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 text-xs text-slate-300 mb-1">
            <span className="font-semibold text-emerald-400">{pharmacy.name}</span>
            <span aria-hidden="true">·</span>
            <span>Plan: <strong className="uppercase font-mono text-white">{currentPlan}</strong></span>
          </div>

          <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white flex items-center gap-2">
            <Building2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <span>Add Satellite Pharmacy Branch</span>
          </h2>

          <p className="text-xs text-slate-300 mt-1 leading-relaxed">
            Provision an additional physical retail dispensary or regional distribution branch under your corporate entity.
          </p>
        </div>

        {/* Plan & Quota Capacity Indicator */}
        <div className="px-6 py-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-slate-600">
            <span className="font-semibold text-slate-900">Branch Capacity:</span>
            <span>
              <strong className="text-slate-900 font-mono">{currentBranchesCount}</strong> of{' '}
              <strong className="text-slate-900 font-mono">{maxBranchesLimit}</strong> active branches
            </span>
          </div>

          {isPremium ? (
            <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded">
              AfyaCare Premium (10-Branch Quota)
            </span>
          ) : (
            <span className="text-[11px] font-semibold text-amber-700 bg-amber-100/70 px-2 py-0.5 rounded">
              Single-Branch Tier ({currentPlan.toUpperCase()})
            </span>
          )}
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 space-y-4">
          
          {/* Non-Premium Locked State */}
          {!isPremium ? (
            <div className="p-4 rounded-xl border border-amber-300 bg-amber-50/80 space-y-3">
              <div className="flex items-start gap-3">
                <div className="p-2 bg-amber-200 text-amber-800 rounded-lg shrink-0 mt-0.5">
                  <Lock className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="font-bold text-amber-950 text-xs">
                    Multi-Branch Management Requires AfyaCare Premium
                  </h3>
                  <p className="text-xs text-amber-900/90 leading-relaxed">
                    Your company is currently on <strong className="uppercase">{currentPlan}</strong>, which includes license allocation for 1 physical dispensary. Multi-branch chain coordination, cross-branch inventory balancing, and satellite branch dispensing are exclusive to <strong>AfyaCare Premium</strong> (up to 10 branches included).
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-amber-200">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-700 hover:bg-white cursor-pointer"
                >
                  Cancel
                </button>
                {onOpenUpgradeModal && (
                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      onOpenUpgradeModal();
                    }}
                    className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5 fill-white" />
                    <span>Upgrade to Premium (KES 7,500/mo)</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ) : isCapReached ? (
            /* Cap Limit Exceeded State */
            <div className="p-4 rounded-xl border border-rose-300 bg-rose-50 space-y-3">
              <div className="flex items-start gap-3">
                <div className="p-2 bg-rose-200 text-rose-800 rounded-lg shrink-0 mt-0.5">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="font-bold text-rose-950 text-xs">
                    Maximum Branch Cap Reached ({currentBranchesCount}/{maxBranchesLimit})
                  </h3>
                  <p className="text-xs text-rose-900/90 leading-relaxed">
                    Your facility has provisioned all {maxBranchesLimit} physical branch seats authorized under your AfyaCare Premium subscription. To deploy additional satellite locations, contact Klinik SuperAdmin or request custom branch seat add-ons.
                  </p>
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-rose-200">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-4 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          ) : (
            /* Active Form for Premium Admin */
            <form ref={form.formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
              <FormBannerError message={form.fieldErrors.form} />

              {/* Branch Name & Code */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Branch Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    name="name"
                    type="text"
                    placeholder="e.g. AfyaCare Chemist - Westlands Satellite"
                    value={formData.name}
                    onChange={(e) => {
                      setFormData({ ...formData, name: e.target.value });
                      form.clearFieldError('name');
                    }}
                    className={getInputErrorClass(
                      form.fieldErrors.name,
                      'w-full px-3 py-2 text-xs border rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 focus:outline-none transition-colors'
                    )}
                  />
                  <FormFieldError message={form.fieldErrors.name} />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Branch Code
                  </label>
                  <input
                    name="branch_code"
                    type="text"
                    placeholder="e.g. BR-02"
                    value={formData.branch_code}
                    onChange={(e) => {
                      setFormData({ ...formData, branch_code: e.target.value });
                      form.clearFieldError('branch_code');
                    }}
                    className={getInputErrorClass(
                      form.fieldErrors.branch_code,
                      'w-full px-3 py-2 text-xs font-mono border rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 focus:outline-none transition-colors'
                    )}
                  />
                  <FormFieldError message={form.fieldErrors.branch_code} />
                </div>
              </div>

              {/* Regulatory PPB License & Supervising Pharmacist */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                    <FileCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>PPB Premise License # <span className="text-rose-500">*</span></span>
                  </label>
                  <input
                    name="premise_license_number"
                    type="text"
                    placeholder="PPB/PREM/2026/XXXX"
                    value={formData.premise_license_number}
                    onChange={(e) => {
                      setFormData({ ...formData, premise_license_number: e.target.value });
                      form.clearFieldError('premise_license_number');
                    }}
                    className={getInputErrorClass(
                      form.fieldErrors.premise_license_number,
                      'w-full px-3 py-2 text-xs font-mono uppercase border rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 focus:outline-none transition-colors'
                    )}
                  />
                  <FormFieldError message={form.fieldErrors.premise_license_number} />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Supervising Pharmacist <span className="text-rose-500">*</span></span>
                  </label>
                  <input
                    name="supervising_pharmacist_name"
                    type="text"
                    placeholder="Dr. / Pharm. Full Name"
                    value={formData.supervising_pharmacist_name}
                    onChange={(e) => {
                      setFormData({ ...formData, supervising_pharmacist_name: e.target.value });
                      form.clearFieldError('supervising_pharmacist_name');
                    }}
                    className={getInputErrorClass(
                      form.fieldErrors.supervising_pharmacist_name,
                      'w-full px-3 py-2 text-xs border rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 focus:outline-none transition-colors'
                    )}
                  />
                  <FormFieldError message={form.fieldErrors.supervising_pharmacist_name} />
                </div>
              </div>

              {/* Location: County & Address */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    County Jurisdiction
                  </label>
                  <select
                    value={formData.county}
                    onChange={(e) => setFormData({ ...formData, county: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-colors bg-white"
                  >
                    {KENYA_COUNTIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-500" />
                    <span>Physical Address &amp; Street <span className="text-rose-500">*</span></span>
                  </label>
                  <input
                    name="address"
                    type="text"
                    placeholder="Building, Street, Landmark"
                    value={formData.address}
                    onChange={(e) => {
                      setFormData({ ...formData, address: e.target.value });
                      form.clearFieldError('address');
                    }}
                    className={getInputErrorClass(
                      form.fieldErrors.address,
                      'w-full px-3 py-2 text-xs border rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 focus:outline-none transition-colors'
                    )}
                  />
                  <FormFieldError message={form.fieldErrors.address} />
                </div>
              </div>

              {/* Contacts */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-slate-500" />
                    <span>Branch Phone <span className="text-rose-500">*</span></span>
                  </label>
                  <input
                    name="phone"
                    type="tel"
                    placeholder="0712 345 678 or +254712345678"
                    value={formData.phone}
                    onChange={(e) => {
                      setFormData({ ...formData, phone: e.target.value });
                      form.clearFieldError('phone');
                    }}
                    className={getInputErrorClass(
                      form.fieldErrors.phone,
                      'w-full px-3 py-2 text-xs border rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 focus:outline-none transition-colors'
                    )}
                  />
                  <FormFieldError message={form.fieldErrors.phone} />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                    <Mail className="w-3.5 h-3.5 text-slate-500" />
                    <span>Branch Email</span>
                  </label>
                  <input
                    name="email"
                    type="email"
                    placeholder="branch@pharmacy.co.ke"
                    value={formData.email}
                    onChange={(e) => {
                      setFormData({ ...formData, email: e.target.value });
                      form.clearFieldError('email');
                    }}
                    className={getInputErrorClass(
                      form.fieldErrors.email,
                      'w-full px-3 py-2 text-xs border rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 focus:outline-none transition-colors'
                    )}
                  />
                  <FormFieldError message={form.fieldErrors.email} />
                </div>
              </div>

              {/* Regulatory Notice */}
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 leading-relaxed">
                <span className="font-semibold text-slate-800">PPB Compliance Notice:</span> In accordance with the Kenya Pharmacy and Poisons Act (Cap 244), all physical dispensing facilities must display their premise license and have an active registered Superintendent or Supervising Pharmacist on duty during operational dispensing hours.
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={form.isSubmitting}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={form.isSubmitting}
                  isSlow={form.isSlow}
                  disabled={isCapReached}
                  label="Provision Branch Facility"
                  loadingLabel="Creating..."
                  icon={<Plus className="w-4 h-4" />}
                  className="px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shadow-xs"
                />
              </div>
            </form>
          )}

        </div>
      </div>
    </div>
  );
};
