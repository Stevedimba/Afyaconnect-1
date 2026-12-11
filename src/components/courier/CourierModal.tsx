import React, { useState, useEffect } from 'react';
import { X, Truck, Phone, Mail, Shield, MapPin, AlertCircle, CheckCircle2 } from 'lucide-react';
import { CourierPartner, PharmacyBranch } from '../../types';

interface CourierModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (courier: CourierPartner) => void;
  courier?: CourierPartner | null;
  pharmacyId: string;
  branches?: PharmacyBranch[];
}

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

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
    setError(null);
  }, [courier, isOpen, defaultBranchId]);

  if (!isOpen) return null;

  const validateKenyanPhone = (phone: string) => {
    const cleaned = phone.replace(/[\s-]/g, '');
    return /^(\+?254|0)[17]\d{8}$/.test(cleaned);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!formData.name.trim()) {
      setError('Courier full name or logistics company name is required.');
      return;
    }

    if (!formData.phone.trim()) {
      setError('A valid contact phone number is required.');
      return;
    }

    if (!validateKenyanPhone(formData.phone)) {
      setError('Please provide a valid Kenyan phone number (e.g. +254 712 345 678 or 0712345678).');
      return;
    }

    if (formData.status === 'suspended' && !formData.suspension_reason.trim()) {
      setError('A suspension reason is mandatory when setting courier status to suspended.');
      return;
    }

    setIsSubmitting(true);

    try {
      const zones = formData.coverage_zones_text
        .split(',')
        .map((z) => z.trim())
        .filter(Boolean);

      const selectedBranch = branches.find((b) => b.id === formData.assigned_branch_id);

      const payload: Partial<CourierPartner> = {
        name: formData.name.trim(),
        courier_type: formData.courier_type,
        phone: formData.phone.trim(),
        email: formData.email.trim() || undefined,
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

      // Call API
      const res = isEdit && courier
        ? await (await import('../../services/api')).api.updateCourier(pharmacyId, courier.id, payload)
        : await (await import('../../services/api')).api.createCourier(pharmacyId, payload);

      if (res.success && res.courier) {
        onSaved(res.courier);
        onClose();
      } else {
        throw new Error(res.message || 'Operation failed');
      }
    } catch (err: any) {
      console.error('[CourierModal] Save error:', err);
      setError(err.message || 'Failed to save courier details. Please verify your inputs.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full max-h-[90vh] sm:max-h-[85vh] flex flex-col border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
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
              onClick={(e) => {
                const form = (e.currentTarget.closest('.bg-white') as HTMLElement)?.querySelector('form');
                if (form) form.requestSubmit();
              }}
              disabled={isSubmitting}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{isEdit ? 'Save' : 'Register'}</span>
            </button>
            <button
              onClick={onClose}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700/50 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 text-xs">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="text-xs font-medium leading-relaxed">{error}</div>
            </div>
          )}

          {/* Row 1: Name and Courier Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">
                Courier / Partner Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                placeholder="Enter courier or fleet partner name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-slate-900 bg-white"
                required
              />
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
                  type="text"
                  placeholder="+254 712 345 678"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-slate-900 font-mono bg-white"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Email Address (Optional)</label>
              <div className="relative">
                <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="email"
                  placeholder="courier@logistics.co.ke"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-slate-900 bg-white"
                />
              </div>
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
                type="text"
                placeholder="e.g. KMD 482B"
                value={formData.vehicle_plate}
                onChange={(e) => setFormData({ ...formData, vehicle_plate: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-slate-900 uppercase font-mono bg-white"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">National ID / License #</label>
              <input
                type="text"
                placeholder="e.g. 29384756"
                value={formData.national_id}
                onChange={(e) => setFormData({ ...formData, national_id: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-slate-900 font-mono bg-white"
              />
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
                    onChange={() => setFormData({ ...formData, status: 'active', suspension_reason: '' })}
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
                  type="text"
                  placeholder="e.g. License renewal pending, conduct review, or vehicle repair"
                  value={formData.suspension_reason}
                  onChange={(e) => setFormData({ ...formData, suspension_reason: e.target.value })}
                  className="w-full px-3 py-2 border border-rose-300 rounded-lg text-rose-900 bg-rose-50/50 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                  required
                />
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
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center gap-2 px-5 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg shadow-sm transition-all cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Saving Courier...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{isEdit ? 'Save Changes' : 'Register Courier'} &rarr;</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
