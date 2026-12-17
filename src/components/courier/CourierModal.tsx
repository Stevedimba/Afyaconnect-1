import React, { useState, useEffect } from 'react';
import { X, Truck, Phone, Mail, Shield, MapPin, CheckCircle2, Loader2 } from 'lucide-react';
import { CourierPartner, PharmacyBranch } from '../../types';
import { api } from '../../services/api';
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

interface CourierModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (courier: CourierPartner) => void;
  courier?: CourierPartner | null;
  pharmacyId: string;
  branches?: PharmacyBranch[];
}

type CourierModalField =
  | 'name'
  | 'phone'
  | 'email'
  | 'vehicle_plate'
  | 'national_id'
  | 'suspension_reason';

const EMPTY_BRANCHES: PharmacyBranch[] = [];

export const CourierModal: React.FC<CourierModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  courier,
  pharmacyId,
  branches = EMPTY_BRANCHES,
}) => {
  const isEdit = !!courier;
  const form = useCreateForm<CourierModalField>({ identifierLabel: 'Vehicle Plate / ID' });

  const [formData, setFormData] = useState({
    name: '',
    courier_type: 'in_house_rider' as CourierPartner['courier_type'],
    phone: '',
    email: '',
    vehicle_type: 'motorcycle' as NonNullable<CourierPartner['vehicle_type']>,
    vehicle_plate: '',
    national_id: '',
    coverage_zones_text: '',
    assigned_branch_id: '',
    status: 'active' as CourierPartner['status'],
    suspension_reason: '',
    notes: '',
  });

  const defaultBranchId = branches[0]?.id || '';

  useEffect(() => {
    if (!isOpen) return;
    if (courier) {
      setFormData({
        name: courier.name || '',
        courier_type: courier.courier_type || 'in_house_rider',
        phone: courier.phone || '',
        email: courier.email || '',
        vehicle_type: courier.vehicle_type || 'motorcycle',
        vehicle_plate: courier.vehicle_plate || '',
        national_id: courier.national_id || '',
        coverage_zones_text: (courier.coverage_zones || []).join(', '),
        assigned_branch_id: courier.assigned_branch_id || '',
        status: courier.status || 'active',
        suspension_reason: courier.suspension_reason || '',
        notes: courier.notes || '',
      });
    } else {
      setFormData({
        name: '',
        courier_type: 'in_house_rider',
        phone: '',
        email: '',
        vehicle_type: 'motorcycle',
        vehicle_plate: '',
        national_id: '',
        coverage_zones_text: 'Nairobi CBD, Westlands, Kilimani',
        assigned_branch_id: defaultBranchId,
        status: 'active',
        suspension_reason: '',
        notes: '',
      });
    }
    form.resetFormState();
  }, [courier, isOpen, defaultBranchId, form.resetFormState]);

  if (!isOpen) return null;

  const handleClose = () => {
    form.resetFormState();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.isSubmitting) return;

    const cleanName = formData.name.trim();
    const cleanPhone = formData.phone.trim();
    const cleanEmail = formData.email.trim().toLowerCase();

    const valid = form.validateFields([
      { field: 'name', value: cleanName, required: true },
      { field: 'phone', value: cleanPhone, required: true, type: 'phone' },
      ...(cleanEmail ? [{ field: 'email' as const, value: cleanEmail, type: 'email' as const }] : []),
      ...(formData.status === 'suspended'
        ? [{ field: 'suspension_reason' as const, value: formData.suspension_reason, required: true }]
        : []),
    ]);

    if (!valid) return;

    await form.runSubmit(async () => {
      if (!isEdit) {
        const dup = await checkProfileDuplicatesInSupabase({
          phone: cleanPhone,
          email: cleanEmail || undefined,
          roleFilter: 'courier',
        });
        if (dup.duplicateField) {
          const dupErr: any = new Error(dup.message || FRIENDLY_FORM_ERRORS.DUPLICATE_PHONE);
          dupErr.field = dup.duplicateField;
          dupErr.code = dup.duplicateField === 'phone' ? 'DUPLICATE_PHONE' : 'DUPLICATE_EMAIL';
          throw dupErr;
        }
      }

      const zones = formData.coverage_zones_text
        .split(',')
        .map((z) => z.trim())
        .filter(Boolean);

      const selectedBranch = branches.find((b) => b.id === formData.assigned_branch_id);

      const payload: Partial<CourierPartner> = {
        name: cleanName,
        courier_type: formData.courier_type,
        phone: cleanPhone,
        email: cleanEmail || undefined,
        vehicle_type: formData.vehicle_type,
        vehicle_plate: formData.vehicle_plate.trim().toUpperCase() || undefined,
        national_id: formData.national_id.trim() || undefined,
        coverage_zones: zones,
        assigned_branch_id: formData.assigned_branch_id || undefined,
        assigned_branch_name: selectedBranch?.name || undefined,
        status: formData.status,
        suspension_reason: formData.status === 'suspended' ? formData.suspension_reason.trim() : undefined,
        suspended_at: formData.status === 'suspended' ? new Date().toISOString() : undefined,
        notes: formData.notes.trim() || undefined,
      };

      const res =
        isEdit && courier
          ? await api.updateCourier(pharmacyId, courier.id, payload)
          : await api.createCourier(pharmacyId, payload);

      if (res.success && res.courier) {
        emitAppToast(
          isEdit
            ? `Courier ${res.courier.name} updated successfully`
            : `Courier ${res.courier.name} created successfully`,
          'success'
        );
        onSaved(res.courier);
        form.resetFormState();
        onClose();
      } else {
        throw new Error(res.message || FRIENDLY_FORM_ERRORS.UNKNOWN);
      }
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white shadow-2xl w-full flex flex-col border border-slate-200 animate-in fade-in zoom-in-95 duration-150 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 flex items-center justify-between bg-gradient-to-r from-slate-900 to-slate-800 text-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-400 shrink-0">
              <Truck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold tracking-tight truncate">
                {isEdit ? 'Edit Courier Partner Details' : 'Register New Courier Fleet Partner'}
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                {isEdit
                  ? `Update dispatch credentials for ${courier?.name}`
                  : 'Onboard riders, delivery assistants, or 3PL logistics services'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (!form.isSubmitting) {
                  form.formRef.current?.requestSubmit();
                }
              }}
              disabled={form.isSubmitting}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              {form.isSubmitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>{form.isSubmitting ? 'Saving...' : isEdit ? 'Save' : 'Register'}</span>
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700/50 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Form */}
        <form ref={form.formRef} onSubmit={handleSubmit} noValidate className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 text-xs">
            <FormBannerError message={form.fieldErrors.form} />

            {/* Row 1: Name and Courier Type */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Courier / Partner Name <span className="text-rose-500">*</span>
                </label>
                <input
                  name="name"
                  type="text"
                  placeholder="Enter courier or fleet partner name"
                  value={formData.name}
                  onChange={(e) => {
                    setFormData({ ...formData, name: e.target.value });
                    form.clearFieldError('name');
                  }}
                  className={getInputErrorClass(
                    form.fieldErrors.name,
                    'w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 text-slate-900',
                    'border-slate-300 bg-white focus:ring-emerald-500/20 focus:border-emerald-500'
                  )}
                />
                <FormFieldError message={form.fieldErrors.name} />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Courier Operational Model <span className="text-rose-500">*</span>
                </label>
                <select
                  value={formData.courier_type}
                  onChange={(e) =>
                    setFormData({ ...formData, courier_type: e.target.value as CourierPartner['courier_type'] })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-slate-900 bg-white"
                >
                  <option value="in_house_rider">In-House Dedicated Rider</option>
                  <option value="pharmacy_assistant">Pharmacy Clinical Assistant / Dispenser</option>
                  <option value="third_party_logistics">Third-Party Logistics (3PL Agency)</option>
                </select>
              </div>
            </div>

            {/* Row 2: Phone & Email */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Contact Phone <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    name="phone"
                    type="tel"
                    placeholder="0712 345 678"
                    value={formData.phone}
                    onChange={(e) => {
                      setFormData({ ...formData, phone: e.target.value });
                      form.clearFieldError('phone');
                    }}
                    className={getInputErrorClass(
                      form.fieldErrors.phone,
                      'w-full pl-9 pr-3 py-2 border rounded-lg focus:outline-none focus:ring-2 text-slate-900 font-mono',
                      'border-slate-300 bg-white focus:ring-emerald-500/20 focus:border-emerald-500'
                    )}
                  />
                </div>
                <FormFieldError message={form.fieldErrors.phone} />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Email Address (Optional)</label>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    name="email"
                    type="email"
                    placeholder="courier@logistics.co.ke"
                    value={formData.email}
                    onChange={(e) => {
                      setFormData({ ...formData, email: e.target.value });
                      form.clearFieldError('email');
                    }}
                    className={getInputErrorClass(
                      form.fieldErrors.email,
                      'w-full pl-9 pr-3 py-2 border rounded-lg focus:outline-none focus:ring-2 text-slate-900',
                      'border-slate-300 bg-white focus:ring-emerald-500/20 focus:border-emerald-500'
                    )}
                  />
                </div>
                <FormFieldError message={form.fieldErrors.email} />
              </div>
            </div>

            {/* Row 3: Vehicle Type, Vehicle Plate & National ID */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Vehicle Mode</label>
                <select
                  value={formData.vehicle_type}
                  onChange={(e) =>
                    setFormData({ ...formData, vehicle_type: e.target.value as any })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-slate-900 bg-white"
                >
                  <option value="motorcycle">Motorcycle (Boda Boda)</option>
                  <option value="van">Delivery Van</option>
                  <option value="car">Small Car</option>
                  <option value="bicycle">Bicycle</option>
                  <option value="foot">Walking / Foot Courier</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Vehicle Plate / Reg #</label>
                <input
                  name="vehicle_plate"
                  type="text"
                  placeholder="e.g. KMD 482B"
                  value={formData.vehicle_plate}
                  onChange={(e) => {
                    setFormData({ ...formData, vehicle_plate: e.target.value.toUpperCase() });
                    form.clearFieldError('vehicle_plate');
                  }}
                  className={getInputErrorClass(
                    form.fieldErrors.vehicle_plate,
                    'w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 text-slate-900 uppercase font-mono',
                    'border-slate-300 bg-white focus:ring-emerald-500/20 focus:border-emerald-500'
                  )}
                />
                <FormFieldError message={form.fieldErrors.vehicle_plate} />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">National ID / License #</label>
                <input
                  name="national_id"
                  type="text"
                  placeholder="e.g. 29384756"
                  value={formData.national_id}
                  onChange={(e) => {
                    setFormData({ ...formData, national_id: e.target.value });
                    form.clearFieldError('national_id');
                  }}
                  className={getInputErrorClass(
                    form.fieldErrors.national_id,
                    'w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 text-slate-900 font-mono',
                    'border-slate-300 bg-white focus:ring-emerald-500/20 focus:border-emerald-500'
                  )}
                />
                <FormFieldError message={form.fieldErrors.national_id} />
              </div>
            </div>

            {/* Row 4: Coverage Zones & Branch */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Operational Coverage Zones (Comma-separated)
                </label>
                <div className="relative">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="e.g. Nairobi CBD, Westlands, Kilimani"
                    value={formData.coverage_zones_text}
                    onChange={(e) => setFormData({ ...formData, coverage_zones_text: e.target.value })}
                    className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-slate-900 bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Assigned Branch Base</label>
                <select
                  value={formData.assigned_branch_id}
                  onChange={(e) => setFormData({ ...formData, assigned_branch_id: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-slate-900 bg-white"
                >
                  <option value="">All Branches / Main Dispensary</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.county || b.address})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Row 5: Operational Status & Suspension */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-900 text-xs flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-slate-600" />
                    <span>Fleet Operational Status</span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Suspended couriers cannot be dispatched new delivery orders
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="status"
                      checked={formData.status === 'active'}
                      onChange={() => {
                        setFormData({ ...formData, status: 'active', suspension_reason: '' });
                        form.clearFieldError('suspension_reason');
                      }}
                      className="text-emerald-600 focus:ring-emerald-500 h-3.5 w-3.5"
                    />
                    <span className="font-semibold text-emerald-800 text-xs">Active</span>
                  </label>

                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="status"
                      checked={formData.status === 'suspended'}
                      onChange={() => setFormData({ ...formData, status: 'suspended' })}
                      className="text-rose-600 focus:ring-rose-500 h-3.5 w-3.5"
                    />
                    <span className="font-semibold text-rose-800 text-xs">Suspended</span>
                  </label>
                </div>
              </div>

              {formData.status === 'suspended' && (
                <div className="pt-2 border-t border-slate-200/80">
                  <label className="block text-rose-800 font-semibold mb-1">
                    Suspension Reason <span className="text-rose-500">*</span>
                  </label>
                  <input
                    name="suspension_reason"
                    type="text"
                    placeholder="e.g. License renewal pending, conduct review, or vehicle repair"
                    value={formData.suspension_reason}
                    onChange={(e) => {
                      setFormData({ ...formData, suspension_reason: e.target.value });
                      form.clearFieldError('suspension_reason');
                    }}
                    className={getInputErrorClass(
                      form.fieldErrors.suspension_reason,
                      'w-full px-3 py-2 border rounded-lg text-rose-900 focus:outline-none focus:ring-2',
                      'border-rose-300 bg-rose-50/50 focus:ring-rose-500/20'
                    )}
                  />
                  <FormFieldError message={form.fieldErrors.suspension_reason} />
                </div>
              )}
            </div>

            {/* Notes */}
            <div>
              <label className="block text-slate-700 font-semibold mb-1">
                Internal Dispatch Notes &amp; Guidelines (Optional)
              </label>
              <textarea
                rows={2}
                placeholder="e.g. Cold-chain insulated bag certified; carries Bluetooth verification receipt printer"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-slate-900 bg-white"
              />
            </div>
          </div>

          {/* Modal Actions - ALWAYS VISIBLE PINNED FOOTER */}
          <div className="shrink-0 flex items-center justify-between px-6 py-3.5 border-t border-slate-200 bg-slate-50/95 backdrop-blur-xs">
            <button
              type="button"
              onClick={handleClose}
              disabled={form.isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <FormSubmitButton
              isSubmitting={form.isSubmitting}
              isSlow={form.isSlow}
              label={isEdit ? 'Save Changes' : 'Register Courier'}
              loadingLabel={isEdit ? 'Saving...' : 'Creating...'}
              icon={<CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
              className="px-5 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shadow-sm"
            />
          </div>
        </form>
      </div>
    </div>
  );
};
