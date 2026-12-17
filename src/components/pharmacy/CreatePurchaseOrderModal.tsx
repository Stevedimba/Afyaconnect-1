import React, { useState, useEffect, useId } from 'react';
import {
  X,
  ShoppingCart,
  Plus,
  Trash2,
  Building2,
  Calendar,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Truck,
  Pill,
  ShieldCheck,
  FileText,
  DollarSign,
  Search,
} from 'lucide-react';
import { InventoryItem, PharmacyTenant } from '../../types';
import {
  PurchaseOrder,
  PurchaseOrderItem,
  PurchaseOrderStatus,
  PurchaseOrderUrgency,
  PharmaceuticalSupplier,
} from '../../types/purchaseOrder';
import { VERIFIED_KENYAN_SUPPLIERS } from '../../data/purchaseOrderStore';
import { api } from '../../services/api';
import { useCreateForm, emitAppToast } from '../../hooks/useCreateForm';
import { FormBannerError, FormFieldError, FormSubmitButton, getInputErrorClass } from '../common/FormError';

interface CreatePurchaseOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  inventory: InventoryItem[];
  activePharmacy?: PharmacyTenant | null;
  currentUserName?: string;
  currentUserRole?: string;
  onOrderCreated: (order: PurchaseOrder) => void;
  initialSupplierCode?: string;
}

export const CreatePurchaseOrderModal: React.FC<CreatePurchaseOrderModalProps> = ({
  isOpen,
  onClose,
  inventory = [],
  activePharmacy,
  currentUserName = '',
  currentUserRole = 'admin',
  onOrderCreated,
  initialSupplierCode,
}) => {
  const formId = useId();

  // Find initial supplier
  const defaultSupplier =
    VERIFIED_KENYAN_SUPPLIERS.find((s) => s.code === initialSupplierCode) ||
    VERIFIED_KENYAN_SUPPLIERS[0];

  const [selectedSupplierId, setSelectedSupplierId] = useState<string>(defaultSupplier.id);
  const [isCustomSupplier, setIsCustomSupplier] = useState(false);
  const [customSupplierName, setCustomSupplierName] = useState('');
  const [customSupplierPhone, setCustomSupplierPhone] = useState('+254 7');
  const [customSupplierEmail, setCustomSupplierEmail] = useState('');

  useEffect(() => {
    if (isOpen) {
      if (initialSupplierCode) {
        const found = VERIFIED_KENYAN_SUPPLIERS.find((s) => s.code === initialSupplierCode);
        if (found) {
          setSelectedSupplierId(found.id);
          setIsCustomSupplier(false);
          setPaymentTerms(found.paymentTerms);
        }
      }
    }
  }, [isOpen, initialSupplierCode]);

  // PO Metadata
  const [poNumber] = useState(() => `PO-2026-${Math.floor(885 + Math.random() * 50)}`);
  const [urgency, setUrgency] = useState<PurchaseOrderUrgency>('Routine');
  const [paymentTerms, setPaymentTerms] = useState<string>(defaultSupplier.paymentTerms || '30 Days Net');
  const [destinationBranch, setDestinationBranch] = useState<string>('Main Dispensary & Store');
  const [requisitionNotes, setRequisitionNotes] = useState<string>('');

  // Expected Delivery
  const [expectedDate, setExpectedDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return d.toISOString().split('T')[0];
  });

  // Items in Requisition
  const [items, setItems] = useState<PurchaseOrderItem[]>([]);

  // Inventory Quick Picker
  const [inventorySearch, setInventorySearch] = useState('');
  const [showInventoryPicker, setShowInventoryPicker] = useState(false);

  // New manual item inputs
  const [newItemName, setNewItemName] = useState('');
  const [newItemPackSize, setNewItemPackSize] = useState('Pack of 100 tablets');
  const [newItemQuantity, setNewItemQuantity] = useState<number>(10);
  const [newItemUnitCost, setNewItemUnitCost] = useState<number>(500);

  const poForm = useCreateForm<'customSupplierName' | 'customSupplierPhone' | 'customSupplierEmail' | 'expectedDate' | 'newItemName'>();

  useEffect(() => {
    if (isOpen) {
      poForm.resetFormState();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const currentSupplier =
    VERIFIED_KENYAN_SUPPLIERS.find((s) => s.id === selectedSupplierId) || VERIFIED_KENYAN_SUPPLIERS[0];

  const handleSupplierChange = (supId: string) => {
    if (supId === 'custom') {
      setIsCustomSupplier(true);
      return;
    }
    setIsCustomSupplier(false);
    setSelectedSupplierId(supId);
    const sup = VERIFIED_KENYAN_SUPPLIERS.find((s) => s.id === supId);
    if (sup) {
      setPaymentTerms(sup.paymentTerms);
      // Adjust expected delivery date based on lead time
      const d = new Date();
      if (sup.leadTime.includes('48')) {
        d.setDate(d.getDate() + 2);
      } else if (sup.leadTime.includes('3–5')) {
        d.setDate(d.getDate() + 4);
      } else {
        d.setDate(d.getDate() + 1);
      }
      setExpectedDate(d.toISOString().split('T')[0]);
    }
  };

  const handleAddItemFromInventory = (inv: InventoryItem) => {
    // Estimate realistic wholesale cost: ~75% of unit retail price or baseline
    const estimatedWholesale = Math.round((inv.unit_price_kes || 500) * 0.75);
    const orderQty = Math.max(inv.reorder_level * 2 - inv.current_stock, 20);

    const newItem: PurchaseOrderItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).substring(7)}`,
      inventory_id: inv.id,
      item_name: `${inv.brand_name || inv.name} ${inv.strength || ''}`,
      generic_name: inv.generic_name,
      dosage_form: inv.dosage_form || 'Tablet',
      strength: inv.strength,
      pack_size: `Pack of 100 ${inv.dosage_form || 'units'}`,
      quantity: orderQty,
      unit_cost_kes: estimatedWholesale,
      subtotal_kes: orderQty * estimatedWholesale,
      notes: `Restock for batch reorder level (${inv.current_stock} currently in stock)`,
    };

    setItems((prev) => [...prev, newItem]);
    setShowInventoryPicker(false);
    setInventorySearch('');
  };

  const handleAddManualItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim()) {
      poForm.setFieldError('newItemName', 'This field is required');
      poForm.focusField('newItemName');
      return;
    }

    const qty = Math.max(1, Number(newItemQuantity) || 1);
    const cost = Math.max(1, Number(newItemUnitCost) || 0);

    const newItem: PurchaseOrderItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).substring(7)}`,
      item_name: newItemName.trim(),
      pack_size: newItemPackSize || 'Pack of 100 tablets',
      quantity: qty,
      unit_cost_kes: cost,
      subtotal_kes: qty * cost,
    };

    setItems((prev) => [...prev, newItem]);
    setNewItemName('');
    setNewItemQuantity(10);
    setNewItemUnitCost(500);
    poForm.clearFieldError('newItemName');
  };

  const handleUpdateItemQuantity = (index: number, newQty: number) => {
    if (newQty < 1) return;
    setItems((prev) => {
      const copy = [...prev];
      copy[index] = {
        ...copy[index],
        quantity: newQty,
        subtotal_kes: newQty * copy[index].unit_cost_kes,
      };
      return copy;
    });
  };

  const handleUpdateItemCost = (index: number, newCost: number) => {
    if (newCost < 0) return;
    setItems((prev) => {
      const copy = [...prev];
      copy[index] = {
        ...copy[index],
        unit_cost_kes: newCost,
        subtotal_kes: copy[index].quantity * newCost,
      };
      return copy;
    });
  };

  const handleRemoveItem = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const totalAmountKes = items.reduce((sum, item) => sum + item.subtotal_kes, 0);

  const handleSubmitRequisition = async (asDraft: boolean = false) => {
    const isValid = poForm.validateFields([
      ...(isCustomSupplier
        ? [
            { field: 'customSupplierName' as const, value: customSupplierName, required: true },
            { field: 'customSupplierPhone' as const, value: customSupplierPhone === '+254 7' ? '' : customSupplierPhone, type: 'phone' as const },
            { field: 'customSupplierEmail' as const, value: customSupplierEmail, type: 'email' as const },
          ]
        : []),
      { field: 'expectedDate' as const, value: expectedDate, required: true },
    ]);
    if (!isValid) return;

    if (items.length === 0) {
      const msg = 'Please add at least one medicine or pharmaceutical product to this requisition.';
      poForm.setFieldError('form', msg);
      emitAppToast(msg, 'error');
      return;
    }

    if (!activePharmacy?.id) {
      const msg = 'No active pharmacy selected. Please reload your workspace and try again.';
      poForm.setFieldError('form', msg);
      emitAppToast(msg, 'error');
      return;
    }

    const finalSupplierName = isCustomSupplier ? customSupplierName : currentSupplier.name;
    const finalSupplierCode = isCustomSupplier ? 'SUP-CUSTOM' : currentSupplier.code;
    const finalSupplierPhone = isCustomSupplier ? customSupplierPhone : currentSupplier.phone;
    const finalSupplierEmail = isCustomSupplier ? customSupplierEmail : currentSupplier.email;

    const payload: Partial<PurchaseOrder> = {
      po_number: poNumber,
      pharmacy_id: activePharmacy.id,
      supplier_id: isCustomSupplier ? 'custom' : currentSupplier.id,
      supplier_name: finalSupplierName,
      supplier_code: finalSupplierCode,
      supplier_phone: finalSupplierPhone,
      supplier_email: finalSupplierEmail,
      supplier_lead_time: isCustomSupplier ? '24–48 hours' : currentSupplier.leadTime,
      requisition_date: new Date().toISOString().split('T')[0],
      expected_delivery_date: expectedDate,
      destination_branch: destinationBranch,
      urgency,
      payment_terms: paymentTerms,
      status: asDraft ? 'Draft' : 'PO Approved',
      items,
      total_amount_kes: totalAmountKes,
      requisition_notes: requisitionNotes,
      requested_by_name: currentUserName || 'Authorized Staff',
      requested_by_role: currentUserRole,
      approved_by_name: asDraft ? undefined : `${currentUserName || 'Authorized Staff'} (${currentUserRole})`,
      approved_at: asDraft ? undefined : new Date().toISOString(),
    };

    await poForm.runSubmit(async () => {
      const savedPO = await api.createPurchaseOrder(payload);
      onOrderCreated(savedPO);
      setItems([]);
      setRequisitionNotes('');
      poForm.resetFormState();
      emitAppToast(`Purchase Order ${poNumber} ${asDraft ? 'saved' : 'created'} successfully`, 'success');
      onClose();
    });
  };

  const filteredInventory = inventory.filter((inv) => {
    if (!inventorySearch.trim()) return true;
    const q = inventorySearch.toLowerCase();
    return (
      inv.brand_name?.toLowerCase().includes(q) ||
      inv.generic_name?.toLowerCase().includes(q) ||
      inv.category?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white shadow-2xl w-full my-auto border border-slate-200 flex flex-col rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-4xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/20">
              <ShoppingCart className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold">New Purchase Order Requisition</h2>
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold">
                  {poNumber}
                </span>
              </div>
              <p className="text-xs text-slate-300">
                Official pharmaceutical requisition{activePharmacy?.name ? ` for ${activePharmacy.name}` : ''}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1 text-slate-800 text-xs">
          <FormBannerError message={poForm.fieldErrors.form} />

          {/* Supplier & Logistics Row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
            {/* Supplier Selector */}
            <div className="space-y-1">
              <label className="block font-bold text-slate-700">
                Select Pharmaceutical Supplier <span className="text-rose-500">*</span>
              </label>
              <select
                value={isCustomSupplier ? 'custom' : selectedSupplierId}
                onChange={(e) => handleSupplierChange(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-medium focus:ring-1 focus:ring-emerald-500"
              >
                {VERIFIED_KENYAN_SUPPLIERS.map((sup) => (
                  <option key={sup.id} value={sup.id}>
                    {sup.name} ({sup.code}) - {sup.leadTime}
                  </option>
                ))}
                <option value="custom">+ Other / Custom Wholesaler...</option>
              </select>

              {!isCustomSupplier && (
                <div className="text-[10px] text-slate-500 space-y-0.5 pt-1">
                  <div>
                    <span className="font-semibold text-slate-700">PPB License:</span> {currentSupplier.ppbLicense}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-700">Contact:</span> {currentSupplier.phone} · {currentSupplier.email}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-700">Lead time:</span> {currentSupplier.leadTime}
                  </div>
                </div>
              )}

              {isCustomSupplier && (
                <div className="space-y-2 pt-2">
                  <div>
                    <input
                      type="text"
                      name="customSupplierName"
                      placeholder="Wholesaler / Supplier Name"
                      value={customSupplierName}
                      onChange={(e) => {
                        setCustomSupplierName(e.target.value);
                        poForm.clearFieldError('customSupplierName');
                      }}
                      className={getInputErrorClass(
                        poForm.fieldErrors.customSupplierName,
                        'w-full px-2.5 py-1.5 border rounded-md text-xs focus:outline-none',
                        'border-slate-300 bg-white'
                      )}
                    />
                    <FormFieldError message={poForm.fieldErrors.customSupplierName} />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <input
                        type="text"
                        name="customSupplierPhone"
                        placeholder="+254 7..."
                        value={customSupplierPhone}
                        onChange={(e) => {
                          setCustomSupplierPhone(e.target.value);
                          poForm.clearFieldError('customSupplierPhone');
                        }}
                        className={getInputErrorClass(
                          poForm.fieldErrors.customSupplierPhone,
                          'w-full px-2.5 py-1.5 border rounded-md text-xs focus:outline-none',
                          'border-slate-300 bg-white'
                        )}
                      />
                      <FormFieldError message={poForm.fieldErrors.customSupplierPhone} />
                    </div>
                    <div>
                      <input
                        type="email"
                        name="customSupplierEmail"
                        placeholder="orders@wholesaler.ke"
                        value={customSupplierEmail}
                        onChange={(e) => {
                          setCustomSupplierEmail(e.target.value);
                          poForm.clearFieldError('customSupplierEmail');
                        }}
                        className={getInputErrorClass(
                          poForm.fieldErrors.customSupplierEmail,
                          'w-full px-2.5 py-1.5 border rounded-md text-xs focus:outline-none',
                          'border-slate-300 bg-white'
                        )}
                      />
                      <FormFieldError message={poForm.fieldErrors.customSupplierEmail} />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Expected Delivery & Destination */}
            <div className="space-y-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Expected Delivery Date <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="date"
                    name="expectedDate"
                    value={expectedDate}
                    onChange={(e) => {
                      setExpectedDate(e.target.value);
                      poForm.clearFieldError('expectedDate');
                    }}
                    className={getInputErrorClass(
                      poForm.fieldErrors.expectedDate,
                      'w-full pl-9 pr-3 py-2 border rounded-lg font-medium focus:ring-1 focus:ring-emerald-500 focus:outline-none',
                      'border-slate-300 bg-white'
                    )}
                  />
                </div>
                <FormFieldError message={poForm.fieldErrors.expectedDate} />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Delivery Destination / Branch</label>
                <select
                  value={destinationBranch}
                  onChange={(e) => setDestinationBranch(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-medium focus:ring-1 focus:ring-emerald-500"
                >
                  <option value="Main Dispensary & Store">Main Dispensary & Store (Primary Branch)</option>
                  <option value="Westlands Branch">Westlands Branch Dispensary</option>
                  <option value="Cold Chain Depot">Cold Chain Vaccine & Biologicals Depot</option>
                </select>
              </div>
            </div>

            {/* Urgency & Payment Terms */}
            <div className="space-y-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Requisition Urgency</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['Routine', 'Urgent (Stockout Risk)', 'Emergency'] as PurchaseOrderUrgency[]).map((u) => {
                    const isSelected = urgency === u;
                    const labelShort = u === 'Urgent (Stockout Risk)' ? 'Urgent' : u;
                    return (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setUrgency(u)}
                        className={`py-1.5 px-2 rounded-lg text-center font-bold text-[11px] border transition-all cursor-pointer ${
                          isSelected
                            ? u === 'Emergency'
                              ? 'bg-rose-600 text-white border-rose-700 shadow-2xs'
                              : u === 'Urgent (Stockout Risk)'
                              ? 'bg-amber-500 text-white border-amber-600 shadow-2xs'
                              : 'bg-slate-900 text-white border-slate-950 shadow-2xs'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {labelShort}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Commercial Payment Terms</label>
                <select
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-medium focus:ring-1 focus:ring-emerald-500"
                >
                  <option value="30 Days Net">30 Days Net Credit</option>
                  <option value="Credit 60 Days">Credit 60 Days</option>
                  <option value="Cash on Delivery (COD)">Cash on Delivery (COD)</option>
                  <option value="Prepaid M-Pesa / RTGS">Prepaid M-Pesa / RTGS</option>
                  <option value="Credit Note / Return Offset">Credit Note / Return Offset</option>
                </select>
              </div>
            </div>
          </div>

          {/* Line Items Section */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2">
              <div>
                <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <Pill className="w-4 h-4 text-emerald-600" />
                  <span>Requisition Line Items ({items.length})</span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  Select medications directly from dispensary stock or enter custom pharmaceutical items.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowInventoryPicker(!showInventoryPicker)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-800 hover:bg-emerald-100 font-bold transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Select from Inventory ({inventory.length} medicines)</span>
                </button>
              </div>
            </div>

            {/* Quick Inventory Picker Drawer */}
            {showInventoryPicker && (
              <div className="p-3 bg-emerald-50/50 rounded-xl border border-emerald-200 space-y-2 animate-in fade-in">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-950 text-xs">
                    Quick Select from Dispensary Inventory
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowInventoryPicker(false)}
                    className="text-slate-400 hover:text-slate-700 text-xs"
                  >
                    Close ×
                  </button>
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    value={inventorySearch}
                    onChange={(e) => setInventorySearch(e.target.value)}
                    placeholder="Search medicines by brand, generic name, or category..."
                    className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                    autoFocus
                  />
                </div>
                <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 bg-white rounded-lg border border-slate-200">
                  {filteredInventory.slice(0, 8).map((inv) => (
                    <div
                      key={inv.id}
                      onClick={() => handleAddItemFromInventory(inv)}
                      className="p-2.5 hover:bg-emerald-50/70 transition-colors cursor-pointer flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-bold text-slate-900">
                          {inv.brand_name || inv.name}{' '}
                          <span className="text-slate-500 font-normal">({inv.generic_name})</span>
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {inv.dosage_form} · {inv.strength} · Stock: {inv.current_stock} (Reorder point: {inv.reorder_level})
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-emerald-700 font-bold font-mono text-[11px]">
                          ~KES {Math.round((inv.unit_price_kes || 500) * 0.75).toLocaleString()}/pack
                        </span>
                        <div className="text-[10px] text-emerald-600 font-semibold">+ Add to PO</div>
                      </div>
                    </div>
                  ))}
                  {filteredInventory.length === 0 && (
                    <div className="p-4 text-center text-slate-400 text-xs">
                      No medicines match "{inventorySearch}"
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Items Table */}
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200 text-[11px]">
                    <th className="p-2.5">#</th>
                    <th className="p-2.5">Medicine / Item Description</th>
                    <th className="p-2.5">Pack Size</th>
                    <th className="p-2.5 text-center">Qty (Packs)</th>
                    <th className="p-2.5 text-right">Unit Wholesale (KES)</th>
                    <th className="p-2.5 text-right">Subtotal (KES)</th>
                    <th className="p-2.5 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono">
                  {items.map((item, idx) => (
                    <tr key={item.id} className="hover:bg-slate-50/50">
                      <td className="p-2.5 text-slate-400 text-center">{idx + 1}</td>
                      <td className="p-2.5 font-sans">
                        <div className="font-bold text-slate-900">{item.item_name}</div>
                        {item.generic_name && (
                          <div className="text-[10px] text-slate-500 font-mono">
                            {item.generic_name} {item.strength ? `· ${item.strength}` : ''}
                          </div>
                        )}
                        {item.notes && (
                          <div className="text-[10px] text-slate-400 italic font-sans">{item.notes}</div>
                        )}
                      </td>
                      <td className="p-2.5 text-slate-600 font-sans text-[11px]">{item.pack_size}</td>
                      <td className="p-2.5 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleUpdateItemQuantity(idx, item.quantity - 5)}
                            className="w-5 h-5 rounded bg-slate-200 hover:bg-slate-300 font-bold flex items-center justify-center text-slate-700 text-xs"
                          >
                            -
                          </button>
                          <input
                            type="number"
                            min="1"
                            value={item.quantity}
                            onChange={(e) =>
                              handleUpdateItemQuantity(idx, parseInt(e.target.value) || 1)
                            }
                            className="w-14 text-center py-0.5 border border-slate-300 rounded font-bold text-xs bg-white"
                          />
                          <button
                            type="button"
                            onClick={() => handleUpdateItemQuantity(idx, item.quantity + 5)}
                            className="w-5 h-5 rounded bg-slate-200 hover:bg-slate-300 font-bold flex items-center justify-center text-slate-700 text-xs"
                          >
                            +
                          </button>
                        </div>
                      </td>
                      <td className="p-2.5 text-right">
                        <input
                          type="number"
                          min="0"
                          value={item.unit_cost_kes}
                          onChange={(e) =>
                            handleUpdateItemCost(idx, parseFloat(e.target.value) || 0)
                          }
                          className="w-20 text-right py-0.5 px-1 border border-slate-300 rounded font-bold text-xs bg-white"
                        />
                      </td>
                      <td className="p-2.5 text-right font-bold text-slate-900">
                        {item.subtotal_kes.toLocaleString()}
                      </td>
                      <td className="p-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(idx)}
                          className="p-1 rounded text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition-colors"
                          title="Remove item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {items.length === 0 && (
                    <tr>
                      <td colSpan={7} className="p-6 text-center text-slate-400 font-sans">
                        No line items added yet. Click <strong>"Select from Inventory"</strong> or add a custom item below.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Quick Add Custom Item Form */}
            <form
              noValidate
              onSubmit={handleAddManualItem}
              className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex flex-wrap items-end gap-2 text-xs"
            >
              <div className="flex-1 min-w-[200px]">
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  Custom Item / Medicine Name
                </label>
                <input
                  type="text"
                  name="newItemName"
                  placeholder="e.g. Paracetamol 500mg, Ceftriaxone 1g IV..."
                  value={newItemName}
                  onChange={(e) => {
                    setNewItemName(e.target.value);
                    poForm.clearFieldError('newItemName');
                  }}
                  className={getInputErrorClass(
                    poForm.fieldErrors.newItemName,
                    'w-full px-2.5 py-1.5 border rounded-lg focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={poForm.fieldErrors.newItemName} />
              </div>

              <div className="w-36">
                <label className="block text-[10px] font-bold text-slate-600 mb-1">Pack Size</label>
                <input
                  type="text"
                  placeholder="e.g. Pack of 100"
                  value={newItemPackSize}
                  onChange={(e) => setNewItemPackSize(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                />
              </div>

              <div className="w-20">
                <label className="block text-[10px] font-bold text-slate-600 mb-1">Qty</label>
                <input
                  type="number"
                  min="1"
                  value={newItemQuantity}
                  onChange={(e) => setNewItemQuantity(parseInt(e.target.value) || 1)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono"
                />
              </div>

              <div className="w-24">
                <label className="block text-[10px] font-bold text-slate-600 mb-1">Cost (KES)</label>
                <input
                  type="number"
                  min="0"
                  value={newItemUnitCost}
                  onChange={(e) => setNewItemUnitCost(parseFloat(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono"
                />
              </div>

              <button
                type="submit"
                className="py-1.5 px-3 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg transition-colors cursor-pointer"
              >
                + Add Item
              </button>
            </form>
          </div>

          {/* Requisition Notes & Summary Box */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Clinical Justification &amp; Requisition Notes
              </label>
              <textarea
                rows={3}
                value={requisitionNotes}
                onChange={(e) => setRequisitionNotes(e.target.value)}
                placeholder="e.g. Replenishment for outpatient clinics and chronic refill patients. Certified cold-chain and PPB batch release certificates required upon delivery."
                className="w-full p-2.5 border border-slate-300 rounded-lg bg-white text-xs"
              />
              <div className="flex items-center gap-2 mt-2 text-[11px] text-slate-500">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  Requisition compiled by <strong>{currentUserName}</strong> ({currentUserRole}) for Pharmacy Superintending Pharmacist sign-off.
                </span>
              </div>
            </div>

            <div className="p-4 bg-emerald-50/50 rounded-xl border border-emerald-200 flex flex-col justify-between">
              <div className="space-y-1.5">
                <div className="flex justify-between text-slate-600">
                  <span>Line Items Count:</span>
                  <span className="font-mono font-bold text-slate-900">{items.length} items</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Total Quantity Ordered:</span>
                  <span className="font-mono font-bold text-slate-900">
                    {items.reduce((sum, it) => sum + it.quantity, 0)} packs
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>VAT (Medicaments Exempt - Kenya VAT Act):</span>
                  <span className="font-mono font-bold text-emerald-800">KES 0.00 (0%)</span>
                </div>
              </div>

              <div className="pt-3 border-t border-emerald-200 flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Total PO Value</span>
                  <span className="text-xl font-black text-emerald-950 font-mono">
                    KES {totalAmountKes.toLocaleString()}
                  </span>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-200/60 text-emerald-900">
                  {paymentTerms}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-slate-500 text-xs">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>PO will be logged in Purchase Orders ledger with full audit trail.</span>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              disabled={poForm.isSubmitting}
              className="flex-1 sm:flex-none px-4 py-2 border border-slate-300 text-slate-700 hover:bg-slate-100 font-semibold rounded-lg text-xs cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleSubmitRequisition(true)}
              disabled={poForm.isSubmitting}
              className="flex-1 sm:flex-none px-4 py-2 border border-slate-400 text-slate-800 hover:bg-slate-200 font-semibold rounded-lg text-xs cursor-pointer disabled:opacity-50"
            >
              Save as Draft
            </button>
            <FormSubmitButton
              type="button"
              onClick={() => handleSubmitRequisition(false)}
              isSubmitting={poForm.isSubmitting}
              isSlow={poForm.isSlow}
              label={`Issue & Approve PO (${poNumber})`}
              loadingLabel="Generating PO..."
              icon={<CheckCircle2 className="w-4 h-4 text-emerald-200" />}
              className="flex-1 sm:flex-none px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs shadow-xs"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
