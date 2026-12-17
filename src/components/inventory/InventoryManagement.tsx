import React, { useState, useEffect, useRef } from 'react';
import {
  Pill,
  AlertTriangle,
  Plus,
  RefreshCw,
  Search,
  CheckCircle2,
  Calendar,
  Layers,
  ArrowDownUp,
  Sparkles,
  Leaf,
  PackageCheck,
  ShieldCheck,
  Info,
  X,
  Filter,
  Clock,
  Tag,
  Check,
  Building2,
  Edit2,
  ShoppingCart,
} from 'lucide-react';
import {
  InventoryItem,
  InventoryItemType,
  InventoryDosageForm,
  InventoryCategory,
} from '../../types';
import { api } from '../../services/api';

interface InventoryManagementProps {
  onRefresh: () => void;
  onOpenPos?: () => void;
}

const MEDICATION_CATEGORIES: InventoryCategory[] = [
  'Cardiovascular',
  'Endocrine',
  'Respiratory',
  'Anti-Infective',
  'Analgesic',
  'Renal',
  'Other',
];

const SUPPLEMENT_CATEGORIES: InventoryCategory[] = [
  'Vitamins & Minerals',
  'Herbal & Botanical',
  'Joint & Bone Health',
  'Immunity & Antioxidants',
  'Digestive & Probiotics',
  'Nutritional & Protein',
  'Cardiovascular',
  'Other',
];

const ALL_CATEGORIES: InventoryCategory[] = [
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
  'Gummies',
  'Powder',
  'Effervescent Tablet',
  'Syrup',
  'Liquid',
  'Inhaler',
  'Injection',
  'Cream',
  'Suspension',
];

const POPULAR_DIETARY_TAGS = [
  'Sugar-Free',
  'Gluten-Free',
  'Diabetic Support',
  'Statin Co-Therapy',
  'Heart Health',
  'Joint Mobility',
  'Immunity Defence',
  'Senior Vitality',
  'Nerve Health',
  'Gut Microbiome',
  'Vegan',
  'Halal',
];

export const InventoryManagement: React.FC<InventoryManagementProps> = ({ onRefresh, onOpenPos }) => {
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'medication' | 'supplement'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'in_stock' | 'low_stock' | 'out_of_stock' | 'critical' | 'quarantined'>('all');

  const [showAddModal, setShowAddModal] = useState(false);
  const [showRestockModal, setShowRestockModal] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null);
  const [restockQty, setRestockQty] = useState(100);
  const [unquarantineTarget, setUnquarantineTarget] = useState<InventoryItem | null>(null);
  const [unquarantineReason, setUnquarantineReason] = useState('');
  const [isUnquarantining, setIsUnquarantining] = useState(false);
  const [quarantineFeedback, setQuarantineFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Unit Price Editing State
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [inlinePriceVal, setInlinePriceVal] = useState<string>('');
  const [isSavingPrice, setIsSavingPrice] = useState<boolean>(false);

  // Full Item & Specifications Edit Modal
  const [showEditItemModal, setShowEditItemModal] = useState<boolean>(false);
  const [itemBeingEdited, setItemBeingEdited] = useState<InventoryItem | null>(null);
  const [editFormData, setEditFormData] = useState({
    unit_price_kes: 0,
    current_stock: 0,
    reorder_level: 0,
    batch_number: '',
    expiry_date: '',
    is_prescription_required: false,
    storage_condition: '',
    serving_size: '',
    purchase_cost_kes: '' as string | number,
    supplier_name: '',
    is_essential_or_emergency: false,
  });

  // Form State for Adding Item (Medication or Supplement)
  const [addMode, setAddMode] = useState<InventoryItemType>('medication');
  const [newItem, setNewItem] = useState({
    item_type: 'medication' as InventoryItemType,
    brand_name: '',
    generic_name: '',
    dosage_form: 'Tablet' as InventoryDosageForm,
    strength: '10mg',
    category: 'Cardiovascular' as InventoryCategory,
    current_stock: 100,
    reorder_level: 10,
    unit_price_kes: 45,
    purchase_cost_kes: 30,
    supplier_name: '',
    is_essential_or_emergency: false,
    batch_number: `BATCH-${new Date().getFullYear()}-01`,
    expiry_date: '2028-01-30',
    storage_condition: 'Store below 25°C in dry place',
    serving_size: '1 tablet daily',
    dietary_flags: [] as string[],
    is_prescription_required: true,
  });

  const [customTagInput, setCustomTagInput] = useState('');
  const [isAddingItem, setIsAddingItem] = useState(false);
  const addItemLockRef = useRef(false);

  useEffect(() => {
    loadInventory();
  }, []);

  const loadInventory = async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const items = await api.getInventory();
      setInventory(items);
    } catch (e: any) {
      console.error(e);
      setFetchError('Unable to connect to AfyaConnect services. Please check your connection and try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRestock = async () => {
    if (!selectedItem) return;
    try {
      await api.restockInventory(selectedItem.id, restockQty);
      setShowRestockModal(false);
      loadInventory();
      onRefresh();
      setQuarantineFeedback({
        type: 'success',
        message: `Successfully added ${restockQty} units to ${selectedItem.brand_name}.`,
      });
    } catch (e: any) {
      setQuarantineFeedback({
        type: 'error',
        message: `Restock failed: ${e.message}`,
      });
    }
  };

  const handleStartInlinePriceEdit = (item: InventoryItem) => {
    setEditingPriceId(item.id);
    setInlinePriceVal(item.unit_price_kes.toString());
  };

  const handleSaveInlinePrice = async (itemId: string) => {
    const parsed = parseFloat(inlinePriceVal);
    if (isNaN(parsed) || parsed < 0) {
      setQuarantineFeedback({ type: 'error', message: 'Please enter a valid price in KES.' });
      return;
    }
    setIsSavingPrice(true);
    try {
      const updated = await api.updateInventoryItem(itemId, { unit_price_kes: parsed });
      setInventory((prev) => prev.map((i) => (i.id === itemId ? updated : i)));
      setEditingPriceId(null);
      onRefresh();
    } catch (err: any) {
      setQuarantineFeedback({
        type: 'error',
        message: `Failed to update unit price: ${err.message || 'Error'}`,
      });
    } finally {
      setIsSavingPrice(false);
    }
  };

  const handleOpenEditModal = (item: InventoryItem) => {
    setItemBeingEdited(item);
    setEditFormData({
      unit_price_kes: item.unit_price_kes,
      current_stock: item.current_stock,
      reorder_level: item.reorder_level,
      batch_number: item.batch_number,
      expiry_date: item.expiry_date,
      is_prescription_required: Boolean(item.is_prescription_required),
      storage_condition: item.storage_condition || 'Store below 25°C in dry place',
      serving_size: item.serving_size || '',
      purchase_cost_kes:
        item.purchase_cost_kes !== undefined && item.purchase_cost_kes !== null
          ? item.purchase_cost_kes
          : item.weighted_avg_cost_kes !== undefined && item.weighted_avg_cost_kes !== null
          ? item.weighted_avg_cost_kes
          : '',
      supplier_name: item.supplier_name || '',
      is_essential_or_emergency: Boolean(item.is_essential_or_emergency),
    });
    setShowEditItemModal(true);
  };

  const handleSaveItemEdit = async () => {
    if (!itemBeingEdited) return;
    try {
      const parsedCost =
        editFormData.purchase_cost_kes === '' || editFormData.purchase_cost_kes === null
          ? undefined
          : Number(editFormData.purchase_cost_kes);
      const updated = await api.updateInventoryItem(itemBeingEdited.id, {
        unit_price_kes: Number(editFormData.unit_price_kes) || 0,
        current_stock: Number(editFormData.current_stock) || 0,
        reorder_level: Number(editFormData.reorder_level) || 0,
        batch_number: editFormData.batch_number,
        expiry_date: editFormData.expiry_date,
        is_prescription_required: editFormData.is_prescription_required,
        storage_condition: editFormData.storage_condition,
        serving_size: editFormData.serving_size,
        ...(parsedCost !== undefined && Number.isFinite(parsedCost) && parsedCost >= 0
          ? { purchase_cost_kes: parsedCost }
          : {}),
        supplier_name: editFormData.supplier_name.trim() || undefined,
        is_essential_or_emergency: editFormData.is_essential_or_emergency,
      });
      setInventory((prev) => prev.map((i) => (i.id === itemBeingEdited.id ? updated : i)));
      setShowEditItemModal(false);
      setItemBeingEdited(null);
      onRefresh();
      setQuarantineFeedback({
        type: 'success',
        message: `Updated specifications and unit price for ${itemBeingEdited.brand_name}.`,
      });
    } catch (err: any) {
      setQuarantineFeedback({
        type: 'error',
        message: `Failed to save item changes: ${err.message || 'Error'}`,
      });
    }
  };

  const handleOpenAddModal = (mode: InventoryItemType = 'medication') => {
    setAddMode(mode);
    if (mode === 'supplement') {
      setNewItem({
        item_type: 'supplement',
        brand_name: '',
        generic_name: '',
        dosage_form: 'Softgel',
        strength: '1000mg',
        category: 'Vitamins & Minerals',
        current_stock: 60,
        reorder_level: 25,
        unit_price_kes: 120,
        purchase_cost_kes: 80,
        supplier_name: '',
        is_essential_or_emergency: false,
        batch_number: `SUP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
        expiry_date: '2028-06-30',
        storage_condition: 'Store below 25°C in a cool dry place protected from light',
        serving_size: '1 softgel daily after breakfast',
        dietary_flags: ['Gluten-Free', 'Sugar-Free'],
        is_prescription_required: false,
      });
    } else {
      setNewItem({
        item_type: 'medication',
        brand_name: '',
        generic_name: '',
        dosage_form: 'Tablet',
        strength: '10mg',
        category: 'Cardiovascular',
        current_stock: 100,
        reorder_level: 30,
        unit_price_kes: 45,
        purchase_cost_kes: 30,
        supplier_name: '',
        is_essential_or_emergency: false,
        batch_number: `MED-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
        expiry_date: '2028-01-30',
        storage_condition: 'Store below 25°C in dry place',
        serving_size: '1 tablet daily',
        dietary_flags: [],
        is_prescription_required: true,
      });
    }
    setShowAddModal(true);
  };

  const handleAddNewItem = async () => {
    if (addItemLockRef.current || isAddingItem) return;
    if (!newItem.brand_name.trim()) {
      setQuarantineFeedback({ type: 'error', message: 'Please enter a brand name.' });
      return;
    }
    addItemLockRef.current = true;
    setIsAddingItem(true);
    try {
      await api.addInventoryItem({
        ...newItem,
        item_type: addMode,
        is_prescription_required: addMode === 'medication',
      });
      setShowAddModal(false);
      setNewItem({
        item_type: 'medication',
        brand_name: '',
        generic_name: '',
        dosage_form: 'Tablet',
        strength: '10mg',
        category: 'Cardiovascular',
        current_stock: 100,
        reorder_level: 30,
        unit_price_kes: 45,
        purchase_cost_kes: 30,
        supplier_name: '',
        is_essential_or_emergency: false,
        batch_number: `MED-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
        expiry_date: '2028-01-30',
        storage_condition: 'Store below 25°C in dry place',
        serving_size: '1 tablet daily',
        dietary_flags: [],
        is_prescription_required: true,
      });
      await loadInventory();
      onRefresh();
      setQuarantineFeedback({
        type: 'success',
        message:
          addMode === 'supplement'
            ? 'Dietary supplement cataloged and added to pharmacy dispensary inventory.'
            : 'Medication added to pharmacy dispensary formulary.',
      });
    } catch (e: any) {
      setQuarantineFeedback({ type: 'error', message: `Add error: ${e.message}` });
    } finally {
      addItemLockRef.current = false;
      setIsAddingItem(false);
    }
  };

  const toggleDietaryTag = (tag: string) => {
    if (newItem.dietary_flags.includes(tag)) {
      setNewItem({
        ...newItem,
        dietary_flags: newItem.dietary_flags.filter((t) => t !== tag),
      });
    } else {
      setNewItem({
        ...newItem,
        dietary_flags: [...newItem.dietary_flags, tag],
      });
    }
  };

  const handleAddCustomTag = () => {
    const trimmed = customTagInput.trim();
    if (trimmed && !newItem.dietary_flags.includes(trimmed)) {
      setNewItem({
        ...newItem,
        dietary_flags: [...newItem.dietary_flags, trimmed],
      });
      setCustomTagInput('');
    }
  };

  // KPIs
  const totalCount = inventory.length;
  const medicationCount = inventory.filter((i) => (i.item_type || 'medication') === 'medication').length;
  const supplementCount = inventory.filter((i) => i.item_type === 'supplement').length;
  const lowStockCount = inventory.filter(
    (i) => i.status === 'low_stock' || (i.current_stock > 0 && i.status !== 'in_stock' && i.status !== 'quarantined' && i.status !== 'expired' && i.current_stock <= (Number(i.reorder_level) > 0 ? Number(i.reorder_level) : 10))
  ).length;

  // Filtered Items
  const filteredItems = inventory.filter((item) => {
    const itemType = item.item_type || 'medication';

    // Type filter
    if (typeFilter !== 'all' && itemType !== typeFilter) {
      return false;
    }

    // Category filter
    if (categoryFilter !== 'all' && item.category !== categoryFilter) {
      return false;
    }

    // Status filter
    if (statusFilter !== 'all' && item.status !== statusFilter) {
      return false;
    }

    // Search query
    if (search.trim()) {
      const q = search.toLowerCase();
      const matchBrand = item.brand_name.toLowerCase().includes(q);
      const matchGeneric = item.generic_name.toLowerCase().includes(q);
      const matchBatch = item.batch_number.toLowerCase().includes(q);
      const matchStrength = item.strength?.toLowerCase().includes(q);
      const matchCategory = item.category?.toLowerCase().includes(q);
      const matchTags = item.dietary_flags?.some((tag) => tag.toLowerCase().includes(q));
      return matchBrand || matchGeneric || matchBatch || matchStrength || matchCategory || matchTags;
    }

    return true;
  });

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              Dispensary Inventory & Batch Ledger
            </h1>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
              <Sparkles className="w-3 h-3 text-emerald-600" />
              Medications & Supplements
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            PPB formulary tracking, nutraceutical supplements, batch depletion logs, and low-stock replenishment
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => loadInventory()}
            disabled={isLoading}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
            title="Refresh Inventory"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          {onOpenPos && (
            <button
              onClick={onOpenPos}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors cursor-pointer shadow-2xs"
            >
              <ShoppingCart className="w-3.5 h-3.5 text-emerald-600" />
              <span>Open POS Counter</span>
            </button>
          )}

          <button
            onClick={() => handleOpenAddModal('supplement')}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors cursor-pointer shadow-2xs"
          >
            <Leaf className="w-3.5 h-3.5 text-emerald-600" />
            <span>+ Add Supplement</span>
          </button>

          <button
            onClick={() => handleOpenAddModal('medication')}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Add Medication</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div
          onClick={() => {
            setTypeFilter('all');
            setCategoryFilter('all');
            setStatusFilter('all');
          }}
          className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
            typeFilter === 'all' && statusFilter === 'all'
              ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
              : 'bg-white border-slate-200 hover:border-slate-300 text-slate-800'
          }`}
        >
          <div className="flex items-center justify-between text-xs">
            <span className={typeFilter === 'all' && statusFilter === 'all' ? 'text-slate-300' : 'text-slate-500'}>
              Total SKUs
            </span>
            <Layers className="w-4 h-4 opacity-70" />
          </div>
          <div className="text-2xl font-bold font-mono mt-1">{totalCount}</div>
          <div className={`text-[11px] mt-0.5 ${typeFilter === 'all' && statusFilter === 'all' ? 'text-slate-300' : 'text-slate-500'}`}>
            Catalog formulary
          </div>
        </div>

        <div
          onClick={() => setTypeFilter('medication')}
          className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
            typeFilter === 'medication'
              ? 'bg-blue-900 text-white border-blue-900 shadow-xs'
              : 'bg-white border-slate-200 hover:border-blue-200 text-slate-800'
          }`}
        >
          <div className="flex items-center justify-between text-xs">
            <span className={typeFilter === 'medication' ? 'text-blue-200' : 'text-slate-500'}>
              Rx Medications
            </span>
            <Pill className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-bold font-mono mt-1">{medicationCount}</div>
          <div className={`text-[11px] mt-0.5 ${typeFilter === 'medication' ? 'text-blue-200' : 'text-blue-600'}`}>
            Prescription drugs
          </div>
        </div>

        <div
          onClick={() => setTypeFilter('supplement')}
          className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
            typeFilter === 'supplement'
              ? 'bg-emerald-900 text-white border-emerald-900 shadow-xs'
              : 'bg-white border-slate-200 hover:border-emerald-200 text-slate-800'
          }`}
        >
          <div className="flex items-center justify-between text-xs">
            <span className={typeFilter === 'supplement' ? 'text-emerald-200' : 'text-slate-500'}>
              Supplements
            </span>
            <Leaf className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold font-mono mt-1">{supplementCount}</div>
          <div className={`text-[11px] mt-0.5 ${typeFilter === 'supplement' ? 'text-emerald-200' : 'text-emerald-600'}`}>
            Vitamins & Nutraceuticals
          </div>
        </div>

        <div
          onClick={() => setStatusFilter(statusFilter === 'low_stock' ? 'all' : 'low_stock')}
          className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
            statusFilter === 'low_stock'
              ? 'bg-rose-900 text-white border-rose-900 shadow-xs'
              : 'bg-white border-slate-200 hover:border-rose-200 text-slate-800'
          }`}
        >
          <div className="flex items-center justify-between text-xs">
            <span className={statusFilter === 'low_stock' ? 'text-rose-200' : 'text-slate-500'}>
              Low Stock Alerts
            </span>
            <AlertTriangle className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-bold font-mono mt-1 text-rose-600">
            {lowStockCount}
          </div>
          <div className="text-[11px] text-rose-600 mt-0.5">Below reorder point</div>
        </div>
      </div>

      {/* Type Filter Segmented Control & Search Bar */}
      <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
        {/* Segmented Filter Pills */}
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
          <div className="flex items-center p-1 bg-slate-100 rounded-lg text-xs font-medium w-full sm:w-auto overflow-x-auto no-scrollbar">
            <button
              onClick={() => setTypeFilter('all')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-all whitespace-nowrap cursor-pointer ${
                typeFilter === 'all'
                  ? 'bg-white text-slate-900 font-semibold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-slate-500" />
              <span>All Inventory ({totalCount})</span>
            </button>
            <button
              onClick={() => setTypeFilter('medication')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-all whitespace-nowrap cursor-pointer ${
                typeFilter === 'medication'
                  ? 'bg-white text-blue-700 font-semibold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Pill className="w-3.5 h-3.5 text-blue-600" />
              <span>Prescription Drugs ({medicationCount})</span>
            </button>
            <button
              onClick={() => setTypeFilter('supplement')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-all whitespace-nowrap cursor-pointer ${
                typeFilter === 'supplement'
                  ? 'bg-white text-emerald-700 font-semibold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Leaf className="w-3.5 h-3.5 text-emerald-600" />
              <span>Dietary Supplements ({supplementCount})</span>
            </button>
          </div>

          {/* Quick status indicators */}
          <div className="flex items-center gap-3 text-xs text-slate-600 flex-wrap">
            <button
              onClick={() => setStatusFilter(statusFilter === 'in_stock' ? 'all' : 'in_stock')}
              className={`flex items-center gap-1 px-2 py-0.5 rounded cursor-pointer transition-colors ${
                statusFilter === 'in_stock' ? 'bg-emerald-100 text-emerald-900 font-medium' : 'hover:bg-slate-100'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>In Stock</span>
            </button>
            <button
              onClick={() => setStatusFilter(statusFilter === 'low_stock' ? 'all' : 'low_stock')}
              className={`flex items-center gap-1 px-2 py-0.5 rounded cursor-pointer transition-colors ${
                statusFilter === 'low_stock' ? 'bg-amber-100 text-amber-900 font-medium' : 'hover:bg-slate-100'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              <span>Low Stock</span>
            </button>
            <button
              onClick={() => setStatusFilter(statusFilter === 'out_of_stock' ? 'all' : 'out_of_stock')}
              className={`flex items-center gap-1 px-2 py-0.5 rounded cursor-pointer transition-colors ${
                statusFilter === 'out_of_stock' ? 'bg-rose-100 text-rose-900 font-medium' : 'hover:bg-slate-100'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-rose-600" />
              <span>Out of Stock</span>
            </button>
            <button
              onClick={() => setStatusFilter(statusFilter === 'critical' ? 'all' : 'critical')}
              className={`flex items-center gap-1 px-2 py-0.5 rounded cursor-pointer transition-colors ${
                statusFilter === 'critical' ? 'bg-rose-100 text-rose-900 font-medium' : 'hover:bg-slate-100'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-rose-500" />
              <span>Critical</span>
            </button>
            <button
              onClick={() => setStatusFilter(statusFilter === 'quarantined' ? 'all' : 'quarantined')}
              className={`flex items-center gap-1 px-2 py-0.5 rounded cursor-pointer transition-colors ${
                statusFilter === 'quarantined' ? 'bg-rose-700 text-white font-semibold' : 'hover:bg-rose-50 text-rose-700'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-rose-700" />
              <span>Quarantined ({inventory.filter((i) => i.status === 'quarantined').length})</span>
            </button>
          </div>
        </div>
        {quarantineFeedback && (
          <div
            className={`px-3 py-2 rounded-lg text-xs border flex items-center justify-between ${
              quarantineFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <span>{quarantineFeedback.message}</span>
            <button
              type="button"
              onClick={() => setQuarantineFeedback(null)}
              className="text-current opacity-70 hover:opacity-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Search & Category Filter Row */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-2 border-t border-slate-100">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search by brand, generic, batch, dietary tag (e.g. Omega, Calcium, B12, Statin, Sugar-Free)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-900"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 shrink-0">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <span>Category:</span>
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-slate-900 cursor-pointer"
            >
              <option value="all">All Categories</option>
              {typeFilter === 'supplement'
                ? SUPPLEMENT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))
                : typeFilter === 'medication'
                ? MEDICATION_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))
                : ALL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
            </select>

            {(categoryFilter !== 'all' || statusFilter !== 'all' || search) && (
              <button
                onClick={() => {
                  setCategoryFilter('all');
                  setStatusFilter('all');
                  setSearch('');
                }}
                className="text-xs text-blue-600 hover:underline px-2 py-1 shrink-0"
              >
                Reset filters
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Inventory Table Container */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs">
          <div className="font-semibold text-slate-800">
            {typeFilter === 'supplement'
              ? 'Supplements & Nutraceutical Catalog'
              : typeFilter === 'medication'
              ? 'Prescription Drug Formulary'
              : 'Formulary & Supplement Ledger'}{' '}
            <span className="font-mono text-slate-500 font-normal">({filteredItems.length} items)</span>
          </div>
          <div className="text-[11px] text-slate-500">PPB Dispensary Registry</div>
        </div>

        {fetchError ? (
          <div className="p-8 text-center space-y-3 bg-rose-50/40">
            <div className="w-12 h-12 rounded-full bg-rose-100 flex items-center justify-center mx-auto text-rose-600">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="text-sm font-semibold text-rose-900">{fetchError}</div>
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => loadInventory()}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors cursor-pointer"
              >
                Retry
              </button>
            </div>
          </div>
        ) : inventory.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
              <Pill className="w-5 h-5" />
            </div>
            <div className="text-sm font-semibold text-slate-800">
              {typeFilter === 'medication'
                ? 'No medications have been added yet.'
                : 'No inventory records available.'}
            </div>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              No medications have been added yet. Add your first formulary item to begin tracking dispensary stock and batches.
            </p>
            <div className="flex justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => handleOpenAddModal('medication')}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                Add First Medication
              </button>
              <button
                type="button"
                onClick={() => handleOpenAddModal('supplement')}
                className="px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors cursor-pointer"
              >
                + Add Supplement
              </button>
            </div>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
              <Search className="w-5 h-5" />
            </div>
            <div className="text-sm font-semibold text-slate-800">No inventory items found</div>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              No medications or supplements match your active search filters. Try adjusting keywords or clearing category filters.
            </p>
            <div className="flex justify-center gap-2 pt-2">
              <button
                onClick={() => {
                  setSearch('');
                  setTypeFilter('all');
                  setCategoryFilter('all');
                  setStatusFilter('all');
                }}
                className="px-3 py-1.5 text-xs text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                Clear all filters
              </button>
              <button
                onClick={() => handleOpenAddModal('medication')}
                className="px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors cursor-pointer"
              >
                + Add Medication
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="px-4 py-3">Type & Brand Name</th>
                  <th className="px-4 py-3">Category & Ingredients</th>
                  <th className="px-4 py-3">Dosage & Strength</th>
                  <th className="px-4 py-3">Batch & Expiry</th>
                  <th className="px-4 py-3">Stock Level</th>
                  <th className="px-4 py-3">Unit Price</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.map((item) => {
                  const isSupplement = item.item_type === 'supplement';
                  const isOutOfStock = item.status === 'out_of_stock' || item.current_stock <= 0;
                  const isLow = !isOutOfStock && item.status === 'low_stock';
                  const isCritical = isOutOfStock || item.status === 'critical';

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* Type & Brand Name */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          {isSupplement ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                              <Leaf className="w-2.5 h-2.5 text-emerald-600" />
                              Supplement
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-100 text-blue-800 border border-blue-200">
                              <Pill className="w-2.5 h-2.5 text-blue-600" />
                              Rx Medication
                            </span>
                          )}
                        </div>
                        <div className="font-semibold text-slate-900 text-sm">{item.brand_name}</div>
                        <div className="text-[11px] text-slate-500 line-clamp-1">{item.generic_name}</div>
                        {isSupplement && item.dietary_flags && item.dietary_flags.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {item.dietary_flags.slice(0, 2).map((tag, idx) => (
                              <span
                                key={idx}
                                className="inline-block text-[9px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 border border-slate-200 font-medium"
                              >
                                {tag}
                              </span>
                            ))}
                            {item.dietary_flags.length > 2 && (
                              <span className="text-[9px] text-slate-400">+{item.dietary_flags.length - 2}</span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Category & Details */}
                      <td className="px-4 py-3">
                        <span className="inline-block px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700">
                          {item.category}
                        </span>
                        {isSupplement && item.serving_size && (
                          <div className="text-[10px] text-slate-500 mt-1 line-clamp-1">
                            Dose: {item.serving_size}
                          </div>
                        )}
                      </td>

                      {/* Dosage Form & Strength */}
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{item.strength}</div>
                        <span className="inline-block text-[11px] text-slate-500">{item.dosage_form}</span>
                      </td>

                      {/* Batch & Expiry */}
                      <td className="px-4 py-3 font-mono text-slate-700">
                        <div className="font-medium text-slate-800">{item.batch_number}</div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1 font-sans">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          <span>Exp: {item.expiry_date}</span>
                        </div>
                      </td>

                      {/* Stock Level */}
                      <td className="px-4 py-3">
                        <div className="flex items-baseline gap-1">
                          <span
                            className={`font-mono font-bold text-sm ${
                              isCritical
                                ? 'text-rose-600'
                                : isLow
                                ? 'text-amber-600'
                                : 'text-slate-900'
                            }`}
                          >
                            {item.current_stock}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            / reorder {item.reorder_level}
                          </span>
                        </div>
                        {/* Visual bar */}
                        <div className="w-20 bg-slate-100 rounded-full h-1.5 mt-1 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              isCritical
                                ? 'bg-rose-500'
                                : isLow
                                ? 'bg-amber-500'
                                : 'bg-emerald-500'
                            }`}
                            style={{
                              width: `${Math.min(
                                100,
                                Math.max(8, (item.current_stock / (item.reorder_level * 2)) * 100)
                              )}%`,
                            }}
                          />
                        </div>
                      </td>

                      {/* Unit Price */}
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                        {editingPriceId === item.id ? (
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] text-slate-500">KES</span>
                            <input
                              type="number"
                              min="0"
                              value={inlinePriceVal}
                              onChange={(e) => setInlinePriceVal(e.target.value)}
                              className="w-16 px-1.5 py-0.5 text-xs font-mono border border-emerald-400 rounded bg-white focus:outline-none"
                              autoFocus
                              disabled={isSavingPrice}
                            />
                            <button
                              onClick={() => handleSaveInlinePrice(item.id)}
                              disabled={isSavingPrice}
                              className="p-1 text-emerald-700 hover:bg-emerald-100 rounded cursor-pointer"
                              title="Save price change"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setEditingPriceId(null)}
                              disabled={isSavingPrice}
                              className="p-1 text-slate-400 hover:bg-slate-100 rounded cursor-pointer"
                              title="Cancel"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div>
                            <div className="flex items-center gap-1.5 group/price">
                              <span>KES {item.unit_price_kes.toLocaleString()}</span>
                              <button
                                type="button"
                                onClick={() => handleStartInlinePriceEdit(item)}
                                className="opacity-0 group-hover/price:opacity-100 p-0.5 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 rounded transition-all cursor-pointer"
                                title="Click to edit unit price (Admin)"
                              >
                                <Edit2 className="w-3 h-3" />
                              </button>
                            </div>
                            {typeof (item.weighted_avg_cost_kes ?? item.purchase_cost_kes) === 'number' ? (
                              <div className="text-[10px] font-normal text-slate-500 mt-0.5 tabular-nums">
                                Cost: KES {(item.weighted_avg_cost_kes ?? item.purchase_cost_kes)?.toLocaleString()}
                              </div>
                            ) : (
                              <div className="text-[10px] font-semibold text-amber-700 mt-0.5 font-sans">
                                DATA INCOMPLETE
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                            item.status === 'quarantined'
                              ? 'bg-rose-700 text-white'
                              : item.status === 'out_of_stock' || item.current_stock <= 0
                              ? 'bg-rose-100 text-rose-800'
                              : item.status === 'in_stock'
                              ? 'bg-emerald-100 text-emerald-800'
                              : item.status === 'low_stock'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {(item.current_stock <= 0 && item.status !== 'quarantined' && item.status !== 'expired'
                            ? 'out_of_stock'
                            : item.status
                          ).replace(/_/g, ' ')}
                        </span>
                        {item.is_essential_or_emergency && (
                          <div className="text-[10px] font-medium text-teal-800 mt-0.5">
                            Essential medicine
                          </div>
                        )}
                        {item.status === 'quarantined' && item.quarantine_reason && (
                          <div className="text-[10px] text-rose-700 mt-1 max-w-[160px] line-clamp-2">
                            {item.quarantine_reason}
                          </div>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {item.status === 'quarantined' && (
                            <button
                              type="button"
                              onClick={() => {
                                setUnquarantineTarget(item);
                                setUnquarantineReason('');
                              }}
                              className="px-2 py-1 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded transition-colors cursor-pointer"
                              title="Clinical Release from Quarantine"
                            >
                              Release
                            </button>
                          )}
                          <button
                            onClick={() => handleOpenEditModal(item)}
                            className="px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 rounded transition-colors cursor-pointer flex items-center gap-1"
                            title="Edit unit price and specifications"
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            onClick={() => {
                              setSelectedItem(item);
                              setShowDetailsModal(true);
                            }}
                            className="px-2 py-1 text-xs text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                            title="View formulation & batch details"
                          >
                            Details
                          </button>
                          <button
                            disabled={item.status === 'quarantined'}
                            onClick={() => {
                              setSelectedItem(item);
                              setShowRestockModal(true);
                            }}
                            title={item.status === 'quarantined' ? 'Blocked while batch is quarantined' : 'Restock batch'}
                            className="px-2.5 py-1 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed rounded transition-colors cursor-pointer"
                          >
                            Restock
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Item Details Modal */}
      {showDetailsModal && selectedItem && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full flex flex-col border border-slate-200 animate-in fade-in zoom-in-95 max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between bg-slate-50/60">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${
                      selectedItem.item_type === 'supplement'
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : 'bg-blue-100 text-blue-800 border border-blue-200'
                    }`}
                  >
                    {selectedItem.item_type === 'supplement' ? (
                      <>
                        <Leaf className="w-3 h-3 text-emerald-600" />
                        Dietary Supplement
                      </>
                    ) : (
                      <>
                        <Pill className="w-3 h-3 text-blue-600" />
                        Prescription Medication (Rx)
                      </>
                    )}
                  </span>
                  <span className="text-xs text-slate-400 font-mono">{selectedItem.id}</span>
                </div>
                <h3 className="text-base font-bold text-slate-900">{selectedItem.brand_name}</h3>
                <p className="text-xs text-slate-500">{selectedItem.generic_name}</p>
              </div>
              <button
                onClick={() => setShowDetailsModal(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {/* Key Specs Grid */}
              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div>
                  <span className="text-slate-500 block text-[11px]">Therapeutic / Supplement Category</span>
                  <span className="font-semibold text-slate-900">{selectedItem.category}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Dosage Form & Strength</span>
                  <span className="font-semibold text-slate-900">
                    {selectedItem.strength} ({selectedItem.dosage_form})
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Current Available Stock</span>
                  <span className="font-semibold font-mono text-slate-900 text-sm">
                    {selectedItem.current_stock} units
                  </span>
                  <span className="text-slate-400 text-[10px] ml-1">(Reorder: {selectedItem.reorder_level})</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Dispensary Unit Price</span>
                  <span className="font-semibold font-mono text-slate-900 text-sm">
                    KES {selectedItem.unit_price_kes.toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Supplement Specific Facts */}
              {selectedItem.item_type === 'supplement' && (
                <div className="p-3 bg-emerald-50/60 rounded-lg border border-emerald-200 space-y-2">
                  <div className="flex items-center gap-1.5 font-semibold text-emerald-900">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Supplement Facts & Administration</span>
                  </div>
                  {selectedItem.serving_size && (
                    <div>
                      <span className="text-slate-500 text-[11px] block">Recommended Serving / Dosage</span>
                      <span className="font-medium text-slate-800">{selectedItem.serving_size}</span>
                    </div>
                  )}
                  {selectedItem.dietary_flags && selectedItem.dietary_flags.length > 0 && (
                    <div>
                      <span className="text-slate-500 text-[11px] block mb-1">Dietary & Health Attributes</span>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedItem.dietary_flags.map((flag, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-100 text-emerald-800 border border-emerald-200"
                          >
                            <Check className="w-2.5 h-2.5" />
                            {flag}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Batch & Compliance Details */}
              <div className="space-y-2 border-t border-slate-200 pt-3">
                <div className="font-semibold text-slate-800">Pharmacy & Regulatory Compliance</div>
                <div className="grid grid-cols-2 gap-3 text-[11px]">
                  <div>
                    <span className="text-slate-500 block">Batch Number</span>
                    <span className="font-mono font-medium text-slate-900">{selectedItem.batch_number}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Expiration Date</span>
                    <span className="font-mono font-medium text-slate-900">{selectedItem.expiry_date}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-500 block">Storage Condition</span>
                    <span className="font-medium text-slate-800">{selectedItem.storage_condition}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-500 block">Prescription Requirement</span>
                    <span className="font-medium text-slate-800">
                      {selectedItem.is_prescription_required
                        ? 'Requires Valid Doctor / Clinician Prescription'
                        : 'Over-The-Counter (OTC) / Dietary Supplement'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              <button
                onClick={() => setShowDetailsModal(false)}
                className="px-3.5 py-1.5 text-xs text-slate-600 hover:text-slate-900"
              >
                Close
              </button>
              <div className="flex items-center gap-2">
                {selectedItem.status === 'quarantined' && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedItem;
                      setShowDetailsModal(false);
                      setUnquarantineTarget(target);
                      setUnquarantineReason('');
                    }}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors cursor-pointer"
                  >
                    Release Quarantine
                  </button>
                )}
                <button
                  disabled={selectedItem.status === 'quarantined'}
                  onClick={() => {
                    setShowDetailsModal(false);
                    setShowRestockModal(true);
                  }}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                >
                  Restock Batch
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Restock Modal */}
      {showRestockModal && selectedItem && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-sm w-full p-5 space-y-4 border border-slate-200 animate-in fade-in zoom-in-95 max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Restock {selectedItem.item_type === 'supplement' ? 'Supplement' : 'Medication'}
              </h3>
              <button
                onClick={() => setShowRestockModal(false)}
                className="p-1 rounded text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs space-y-3">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <div className="font-semibold text-slate-900">{selectedItem.brand_name}</div>
                <div className="text-slate-500 text-[11px]">{selectedItem.generic_name}</div>
                <div className="mt-2 text-slate-600">
                  Current stock: <span className="font-mono font-bold text-slate-900">{selectedItem.current_stock}</span> units
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">Add Units to Dispensary Stock</label>
                <input
                  type="number"
                  min="1"
                  value={restockQty}
                  onChange={(e) => setRestockQty(Math.max(1, Number(e.target.value)))}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-1 focus:ring-slate-900"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                onClick={() => setShowRestockModal(false)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-800"
              >
                Cancel
              </button>
              <button
                onClick={handleRestock}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                Confirm Restock
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add New Item Modal (Medication or Dietary Supplement) */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full flex flex-col border border-slate-200 animate-in fade-in zoom-in-95 max-w-[calc(100vw-1rem)] sm:max-w-xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/60">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Add Item to Pharmacy Dispensary
                </h3>
                <p className="text-[11px] text-slate-500">
                  Catalog prescription medicines or dietary nutritional supplements
                </p>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1 rounded text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Segmented Type Picker at Top */}
            <div className="p-4 border-b border-slate-100 bg-slate-50/40">
              <label className="block text-slate-600 text-xs font-medium mb-1.5">
                Item Classification:
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAddMode('medication');
                    setNewItem({
                      ...newItem,
                      item_type: 'medication',
                      dosage_form: 'Tablet',
                      category: 'Cardiovascular',
                      is_prescription_required: true,
                    });
                  }}
                  className={`flex items-center justify-center gap-2 p-2.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                    addMode === 'medication'
                      ? 'bg-blue-50 border-blue-500 text-blue-900 ring-1 ring-blue-500'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Pill className="w-4 h-4 text-blue-600" />
                  <span>Prescription Drug (Rx)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAddMode('supplement');
                    setNewItem({
                      ...newItem,
                      item_type: 'supplement',
                      dosage_form: 'Softgel',
                      category: 'Vitamins & Minerals',
                      is_prescription_required: false,
                    });
                  }}
                  className={`flex items-center justify-center gap-2 p-2.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                    addMode === 'supplement'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-900 ring-1 ring-emerald-500'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Leaf className="w-4 h-4 text-emerald-600" />
                  <span>Dietary Supplement / Nutraceutical</span>
                </button>
              </div>
            </div>

            {/* Scrollable Form Body */}
            <div className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">
                    {addMode === 'supplement' ? 'Supplement Brand Name *' : 'Medication Brand Name *'}
                  </label>
                  <input
                    type="text"
                    placeholder={
                      addMode === 'supplement'
                        ? 'e.g. Seven Seas Cod Liver Oil Plus'
                        : 'e.g. Cardicor 5mg'
                    }
                    value={newItem.brand_name}
                    onChange={(e) => setNewItem({ ...newItem, brand_name: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">
                    {addMode === 'supplement'
                      ? 'Formulation / Active Nutrients *'
                      : 'Generic Pharmaceutical Compound *'}
                  </label>
                  <input
                    type="text"
                    placeholder={
                      addMode === 'supplement'
                        ? 'e.g. Omega-3 EPA/DHA + Vitamin D & E'
                        : 'e.g. Bisoprolol Fumarate'
                    }
                    value={newItem.generic_name}
                    onChange={(e) => setNewItem({ ...newItem, generic_name: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Category</label>
                  <select
                    value={newItem.category}
                    onChange={(e) => setNewItem({ ...newItem, category: e.target.value as any })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-slate-900 cursor-pointer"
                  >
                    {(addMode === 'supplement' ? SUPPLEMENT_CATEGORIES : MEDICATION_CATEGORIES).map(
                      (cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-medium mb-1">Dosage Form</label>
                  <select
                    value={newItem.dosage_form}
                    onChange={(e) =>
                      setNewItem({ ...newItem, dosage_form: e.target.value as InventoryDosageForm })
                    }
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-slate-900 cursor-pointer"
                  >
                    {DOSAGE_FORMS.map((form) => (
                      <option key={form} value={form}>
                        {form}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-medium mb-1">Strength / Unit Dose</label>
                  <input
                    type="text"
                    placeholder={addMode === 'supplement' ? 'e.g. 1000mg / 800 IU' : 'e.g. 10mg'}
                    value={newItem.strength}
                    onChange={(e) => setNewItem({ ...newItem, strength: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
              </div>

              {/* Supplement Specific Fields: Serving Size & Dietary Tags */}
              {addMode === 'supplement' && (
                <div className="p-3 bg-emerald-50/50 rounded-lg border border-emerald-200 space-y-3">
                  <div>
                    <label className="block text-emerald-950 font-medium mb-1">
                      Serving Size & Recommended Daily Dose
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 1 softgel daily after breakfast with water"
                      value={newItem.serving_size}
                      onChange={(e) => setNewItem({ ...newItem, serving_size: e.target.value })}
                      className="w-full px-3 py-1.5 border border-emerald-300 bg-white rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600"
                    />
                  </div>

                  <div>
                    <label className="block text-emerald-950 font-medium mb-1.5">
                      Dietary, Wellness & Therapeutic Tags
                    </label>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {POPULAR_DIETARY_TAGS.map((tag) => {
                        const isSelected = newItem.dietary_flags.includes(tag);
                        return (
                          <button
                            type="button"
                            key={tag}
                            onClick={() => toggleDietaryTag(tag)}
                            className={`px-2 py-0.5 rounded text-[10px] font-medium border transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-emerald-700 text-white border-emerald-700'
                                : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-300'
                            }`}
                          >
                            {isSelected ? '✓ ' : '+ '}
                            {tag}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        placeholder="Add custom attribute (e.g. Halal, Organic)..."
                        value={customTagInput}
                        onChange={(e) => setCustomTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCustomTag();
                          }
                        }}
                        className="px-2.5 py-1 text-xs border border-emerald-300 rounded-lg bg-white flex-1 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomTag}
                        className="px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-100 hover:bg-emerald-200 rounded-lg transition-colors cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Stock, Reorder Point, Price */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Opening Stock (Units)</label>
                  <input
                    type="number"
                    min="0"
                    value={newItem.current_stock}
                    onChange={(e) => setNewItem({ ...newItem, current_stock: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Reorder Alert Point</label>
                  <input
                    type="number"
                    min="0"
                    value={newItem.reorder_level}
                    onChange={(e) => setNewItem({ ...newItem, reorder_level: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Retail Price (KES)</label>
                  <input
                    type="number"
                    min="0"
                    value={newItem.unit_price_kes}
                    onChange={(e) => setNewItem({ ...newItem, unit_price_kes: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
              </div>

              {/* Purchase Cost, Supplier & Essential Medicine */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Purchase Cost / Unit (KES)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={newItem.purchase_cost_kes}
                    onChange={(e) => setNewItem({ ...newItem, purchase_cost_kes: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Supplier Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Surgipharm Kenya Ltd"
                    value={newItem.supplier_name}
                    onChange={(e) => setNewItem({ ...newItem, supplier_name: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={newItem.is_essential_or_emergency}
                  onChange={(e) => setNewItem({ ...newItem, is_essential_or_emergency: e.target.checked })}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span className="text-slate-700 font-medium">
                  Essential / emergency life-saving stock (exempt from slow-stock health penalties)
                </span>
              </label>

              {/* Batch, Expiry, Storage */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Batch Number</label>
                  <input
                    type="text"
                    value={newItem.batch_number}
                    onChange={(e) => setNewItem({ ...newItem, batch_number: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Expiry Date</label>
                  <input
                    type="date"
                    value={newItem.expiry_date}
                    onChange={(e) => setNewItem({ ...newItem, expiry_date: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Storage Condition</label>
                  <input
                    type="text"
                    value={newItem.storage_condition}
                    onChange={(e) => setNewItem({ ...newItem, storage_condition: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
              <button
                type="button"
                disabled={isAddingItem}
                onClick={() => setShowAddModal(false)}
                className="px-3.5 py-1.5 text-xs text-slate-600 hover:text-slate-800 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isAddingItem}
                onClick={handleAddNewItem}
                className={`px-4 py-1.5 text-xs font-semibold text-white rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${
                  addMode === 'supplement'
                    ? 'bg-emerald-700 hover:bg-emerald-800'
                    : 'bg-slate-900 hover:bg-slate-800'
                }`}
              >
                {isAddingItem
                  ? 'Saving...'
                  : addMode === 'supplement'
                  ? 'Save Supplement SKU'
                  : 'Save Medication SKU'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Item & Price Modal */}
      {showEditItemModal && itemBeingEdited && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full flex flex-col border border-slate-200 animate-in fade-in zoom-in-95 max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between bg-emerald-50/50">
              <div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                    <Edit2 className="w-3 h-3" />
                    Admin Pricing & Formulation Edit
                  </span>
                  <span className="text-xs text-slate-400 font-mono">{itemBeingEdited.id}</span>
                </div>
                <h3 className="text-base font-bold text-slate-900 mt-1">{itemBeingEdited.brand_name}</h3>
                <p className="text-xs text-slate-500">{itemBeingEdited.generic_name} • {itemBeingEdited.strength}</p>
              </div>
              <button
                onClick={() => setShowEditItemModal(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form Fields */}
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {/* Unit Price (KES) Highlighted */}
              <div className="p-3.5 bg-emerald-50 rounded-xl border border-emerald-200 space-y-1.5">
                <label className="block text-emerald-950 font-bold text-sm">
                  Unit Retail Price (KES) *
                </label>
                <p className="text-[11px] text-emerald-700">
                  This price is applied to POS sales counter and prescription dispensing checkouts.
                </p>
                <div className="relative mt-1">
                  <span className="absolute left-3 top-2.5 font-bold font-mono text-emerald-800 text-sm">
                    KES
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={editFormData.unit_price_kes}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, unit_price_kes: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full pl-14 pr-3 py-2 text-base font-bold font-mono border border-emerald-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-emerald-900"
                    autoFocus
                  />
                </div>
              </div>

              {/* Stock and Reorder Level */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Current Stock In Dispensary
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={editFormData.current_stock}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, current_stock: parseInt(e.target.value, 10) || 0 })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs focus:ring-1 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Reorder Threshold Point
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={editFormData.reorder_level}
                    onChange={(e) => {
                      const parsed = parseInt(e.target.value, 10);
                      setEditFormData({ ...editFormData, reorder_level: Number.isNaN(parsed) ? 0 : Math.max(0, parsed) });
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs focus:ring-1 focus:ring-slate-900"
                  />
                </div>
              </div>

              {/* Batch Number & Expiry */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Batch Number</label>
                  <input
                    type="text"
                    value={editFormData.batch_number}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, batch_number: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs focus:ring-1 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Expiry Date</label>
                  <input
                    type="date"
                    value={editFormData.expiry_date}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, expiry_date: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs focus:ring-1 focus:ring-slate-900"
                  />
                </div>
              </div>

              {/* Storage Condition */}
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Storage Condition</label>
                <input
                  type="text"
                  value={editFormData.storage_condition}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, storage_condition: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-slate-900"
                />
              </div>

              {/* Purchase Cost & Supplier */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Purchase Cost / Unit (KES)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    placeholder="Required for stock valuation"
                    value={editFormData.purchase_cost_kes}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        purchase_cost_kes: e.target.value === '' ? '' : parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs focus:ring-1 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Supplier Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Phillips Pharmaceuticals"
                    value={editFormData.supplier_name}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, supplier_name: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-slate-900"
                  />
                </div>
              </div>

              {/* Prescription Flag */}
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-900">Prescription Required (Rx Only)</div>
                  <div className="text-[11px] text-slate-500">
                    Require pharmacist verification or valid prescription code at checkout
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={editFormData.is_prescription_required}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, is_prescription_required: e.target.checked })
                  }
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                />
              </div>

              {/* Essential Medicine Flag */}
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-900">Essential / Emergency Stock</div>
                  <div className="text-[11px] text-slate-500">
                    Exempts emergency standby medicines from low-turnover health score penalties
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={editFormData.is_essential_or_emergency}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, is_essential_or_emergency: e.target.checked })
                  }
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowEditItemModal(false)}
                className="px-3.5 py-1.5 text-xs text-slate-600 hover:text-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveItemEdit}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer shadow-xs flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Save Price & Item Updates</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quarantine Release Modal */}
      {unquarantineTarget && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full p-5 space-y-4 border border-rose-200 max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-bold text-rose-900">Clinical Quarantine Release</h3>
                <p className="text-[11px] text-slate-500">
                  {unquarantineTarget.brand_name} ({unquarantineTarget.batch_number})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUnquarantineTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {unquarantineTarget.quarantine_reason && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                <strong className="block mb-0.5">Quarantine Reason:</strong>
                {unquarantineTarget.quarantine_reason}
              </div>
            )}

            <div className="space-y-1.5 text-xs">
              <label className="block font-semibold text-slate-800">
                Clinical / Quality Verification Release Reason *
              </label>
              <textarea
                rows={3}
                value={unquarantineReason}
                onChange={(e) => setUnquarantineReason(e.target.value)}
                placeholder="Document laboratory clearance, batch inspection findings, or replacement confirmation..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-rose-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setUnquarantineTarget(null)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isUnquarantining || unquarantineReason.trim().length < 3}
                onClick={async () => {
                  setIsUnquarantining(true);
                  try {
                    const res = await api.unquarantineInventoryItem(
                      unquarantineTarget.id,
                      unquarantineReason.trim()
                    );
                    setInventory((prev) => prev.map((i) => (i.id === res.item.id ? res.item : i)));
                    setQuarantineFeedback({
                      type: 'success',
                      message: `Batch ${res.item.batch_number} (${res.item.brand_name}) released from quarantine and restored to active stock.`,
                    });
                    setUnquarantineTarget(null);
                    onRefresh();
                  } catch (err: any) {
                    setQuarantineFeedback({
                      type: 'error',
                      message: err.message || 'Failed to release batch from quarantine.',
                    });
                  } finally {
                    setIsUnquarantining(false);
                  }
                }}
                className="px-4 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                {isUnquarantining ? 'Releasing...' : 'Confirm Clinical Release'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
