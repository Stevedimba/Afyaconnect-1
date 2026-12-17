import React, { useState, useEffect } from 'react';
import {
  Pill,
  X,
  CheckCircle2,
} from 'lucide-react';
import { InventoryItem, InventoryItemType, InventoryDosageForm, InventoryCategory } from '../../types';
import { api } from '../../services/api';
import {
  useCreateForm,
  emitAppToast,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface AddMedicineModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (newItem: InventoryItem) => void;
}

const CATEGORIES: InventoryCategory[] = [
  'Cardiovascular',
  'Endocrine',
  'Respiratory',
  'Anti-Infective',
  'Analgesic',
  'Renal',
  'Vitamins & Minerals',
  'Herbal & Botanical',
  'Joint & Bone Health',
  'Immunity & Antioxidants',
  'Digestive & Probiotics',
  'Nutritional & Protein',
  'Other',
];

const DOSAGE_FORMS: InventoryDosageForm[] = [
  'Tablet',
  'Capsule',
  'Softgel',
  'Syrup',
  'Liquid',
  'Inhaler',
  'Injection',
  'Cream',
  'Suspension',
  'Powder',
  'Effervescent Tablet',
];

type MedicineField =
  | 'brand_name'
  | 'generic_name'
  | 'current_stock'
  | 'reorder_level'
  | 'unit_price_kes'
  | 'batch_number'
  | 'expiry_date';

export const AddMedicineModal: React.FC<AddMedicineModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [activeStep, setActiveStep] = useState<1 | 2 | 3>(1);
  const [itemType, setItemType] = useState<InventoryItemType>('medication');
  const [brandName, setBrandName] = useState('');
  const [genericName, setGenericName] = useState('');
  const [dosageForm, setDosageForm] = useState<InventoryDosageForm>('Tablet');
  const [strength, setStrength] = useState('');
  const [category, setCategory] = useState<InventoryCategory>('Cardiovascular');

  const [currentStock, setCurrentStock] = useState<string>('50');
  const [reorderLevel, setReorderLevel] = useState<string>('10');
  const [unitPriceKes, setUnitPriceKes] = useState<number>(45);
  const [purchaseCostKes, setPurchaseCostKes] = useState<string>('');
  const [supplierName, setSupplierName] = useState<string>('');
  const [isOpeningBalance, setIsOpeningBalance] = useState<boolean>(false);
  const [isEssentialMedicine, setIsEssentialMedicine] = useState<boolean>(false);

  const [batchNumber, setBatchNumber] = useState(`BATCH-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`);
  const [expiryDate, setExpiryDate] = useState(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() + 2);
    return d.toISOString().split('T')[0];
  });
  const [storageCondition, setStorageCondition] = useState('Store below 25°C in dry place');
  const [isPrescriptionRequired, setIsPrescriptionRequired] = useState(true);

  const form = useCreateForm<MedicineField>({
    identifierLabel: 'Batch Number',
  });

  const generateFreshBatchNumber = () =>
    `BATCH-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;

  const getDefaultExpiryDate = () => {
    const d = new Date();
    d.setFullYear(d.getFullYear() + 2);
    return d.toISOString().split('T')[0];
  };

  const resetForm = () => {
    setActiveStep(1);
    setItemType('medication');
    setBrandName('');
    setGenericName('');
    setDosageForm('Tablet');
    setStrength('');
    setCategory('Cardiovascular');
    setCurrentStock('50');
    setReorderLevel('10');
    setUnitPriceKes(45);
    setPurchaseCostKes('');
    setSupplierName('');
    setIsOpeningBalance(false);
    setIsEssentialMedicine(false);
    setBatchNumber(generateFreshBatchNumber());
    setExpiryDate(getDefaultExpiryDate());
    setStorageCondition('Store below 25°C in dry place');
    setIsPrescriptionRequired(true);
    form.resetFormState();
  };

  useEffect(() => {
    if (isOpen) {
      form.resetFormState();
    }
  }, [isOpen, form.resetFormState]);

  if (!isOpen) return null;

  const handleCloseModal = () => {
    if (form.isSubmitting) return;
    resetForm();
    onClose();
  };

  const handleNextOrSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.isSubmitting) return;

    if (activeStep === 1) {
      const valid = form.validateFields([
        { field: 'brand_name', value: brandName, required: true },
        { field: 'generic_name', value: genericName, required: true },
      ]);
      if (!valid) return;
      setActiveStep(2);
      return;
    }

    if (activeStep === 2) {
      const valid = form.validateFields([
        {
          field: 'current_stock',
          value: currentStock,
          required: true,
          custom: (v) => {
            const parsed = Number(v);
            return Number.isNaN(parsed) || parsed < 0 ? 'Stock quantity cannot be negative.' : null;
          },
        },
        {
          field: 'reorder_level',
          value: reorderLevel,
          required: true,
          custom: (v) => {
            const parsed = Number(v);
            return Number.isNaN(parsed) || parsed < 1 ? 'Low-stock alert level must be at least 1.' : null;
          },
        },
        {
          field: 'unit_price_kes',
          value: unitPriceKes,
          custom: (v) => (!v || Number(v) <= 0 ? 'Unit selling price must be greater than zero.' : null),
        },
      ]);
      if (!valid) return;
      setActiveStep(3);
      return;
    }

    // Step 3: Final submission
    const valid = form.validateFields([
      { field: 'batch_number', value: batchNumber, required: true },
      { field: 'expiry_date', value: expiryDate, required: true },
    ]);
    if (!valid) return;

    const finalStock = Math.max(0, Math.floor(Number(currentStock === '' ? 0 : currentStock) || 0));
    const parsedThreshold = Math.floor(Number(reorderLevel));
    const finalThreshold = Number.isFinite(parsedThreshold) && parsedThreshold > 0 ? parsedThreshold : 10;

    await form.runSubmit(async () => {
      const payload: Partial<InventoryItem> = {
        item_type: itemType,
        brand_name: brandName.trim(),
        generic_name: genericName.trim(),
        dosage_form: dosageForm,
        strength: strength.trim() || 'Standard Dose',
        category,
        current_stock: finalStock,
        reorder_level: finalThreshold,
        unit_price_kes: Number(unitPriceKes),
        purchase_cost_kes: purchaseCostKes.trim() !== '' ? Number(purchaseCostKes) : undefined,
        supplier_name: supplierName.trim() || undefined,
        is_opening_balance: isOpeningBalance,
        is_essential_or_emergency: isEssentialMedicine,
        batch_number: batchNumber.trim(),
        expiry_date: expiryDate,
        storage_condition: storageCondition.trim(),
        serving_size: dosageForm === 'Tablet' ? '1 tablet daily' : 'As directed by clinician',
        dietary_flags: [],
        is_prescription_required: itemType === 'medication' ? isPrescriptionRequired : false,
      };

      const newItem = await api.addInventoryItem(payload);
      emitAppToast(`Medicine ${newItem.brand_name} added to inventory successfully`, 'success');
      await Promise.resolve(onSuccess(newItem));
      resetForm();
      onClose();
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white w-full shadow-2xl border border-slate-200 flex flex-col animate-in fade-in zoom-in-95 duration-150 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
              <Pill className="w-5 h-5 text-emerald-700" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Add Medicine or Product</h2>
              <p className="text-xs text-slate-500">Step {activeStep} of 3 • Plain-English Dispensary Entry</p>
            </div>
          </div>
          <button
            type="button"
            disabled={form.isSubmitting}
            onClick={handleCloseModal}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200/50 cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="grid grid-cols-3 border-b border-slate-200 text-xs font-semibold">
          <button
            type="button"
            disabled={form.isSubmitting}
            onClick={() => setActiveStep(1)}
            className={`py-2.5 px-3 text-center transition-colors cursor-pointer border-b-2 ${
              activeStep === 1
                ? 'border-emerald-600 text-emerald-700 bg-emerald-50/40'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            1. Medicine Info
          </button>
          <button
            type="button"
            disabled={form.isSubmitting}
            onClick={() => brandName.trim() && genericName.trim() && setActiveStep(2)}
            className={`py-2.5 px-3 text-center transition-colors cursor-pointer border-b-2 ${
              activeStep === 2
                ? 'border-emerald-600 text-emerald-700 bg-emerald-50/40'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            2. Stock & Price
          </button>
          <button
            type="button"
            disabled={form.isSubmitting}
            onClick={() => brandName.trim() && genericName.trim() && setActiveStep(3)}
            className={`py-2.5 px-3 text-center transition-colors cursor-pointer border-b-2 ${
              activeStep === 3
                ? 'border-emerald-600 text-emerald-700 bg-emerald-50/40'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            3. Batch & Expiry
          </button>
        </div>

        {/* Form Body */}
        <form ref={form.formRef} onSubmit={handleNextOrSubmit} noValidate className="p-5 space-y-4 text-xs flex-1">
          <FormBannerError message={form.fieldErrors.form} />

          {/* STEP 1: Basic Medicine Information */}
          {activeStep === 1 && (
            <div className="space-y-4">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Product Classification</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setItemType('medication');
                      setIsPrescriptionRequired(true);
                    }}
                    className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                      itemType === 'medication'
                        ? 'border-emerald-500 bg-emerald-50/50 text-emerald-950 font-bold'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                    }`}
                  >
                    <div className="font-semibold text-xs">Prescription or OTC Medicine</div>
                    <div className="text-[10px] text-slate-500">Antibiotics, antihypertensives, analgesics</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setItemType('supplement');
                      setIsPrescriptionRequired(false);
                    }}
                    className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                      itemType === 'supplement'
                        ? 'border-emerald-500 bg-emerald-50/50 text-emerald-950 font-bold'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                    }`}
                  >
                    <div className="font-semibold text-xs">Wellness or Supplement</div>
                    <div className="text-[10px] text-slate-500">Vitamins, minerals, herbal extracts</div>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Brand Name <span className="text-rose-500">*</span>
                </label>
                <input
                  name="brand_name"
                  type="text"
                  placeholder="e.g. Co-Diovan, Amoxil, Glucophage"
                  value={brandName}
                  onChange={(e) => {
                    setBrandName(e.target.value);
                    form.clearFieldError('brand_name');
                  }}
                  className={getInputErrorClass(
                    form.fieldErrors.brand_name,
                    'w-full px-3 py-2 border rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 font-medium'
                  )}
                />
                <FormFieldError message={form.fieldErrors.brand_name} />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Generic Name / Active Ingredient <span className="text-rose-500">*</span>
                </label>
                <input
                  name="generic_name"
                  type="text"
                  placeholder="e.g. Valsartan + Hydrochlorothiazide, Amoxicillin"
                  value={genericName}
                  onChange={(e) => {
                    setGenericName(e.target.value);
                    form.clearFieldError('generic_name');
                  }}
                  className={getInputErrorClass(
                    form.fieldErrors.generic_name,
                    'w-full px-3 py-2 border rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500'
                  )}
                />
                <FormFieldError message={form.fieldErrors.generic_name} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as InventoryCategory)}
                    className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Dosage Form</label>
                  <select
                    value={dosageForm}
                    onChange={(e) => setDosageForm(e.target.value as InventoryDosageForm)}
                    className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  >
                    {DOSAGE_FORMS.map((formItem) => (
                      <option key={formItem} value={formItem}>
                        {formItem}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Strength</label>
                  <input
                    type="text"
                    placeholder="e.g. 500mg, 160/12.5mg"
                    value={strength}
                    onChange={(e) => setStrength(e.target.value)}
                    className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Stock & Price */}
          {activeStep === 2 && (
            <div className="space-y-4">
              <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-200 text-xs">
                <span className="font-semibold text-emerald-950">Medicine Selected:</span>{' '}
                <span className="text-emerald-800 font-mono font-bold">{brandName}</span> ({genericName})
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Opening Stock Quantity <span className="text-rose-500">*</span>
                  </label>
                  <input
                    name="current_stock"
                    type="number"
                    min="0"
                    value={currentStock}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === '') {
                        setCurrentStock('');
                      } else {
                        const parsed = parseInt(raw, 10);
                        setCurrentStock(Number.isNaN(parsed) ? '' : String(Math.max(0, parsed)));
                      }
                      form.clearFieldError('current_stock');
                    }}
                    className={getInputErrorClass(
                      form.fieldErrors.current_stock,
                      'w-full px-3 py-2 border rounded-lg text-xs font-mono font-bold text-slate-900 focus:outline-none'
                    )}
                  />
                  <FormFieldError message={form.fieldErrors.current_stock} />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Status preview:{' '}
                    {(() => {
                      const s = Number(currentStock === '' ? 0 : currentStock) || 0;
                      const t = Number(reorderLevel) > 0 ? Number(reorderLevel) : 10;
                      if (s <= 0) return <strong className="text-rose-700">out_of_stock</strong>;
                      if (s <= t) return <strong className="text-amber-700">low_stock</strong>;
                      return <strong className="text-emerald-700">in_stock</strong>;
                    })()}
                  </p>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Low-Stock Alert Level <span className="text-rose-500">*</span>
                  </label>
                  <input
                    name="reorder_level"
                    type="number"
                    min="1"
                    value={reorderLevel}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === '') {
                        setReorderLevel('');
                      } else {
                        const parsed = parseInt(raw, 10);
                        setReorderLevel(Number.isNaN(parsed) ? '' : String(Math.max(1, parsed)));
                      }
                      form.clearFieldError('reorder_level');
                    }}
                    className={getInputErrorClass(
                      form.fieldErrors.reorder_level,
                      'w-full px-3 py-2 border rounded-lg text-xs font-mono text-slate-900 focus:outline-none'
                    )}
                  />
                  <FormFieldError message={form.fieldErrors.reorder_level} />
                  <p className="text-[10px] text-slate-400 mt-1">Defaults to 10 units if left blank.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Unit Selling Price (KES) <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-xs font-bold text-slate-400">KES</span>
                    <input
                      name="unit_price_kes"
                      type="number"
                      step="0.5"
                      min="1"
                      value={unitPriceKes}
                      onChange={(e) => {
                        setUnitPriceKes(Math.max(0.5, parseFloat(e.target.value) || 0));
                        form.clearFieldError('unit_price_kes');
                      }}
                      className={getInputErrorClass(
                        form.fieldErrors.unit_price_kes,
                        'w-full pl-12 pr-3 py-2 border rounded-lg text-xs font-mono font-bold text-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20'
                      )}
                    />
                  </div>
                  <FormFieldError message={form.fieldErrors.unit_price_kes} />
                  <p className="text-[10px] text-slate-400 mt-1">Counter retail price charged at Point of Sale (POS).</p>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Purchase Cost per Unit (KES)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-xs font-bold text-slate-400">KES</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      placeholder="Optional cost price"
                      value={purchaseCostKes}
                      onChange={(e) => setPurchaseCostKes(e.target.value)}
                      className="w-full pl-12 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">Used for Stock Intelligence working capital valuation.</p>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Supplier / Wholesaler</label>
                <input
                  type="text"
                  placeholder="e.g. Phillips Pharmaceuticals, Surgipharm"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900"
                />
              </div>
            </div>
          )}

          {/* STEP 3: Batch & Expiry */}
          {activeStep === 3 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Batch / Lot Number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    name="batch_number"
                    type="text"
                    value={batchNumber}
                    onChange={(e) => {
                      setBatchNumber(e.target.value);
                      form.clearFieldError('batch_number');
                    }}
                    placeholder="e.g. BATCH-2026-004"
                    className={getInputErrorClass(
                      form.fieldErrors.batch_number,
                      'w-full px-3 py-2 border rounded-lg text-xs font-mono text-slate-900 focus:outline-none'
                    )}
                  />
                  <FormFieldError message={form.fieldErrors.batch_number} />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Expiry Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    name="expiry_date"
                    type="date"
                    value={expiryDate}
                    onChange={(e) => {
                      setExpiryDate(e.target.value);
                      form.clearFieldError('expiry_date');
                    }}
                    className={getInputErrorClass(
                      form.fieldErrors.expiry_date,
                      'w-full px-3 py-2 border rounded-lg text-xs font-mono text-slate-900 focus:outline-none'
                    )}
                  />
                  <FormFieldError message={form.fieldErrors.expiry_date} />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Storage Instructions</label>
                <input
                  type="text"
                  value={storageCondition}
                  onChange={(e) => setStorageCondition(e.target.value)}
                  placeholder="e.g. Store below 25°C in dry place, Protect from light"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-800"
                />
              </div>

              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-900 text-xs">Prescription Required (POM)</div>
                  <div className="text-[10px] text-slate-500">
                    Require doctor prescription verification before dispensing
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPrescriptionRequired}
                    onChange={(e) => setIsPrescriptionRequired(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isEssentialMedicine}
                    onChange={(e) => setIsEssentialMedicine(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded text-emerald-600"
                  />
                  <div>
                    <div className="font-semibold text-slate-900 text-xs">Essential / Emergency Medicine</div>
                    <div className="text-[10px] text-slate-500">
                      Exempted from slow-moving penalties in Financial Health Score
                    </div>
                  </div>
                </label>

                <label className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isOpeningBalance}
                    onChange={(e) => setIsOpeningBalance(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded text-emerald-600"
                  />
                  <div>
                    <div className="font-semibold text-slate-900 text-xs">Opening Balance Migration</div>
                    <div className="text-[10px] text-slate-500">
                      Existing shelf stock carried over before today
                    </div>
                  </div>
                </label>
              </div>
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-200">
            {activeStep > 1 ? (
              <button
                type="button"
                disabled={form.isSubmitting}
                onClick={() => setActiveStep((prev) => (prev - 1) as 1 | 2 | 3)}
                className="px-3.5 py-1.5 border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-lg font-medium cursor-pointer disabled:opacity-50"
              >
                Back
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={form.isSubmitting}
                onClick={handleCloseModal}
                className="px-3.5 py-1.5 border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-lg font-medium cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              {activeStep < 3 ? (
                <button
                  type="submit"
                  disabled={form.isSubmitting}
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold shadow-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  <span>Continue</span>
                </button>
              ) : (
                <FormSubmitButton
                  isSubmitting={form.isSubmitting}
                  isSlow={form.isSlow}
                  label="Save Medicine to Stock"
                  loadingLabel="Saving..."
                  icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold shadow-xs text-xs"
                />
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
