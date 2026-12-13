import React, { useState, useEffect } from 'react';
import {
  Truck,
  DollarSign,
  MapPin,
  CheckCircle2,
  AlertCircle,
  Save,
  RotateCcw,
  Calculator,
  ShieldCheck,
  Building2,
  Sliders,
  Info,
} from 'lucide-react';
import { DeliveryPricingConfig, PharmacyTenant, UserSession } from '../../types';
import { api } from '../../services/api';
import { emitAppToast, sanitizeFriendlyErrorMessage, useCreateForm } from '../../hooks/useCreateForm';
import { FormBannerError, FormFieldError, FormSubmitButton, getInputErrorClass } from '../common/FormError';

interface DeliveryPricingSettingsProps {
  currentUser: UserSession;
  activePharmacy?: PharmacyTenant | null;
  allPharmacies?: PharmacyTenant[];
  isSuperAdmin?: boolean;
}

export const DeliveryPricingSettings: React.FC<DeliveryPricingSettingsProps> = ({
  currentUser,
  activePharmacy,
  allPharmacies = [],
  isSuperAdmin = false,
}) => {
  const [selectedTarget, setSelectedTarget] = useState<string>(
    isSuperAdmin ? 'default' : activePharmacy?.id || currentUser.pharmacy_id || 'default'
  );

  const [config, setConfig] = useState<DeliveryPricingConfig>({
    base_fee_kes: 100,
    per_km_rate_kes: 25,
    minimum_fee_kes: 100,
    maximum_fee_kes: 1200,
    maximum_radius_km: 25,
    free_delivery_threshold_kes: 5000,
    is_enabled: true,
  });

  const [loading, setLoading] = useState<boolean>(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const pricingForm = useCreateForm<'base_fee_kes' | 'per_km_rate_kes' | 'maximum_radius_km'>();

  // Live test distance calculator
  const [testDistance, setTestDistance] = useState<number>(5.5);
  const [testSubtotal, setTestSubtotal] = useState<number>(1200);

  useEffect(() => {
    loadPricing();
  }, [selectedTarget, activePharmacy?.id]);

  const loadPricing = async () => {
    setLoading(true);
    setErrorMessage(null);
    pricingForm.clearAllErrors();
    try {
      const targetPhId = selectedTarget === 'default' ? undefined : selectedTarget;
      const res = await api.getDeliveryPricing(targetPhId);
      if (res.pricing) {
        setConfig(res.pricing);
      }
    } catch (err: any) {
      setErrorMessage(sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const ok = pricingForm.validateFields([
      {
        field: 'base_fee_kes',
        value: String(config.base_fee_kes ?? ''),
        required: true,
        custom: () =>
          Number.isFinite(config.base_fee_kes) && config.base_fee_kes >= 0
            ? null
            : 'Base delivery fee must be 0 or greater.',
      },
      {
        field: 'per_km_rate_kes',
        value: String(config.per_km_rate_kes ?? ''),
        required: true,
        custom: () =>
          Number.isFinite(config.per_km_rate_kes) && config.per_km_rate_kes >= 0
            ? null
            : 'Cost per kilometre must be 0 or greater.',
      },
      {
        field: 'maximum_radius_km',
        value: String(config.maximum_radius_km ?? ''),
        required: true,
        custom: () =>
          Number.isFinite(config.maximum_radius_km) &&
          config.maximum_radius_km >= 1 &&
          config.maximum_radius_km <= 100
            ? null
            : 'Maximum radius must be between 1 and 100 km.',
      },
    ]);
    if (!ok) return;

    await pricingForm.runSubmit(async () => {
      const res = await api.updateDeliveryPricing(selectedTarget, config, currentUser.name);
      setConfig(res.pricing);
      const msg =
        selectedTarget === 'default'
          ? 'Platform default delivery rates updated and propagated successfully.'
          : 'Facility delivery pricing engine updated successfully.';
      setStatusMessage(msg);
      emitAppToast(msg, 'success');
      setTimeout(() => setStatusMessage(null), 4000);
    });
  };

  // Live calculation preview
  const calculateTestFee = () => {
    if (!config.is_enabled) return { fee: 0, reason: 'Delivery disabled' };
    if (config.free_delivery_threshold_kes && testSubtotal >= config.free_delivery_threshold_kes) {
      return { fee: 0, reason: 'Free delivery threshold achieved' };
    }
    let fee = config.base_fee_kes + testDistance * config.per_km_rate_kes;
    if (config.minimum_fee_kes && fee < config.minimum_fee_kes) {
      fee = config.minimum_fee_kes;
    }
    if (config.maximum_fee_kes && fee > config.maximum_fee_kes) {
      fee = config.maximum_fee_kes;
    }
    return { fee: Math.round(fee / 10) * 10, reason: 'Calculated via engine formula' };
  };

  const testFeeResult = calculateTestFee();

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Automated Delivery Cost Engine &amp; Distance Pricing
              </h2>
              <p className="text-xs text-slate-500">
                Formula: <span className="font-mono font-semibold text-slate-800">Delivery Fee = Base Delivery Rate + (Chargeable Distance × Per-KM Rate)</span>
              </p>
            </div>
          </div>
        </div>

        {isSuperAdmin && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-medium">Scope:</span>
            <select
              value={selectedTarget}
              onChange={(e) => setSelectedTarget(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer focus:outline-none focus:ring-1 focus:ring-slate-900"
            >
              <option value="default">Global Platform Default (All Pharmacies)</option>
              {allPharmacies.map((ph) => (
                <option key={ph.id} value={ph.id}>
                  {ph.name} ({ph.county || 'Nairobi'})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {statusMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-xs flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}
      {errorMessage && (
        <FormBannerError message={errorMessage} />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Main Settings Form (7 cols) */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Delivery Pricing Configuration Parameters
              </h3>
              <p className="text-xs text-slate-500">
                Configure base fees, distance mileage charges, and delivery boundaries.
              </p>
            </div>

            {/* Availability Toggle */}
            <label className="flex items-center gap-2 cursor-pointer">
              <span className="text-xs font-semibold text-slate-700">Delivery Service:</span>
              <input
                type="checkbox"
                checked={config.is_enabled}
                onChange={(e) => setConfig({ ...config, is_enabled: e.target.checked })}
                className="w-4 h-4 text-emerald-600 rounded cursor-pointer"
              />
              <span className={`text-xs font-bold ${config.is_enabled ? 'text-emerald-700' : 'text-slate-400'}`}>
                {config.is_enabled ? 'ACTIVE' : 'DISABLED'}
              </span>
            </label>
          </div>

          <form ref={pricingForm.formRef} onSubmit={handleSave} noValidate className="space-y-4">
            <FormBannerError message={pricingForm.fieldErrors.form} />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Base Delivery Fee (KES) <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs font-mono text-slate-400">KES</span>
                  <input
                    name="base_fee_kes"
                    type="number"
                    min={0}
                    value={config.base_fee_kes}
                    onChange={(e) => {
                      pricingForm.clearFieldError('base_fee_kes');
                      setConfig({ ...config, base_fee_kes: Number(e.target.value) });
                    }}
                    className={getInputErrorClass(
                      pricingForm.fieldErrors.base_fee_kes,
                      'w-full pl-12 pr-3 py-2 border rounded-xl text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-1',
                      'border-slate-300 bg-white focus:ring-slate-900'
                    )}
                  />
                </div>
                <FormFieldError message={pricingForm.fieldErrors.base_fee_kes} />
                <p className="text-[10px] text-slate-400 mt-0.5">Fixed initial dispatch charge</p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Cost per Kilometre (KES/km) <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs font-mono text-slate-400">KES</span>
                  <input
                    name="per_km_rate_kes"
                    type="number"
                    min={0}
                    value={config.per_km_rate_kes}
                    onChange={(e) => {
                      pricingForm.clearFieldError('per_km_rate_kes');
                      setConfig({ ...config, per_km_rate_kes: Number(e.target.value) });
                    }}
                    className={getInputErrorClass(
                      pricingForm.fieldErrors.per_km_rate_kes,
                      'w-full pl-12 pr-3 py-2 border rounded-xl text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-1',
                      'border-slate-300 bg-white focus:ring-slate-900'
                    )}
                  />
                </div>
                <FormFieldError message={pricingForm.fieldErrors.per_km_rate_kes} />
                <p className="text-[10px] text-slate-400 mt-0.5">Multiplier applied per chargeable km</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Minimum Delivery Fee (KES)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs font-mono text-slate-400">KES</span>
                  <input
                    type="number"
                    min={0}
                    value={config.minimum_fee_kes}
                    onChange={(e) => setConfig({ ...config, minimum_fee_kes: Number(e.target.value) })}
                    className="w-full pl-12 pr-3 py-2 border border-slate-300 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
                <p className="text-[10px] text-slate-400 mt-0.5">Floor price (even for short distances)</p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Maximum Delivery Fee Cap (KES)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs font-mono text-slate-400">KES</span>
                  <input
                    type="number"
                    min={0}
                    value={config.maximum_fee_kes || ''}
                    onChange={(e) => setConfig({ ...config, maximum_fee_kes: Number(e.target.value) || undefined })}
                    placeholder="e.g. 1200"
                    className="w-full pl-12 pr-3 py-2 border border-slate-300 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
                <p className="text-[10px] text-slate-400 mt-0.5">Ceiling price protection for customers</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Maximum Delivery Radius (KM)
                </label>
                <div className="relative">
                  <input
                    name="maximum_radius_km"
                    type="number"
                    min={1}
                    max={100}
                    value={config.maximum_radius_km}
                    onChange={(e) => {
                      pricingForm.clearFieldError('maximum_radius_km');
                      setConfig({ ...config, maximum_radius_km: Number(e.target.value) });
                    }}
                    className={getInputErrorClass(
                      pricingForm.fieldErrors.maximum_radius_km,
                      'w-full px-3 py-2 border rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-1',
                      'border-slate-300 bg-white focus:ring-slate-900'
                    )}
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-slate-400">KM</span>
                </div>
                <FormFieldError message={pricingForm.fieldErrors.maximum_radius_km} />
                <p className="text-[10px] text-slate-400 mt-0.5">Deliveries beyond this require special arrangement</p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Free Delivery Threshold (KES) (Optional)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs font-mono text-slate-400">KES</span>
                  <input
                    type="number"
                    min={0}
                    value={config.free_delivery_threshold_kes || ''}
                    onChange={(e) => setConfig({ ...config, free_delivery_threshold_kes: Number(e.target.value) || undefined })}
                    placeholder="e.g. 5000"
                    className="w-full pl-12 pr-3 py-2 border border-slate-300 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
                <p className="text-[10px] text-slate-400 mt-0.5">Orders above this subtotal qualify for 0 KES delivery</p>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Last updated:{' '}
                {config.updated_at ? new Date(config.updated_at).toLocaleString() : 'System default'}
              </span>

              <FormSubmitButton
                isSubmitting={pricingForm.isSubmitting}
                isSlow={pricingForm.isSlow}
                disabled={loading}
                label="Save Pricing Parameters"
                loadingLabel="Saving..."
                icon={<Save className="w-4 h-4" />}
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs shadow-sm"
              />
            </div>
          </form>
        </div>

        {/* Live Simulator & Policy Notice (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Live Simulator Box */}
          <div className="bg-slate-900 text-white rounded-2xl p-5 space-y-4 shadow-xl border border-slate-800">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <div className="flex items-center gap-2">
                <Calculator className="w-4 h-4 text-emerald-400" />
                <h4 className="font-bold text-sm">Interactive Fee Engine Simulator</h4>
              </div>
              <span className="text-[10px] font-mono bg-emerald-950 text-emerald-300 border border-emerald-800 px-2 py-0.5 rounded-full">
                LIVE PREVIEW
              </span>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              Test how patient locations calculate delivery charges before finalizing settings.
            </p>

            <div className="space-y-3">
              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Simulated Road Distance:</span>
                  <span className="font-mono font-bold text-white">{testDistance} KM</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={30}
                  step={0.5}
                  value={testDistance}
                  onChange={(e) => setTestDistance(Number(e.target.value))}
                  className="w-full accent-emerald-500 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Simulated Medicine Subtotal:</span>
                  <span className="font-mono font-bold text-white">KES {testSubtotal.toLocaleString()}</span>
                </div>
                <input
                  type="range"
                  min={200}
                  max={8000}
                  step={100}
                  value={testSubtotal}
                  onChange={(e) => setTestSubtotal(Number(e.target.value))}
                  className="w-full accent-emerald-500 cursor-pointer"
                />
              </div>
            </div>

            {/* Calculated Output Box */}
            <div className="bg-black/40 rounded-xl p-4 border border-slate-800 space-y-2">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Engine Calculation Output
              </div>
              <div className="flex justify-between items-center">
                <span className="text-xs text-slate-300">Customer Delivery Charge:</span>
                <span className="text-xl font-mono font-extrabold text-emerald-400">
                  KES {testFeeResult.fee.toLocaleString()}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                {config.base_fee_kes} Base + ({testDistance} km × {config.per_km_rate_kes}/km) = KES {testFeeResult.fee}
              </div>
              <div className="text-[10px] text-slate-500 italic">
                Note: When customer selects Pharmacy Collection, delivery charge is automatically 0 KES.
              </div>
            </div>
          </div>

          {/* Compliance & Fair Pricing Policy Notice */}
          <div className="bg-slate-50 rounded-2xl p-5 border border-slate-200 text-xs text-slate-600 space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Affordable Telehealth &amp; Distance Rules</span>
            </div>
            <ul className="space-y-1.5 list-disc pl-4 text-[11px] text-slate-600">
              <li>
                <strong>Road vs Straight-line:</strong> Distance calculation factors Kenyan road connectivity rather than aerial displacement.
              </li>
              <li>
                <strong>Price Transparency:</strong> In the customer itemised quotation, delivery fees are presented as a separate line item to ensure patients know exactly what is paid to the rider.
              </li>
              <li>
                <strong>Zero Collection Charge:</strong> Self-pickup at the licensed premises carries 0 KES delivery charges under all circumstances.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
