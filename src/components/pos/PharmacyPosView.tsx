import React, { useState, useEffect } from 'react';
import {
  ShoppingCart,
  Search,
  Plus,
  Minus,
  Trash2,
  Printer,
  Receipt,
  CreditCard,
  Smartphone,
  Banknote,
  ShieldCheck,
  CheckCircle2,
  X,
  ArrowLeft,
  Clock,
  User,
  Phone,
  Percent,
  AlertCircle,
  Filter,
  FileText,
  RefreshCw,
  Download,
  Sparkles,
  Layers,
  ChevronRight,
  Pill,
  Leaf,
  Check,
  Edit2,
} from 'lucide-react';
import {
  InventoryItem,
  PatientRecord,
  PharmacyTenant,
  UserSession,
  PosCartItem,
  PosSale,
  PosSalePayload,
} from '../../types';
import { api } from '../../services/api';
import {
  useCreateForm,
  isValidKenyanPhone,
  emitAppToast,
  sanitizeFriendlyErrorMessage,
} from '../../hooks/useCreateForm';
import {
  getInputErrorClass,
  FormFieldError,
  FormBannerError,
  FormSubmitButton,
} from '../common/FormError';

interface PharmacyPosViewProps {
  currentUser: UserSession;
  activePharmacy: PharmacyTenant | null;
  patients: PatientRecord[];
  onRefresh: () => void;
  onSwitchToInventory?: () => void;
}

export const PharmacyPosView: React.FC<PharmacyPosViewProps> = ({
  currentUser,
  activePharmacy,
  patients,
  onRefresh,
  onSwitchToInventory,
}) => {
  // Navigation tab inside POS: register or sales_history
  const [activeTab, setActiveTab] = useState<'register' | 'history'>('register');

  // Inventory & Catalog State
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [isLoadingInventory, setIsLoadingInventory] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'medication' | 'supplement'>('all');

  // Cart State
  const [cart, setCart] = useState<PosCartItem[]>([]);
  const [customerType, setCustomerType] = useState<'walk_in' | 'registered_patient'>('walk_in');
  const [selectedPatientId, setSelectedPatientId] = useState<string>('');
  const [walkInName, setWalkInName] = useState<string>('');
  const [walkInPhone, setWalkInPhone] = useState<string>('');

  // Pricing & Adjustments
  const [discountKes, setDiscountKes] = useState<number>(0);
  const [taxRate, setTaxRate] = useState<number>(0); // 0% or 16% (VAT)
  const [saleNotes, setSaleNotes] = useState<string>('');

  // Payment State
  const [paymentMethod, setPaymentMethod] = useState<'mpesa' | 'cash' | 'card' | 'insurance'>('mpesa');
  const [mpesaPhone, setMpesaPhone] = useState<string>('');
  const [mpesaRef, setMpesaRef] = useState<string>('');
  const [cashTendered, setCashTendered] = useState<string>('');
  const [insuranceProvider, setInsuranceProvider] = useState<string>('NHIF / Social Health Authority (SHA)');
  const [insuranceMemberNo, setInsuranceMemberNo] = useState<string>('');

  // Editing Unit Price in Cart (Admin price modification feature)
  const [editingPriceItemId, setEditingPriceItemId] = useState<string | null>(null);
  const [customPriceInput, setCustomPriceInput] = useState<string>('');

  // Receipt Modal State
  const [completedSale, setCompletedSale] = useState<PosSale | null>(null);
  const [showReceiptModal, setShowReceiptModal] = useState<boolean>(false);
  const posFormHook = useCreateForm<'mpesaPhone' | 'cashTendered'>();

  // Sales History State
  const [salesHistory, setSalesHistory] = useState<PosSale[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [historyPaymentFilter, setHistoryPaymentFilter] = useState<string>('all');

  // Load Inventory
  const loadInventoryData = async () => {
    setIsLoadingInventory(true);
    try {
      const data = await api.getInventory();
      setInventory(data);
    } catch (err) {
      console.error('Failed to load inventory for POS', err);
    } finally {
      setIsLoadingInventory(false);
    }
  };

  // Load Sales History
  const loadSalesHistory = async () => {
    setIsLoadingHistory(true);
    try {
      const data = await api.getPosSales({ pharmacy_id: activePharmacy?.id });
      setSalesHistory(data);
    } catch (err) {
      console.error('Failed to load POS sales history', err);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  useEffect(() => {
    loadInventoryData();
    loadSalesHistory();
  }, [activePharmacy?.id]);

  // Selected patient details
  const selectedPatient = patients.find((p) => p.id === selectedPatientId);

  // Auto-fill phone when patient selected
  useEffect(() => {
    if (selectedPatient) {
      setMpesaPhone(selectedPatient.phone || '');
    }
  }, [selectedPatient]);

  const getNairobiToday = () =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Nairobi',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());

  const isBatchExpired = (item: InventoryItem): boolean => {
    if (item.status === 'expired') return true;
    if (!item.expiry_date) return false;
    return item.expiry_date.slice(0, 10) < getNairobiToday();
  };

  // Compute earliest-expiry FEFO batch per product
  const fefoRecommendedIds = React.useMemo(() => {
    const map = new Map<string, { id: string; exp: string }>();
    for (const item of inventory) {
      if (item.current_stock <= 0 || item.status === 'quarantined' || isBatchExpired(item) || !item.expiry_date) {
        continue;
      }
      const key = `${item.brand_name.toLowerCase()}::${item.generic_name.toLowerCase()}::${(item.strength || '').toLowerCase()}`;
      const existing = map.get(key);
      if (!existing || item.expiry_date < existing.exp) {
        map.set(key, { id: item.id, exp: item.expiry_date });
      }
    }
    return new Set(Array.from(map.values()).map((v) => v.id));
  }, [inventory]);

  const [posNotice, setPosNotice] = useState<{ type: 'error' | 'success'; message: string } | null>(null);

  // Add Item to Cart
  const handleAddToCart = (item: InventoryItem) => {
    setPosNotice(null);
    if (isBatchExpired(item)) {
      setPosNotice({
        type: 'error',
        message: `EXPIRED BATCH BLOCKED: "${item.brand_name}" (Batch ${item.batch_number}, Expired ${item.expiry_date}) cannot be sold at POS.`,
      });
      return;
    }
    if (item.status === 'quarantined') {
      setPosNotice({
        type: 'error',
        message: `QUARANTINE BLOCKED: "${item.brand_name}" (Batch ${item.batch_number}) is quarantined and cannot be sold.`,
      });
      return;
    }
    if (item.current_stock <= 0) {
      setPosNotice({ type: 'error', message: `Cannot add ${item.brand_name}: Out of Stock.` });
      return;
    }

    setCart((prevCart) => {
      const existing = prevCart.find((ci) => ci.inventory_id === item.id);
      if (existing) {
        if (existing.quantity >= item.current_stock) {
          const msg = `Maximum dispensary available stock for ${item.brand_name} is ${item.current_stock} units.`;
          setPosNotice({ type: 'error', message: msg });
          emitAppToast(msg, 'error');
          return prevCart;
        }
        return prevCart.map((ci) =>
          ci.inventory_id === item.id
            ? {
                ...ci,
                quantity: ci.quantity + 1,
                subtotal_kes: (ci.quantity + 1) * ci.unit_price_kes,
              }
            : ci
        );
      } else {
        const newItem: PosCartItem = {
          inventory_id: item.id,
          brand_name: item.brand_name,
          generic_name: item.generic_name,
          dosage_form: item.dosage_form,
          strength: item.strength,
          batch_number: item.batch_number,
          expiry_date: item.expiry_date,
          unit_price_kes: item.unit_price_kes,
          quantity: 1,
          subtotal_kes: item.unit_price_kes,
          is_prescription_required: item.is_prescription_required,
        };
        return [...prevCart, newItem];
      }
    });
  };

  // Update Cart Item Quantity
  const handleUpdateQuantity = (inventoryId: string, delta: number) => {
    const invItem = inventory.find((i) => i.id === inventoryId);
    setCart((prevCart) =>
      prevCart
        .map((ci) => {
          if (ci.inventory_id === inventoryId) {
            const nextQty = ci.quantity + delta;
            if (nextQty <= 0) return null;
            if (invItem && nextQty > invItem.current_stock) {
              const msg = `Maximum stock reached (${invItem.current_stock} units).`;
              setPosNotice({ type: 'error', message: msg });
              emitAppToast(msg, 'error');
              return ci;
            }
            return {
              ...ci,
              quantity: nextQty,
              subtotal_kes: nextQty * ci.unit_price_kes,
            };
          }
          return ci;
        })
        .filter(Boolean) as PosCartItem[]
    );
  };

  // Remove Item from Cart
  const handleRemoveFromCart = (inventoryId: string) => {
    setCart((prev) => prev.filter((ci) => ci.inventory_id !== inventoryId));
  };

  // Clear Cart
  const handleClearCart = () => {
    if (cart.length === 0) return;
    if (confirm('Are you sure you want to clear the entire sales cart?')) {
      setCart([]);
      setDiscountKes(0);
      setSaleNotes('');
      setCashTendered('');
      setMpesaRef('');
    }
  };

  // Update Cart Item Unit Price (Admin Override)
  const handleStartEditPrice = (item: PosCartItem) => {
    setEditingPriceItemId(item.inventory_id);
    setCustomPriceInput(item.unit_price_kes.toString());
  };

  const handleSaveItemPrice = (inventoryId: string) => {
    const parsed = parseFloat(customPriceInput);
    if (isNaN(parsed) || parsed < 0) {
      const msg = 'Please enter a valid positive price.';
      setPosNotice({ type: 'error', message: msg });
      emitAppToast(msg, 'error');
      return;
    }

    setCart((prevCart) =>
      prevCart.map((ci) => {
        if (ci.inventory_id === inventoryId) {
          return {
            ...ci,
            unit_price_kes: parsed,
            subtotal_kes: ci.quantity * parsed,
          };
        }
        return ci;
      })
    );
    setEditingPriceItemId(null);
  };

  // Financial Calculations
  const subtotalKes = cart.reduce((sum, item) => sum + item.subtotal_kes, 0);
  const taxAmountKes = taxRate > 0 ? Math.round((subtotalKes - discountKes) * (taxRate / 100)) : 0;
  const grandTotalKes = Math.max(0, subtotalKes - discountKes + taxAmountKes);

  // Cash change calculation
  const tenderedNum = parseFloat(cashTendered) || 0;
  const changeDueKes = Math.max(0, tenderedNum - grandTotalKes);

  // Complete POS Sale
  const handleCompleteSale = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setPosNotice(null);

    if (cart.length === 0) {
      const msg = 'Cart is empty. Please add items before checking out.';
      setPosNotice({ type: 'error', message: msg });
      emitAppToast(msg, 'error');
      return;
    }

    if (
      !posFormHook.validateFields([
        {
          field: 'mpesaPhone',
          value: mpesaPhone,
          custom: (v) =>
            paymentMethod === 'mpesa' && String(v || '').trim() && !isValidKenyanPhone(String(v))
              ? 'Enter a valid Kenyan phone number, e.g. 0712 345 678'
              : null,
        },
        {
          field: 'cashTendered',
          value: cashTendered,
          custom: () =>
            paymentMethod === 'cash' && tenderedNum > 0 && tenderedNum < grandTotalKes
              ? `Insufficient cash tendered. Total is KES ${grandTotalKes.toLocaleString()}.`
              : null,
        },
      ])
    )
      return;

    await posFormHook.runSubmit(
      async () => {
        const payload: PosSalePayload = {
          pharmacy_id: activePharmacy?.id || currentUser.pharmacy_id || '',
          pharmacy_name: activePharmacy?.name || 'Registered Dispensary',
          cashier_id: currentUser.id,
          cashier_name: currentUser.name,
          customer_type: customerType,
          patient_id: customerType === 'registered_patient' ? selectedPatientId : undefined,
          patient_name:
            customerType === 'registered_patient'
              ? selectedPatient?.name
              : walkInName.trim() || 'Walk-In Customer',
          patient_phone:
            customerType === 'registered_patient'
              ? selectedPatient?.phone
              : walkInPhone.trim() || undefined,
          items: cart,
          subtotal_kes: subtotalKes,
          discount_kes: discountKes,
          tax_kes: taxAmountKes,
          total_kes: grandTotalKes,
          payment_method: paymentMethod,
          payment_status: 'completed',
          mpesa_reference:
            paymentMethod === 'mpesa'
              ? mpesaRef.trim() || `MP${Date.now().toString().slice(-8).toUpperCase()}`
              : undefined,
          mpesa_phone: paymentMethod === 'mpesa' ? mpesaPhone.trim() || undefined : undefined,
          cash_tendered_kes: paymentMethod === 'cash' ? tenderedNum : undefined,
          change_returned_kes: paymentMethod === 'cash' ? changeDueKes : undefined,
          insurance_provider: paymentMethod === 'insurance' ? insuranceProvider : undefined,
          insurance_member_no: paymentMethod === 'insurance' ? insuranceMemberNo : undefined,
          notes: saleNotes.trim() || undefined,
        };

        const recordedSale = await api.createPosSale(payload);

        setCompletedSale(recordedSale);
        setShowReceiptModal(true);
        emitAppToast(`Sale ${recordedSale.receipt_number || ''} completed successfully`, 'success');

        setCart([]);
        setDiscountKes(0);
        setSaleNotes('');
        setCashTendered('');
        setMpesaRef('');
        if (customerType === 'walk_in') {
          setWalkInName('');
          setWalkInPhone('');
        }
        posFormHook.resetFormState();

        loadInventoryData();
        loadSalesHistory();
        onRefresh();
      },
      {
        fallbackMessage: 'Could not complete sale. Please try again.',
      }
    );
  };

  // Filtered catalog items
  const filteredInventory = inventory.filter((item) => {
    // Type filter
    if (typeFilter !== 'all') {
      const it = item.item_type || 'medication';
      if (it !== typeFilter) return false;
    }
    // Category filter
    if (categoryFilter !== 'all' && item.category !== categoryFilter) {
      return false;
    }
    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchBrand = item.brand_name.toLowerCase().includes(q);
      const matchGeneric = item.generic_name.toLowerCase().includes(q);
      const matchBatch = item.batch_number.toLowerCase().includes(q);
      const matchStrength = item.strength?.toLowerCase().includes(q);
      return matchBrand || matchGeneric || matchBatch || matchStrength;
    }
    return true;
  });

  // Unique categories for filter pills
  const categories = Array.from(new Set(inventory.map((i) => i.category).filter(Boolean)));

  // Total sales metrics for Day Book (excluding reversed sales)
  const validSalesHistory = salesHistory.filter((s) => !s.is_reversed && !s.is_cancelled);
  const totalGrossToday = validSalesHistory.reduce((acc, s) => acc + s.total_kes, 0);
  const totalMpesaToday = validSalesHistory
    .filter((s) => s.payment_method === 'mpesa')
    .reduce((acc, s) => acc + s.total_kes, 0);
  const totalCashToday = validSalesHistory
    .filter((s) => s.payment_method === 'cash')
    .reduce((acc, s) => acc + s.total_kes, 0);
  const totalInsuranceToday = validSalesHistory
    .filter((s) => s.payment_method === 'insurance')
    .reduce((acc, s) => acc + s.total_kes, 0);

  // Filtered sales history
  const filteredSalesHistory = salesHistory.filter((sale) => {
    if (historyPaymentFilter !== 'all' && sale.payment_method !== historyPaymentFilter) {
      return false;
    }
    if (historySearch.trim()) {
      const q = historySearch.toLowerCase();
      const matchRec = sale.receipt_number.toLowerCase().includes(q);
      const matchName = (sale.patient_name || '').toLowerCase().includes(q);
      const matchCashier = sale.cashier_name.toLowerCase().includes(q);
      const matchRef = (sale.mpesa_reference || '').toLowerCase().includes(q);
      return matchRec || matchName || matchCashier || matchRef;
    }
    return true;
  });

  return (
    <div className="space-y-4">
      {/* Top Header / Cashier Identification Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold shadow-xs">
            <ShoppingCart className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-slate-900">
                Dispensary Point of Sale (POS)
              </h1>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 uppercase tracking-wide">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live Register #POS-01
              </span>
            </div>
            <p className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
              <span>{activePharmacy?.name || 'AfyaCare Heights Chemist'}</span>
              <span>•</span>
              <span className="font-medium text-slate-700">Cashier: {currentUser.name}</span>
              <span>•</span>
              <span>{new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
            </p>
          </div>
        </div>

        {/* View Toggle & Navigation Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="p-1 bg-slate-100 rounded-lg flex items-center overflow-x-auto no-scrollbar max-w-full text-xs font-semibold">
            <button
              onClick={() => setActiveTab('register')}
              className={`flex items-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'register'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShoppingCart className="w-3.5 h-3.5 text-emerald-600" />
              <span>Counter Register</span>
            </button>
            <button
              onClick={() => setActiveTab('history')}
              className={`flex items-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'history'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Receipt className="w-3.5 h-3.5 text-blue-600" />
              <span>Sales Register ({salesHistory.length})</span>
            </button>
          </div>

          {onSwitchToInventory && (
            <button
              onClick={onSwitchToInventory}
              className="flex items-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
              title="Return to Inventory & Pricing formulary"
            >
              <Layers className="w-3.5 h-3.5 text-slate-500" />
              <span>Stock Formulary</span>
            </button>
          )}
        </div>
      </div>

      {posNotice && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-medium flex items-center justify-between ${
            posNotice.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <span>{posNotice.message}</span>
          <button type="button" onClick={() => setPosNotice(null)} className="text-slate-500 hover:text-slate-800 ml-3">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* VIEW 1: COUNTER REGISTER */}
      {activeTab === 'register' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT: Product Catalog & Fast Search (7 cols) */}
          <div className="lg:col-span-7 space-y-3">
            {/* Search and Filters */}
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  placeholder="Scan barcode, or search by Brand, Generic, Formulation, Strength..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-8 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-slate-50/50"
                  autoFocus
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Type and Category Quick Filters */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar text-xs">
                <button
                  onClick={() => setTypeFilter('all')}
                  className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    typeFilter === 'all'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  All Items ({inventory.length})
                </button>
                <button
                  onClick={() => setTypeFilter('medication')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    typeFilter === 'medication'
                      ? 'bg-blue-600 text-white'
                      : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                  }`}
                >
                  <Pill className="w-3 h-3" />
                  Rx Medications
                </button>
                <button
                  onClick={() => setTypeFilter('supplement')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    typeFilter === 'supplement'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  }`}
                >
                  <Leaf className="w-3 h-3" />
                  Supplements & OTC
                </button>

                <div className="h-4 w-px bg-slate-300 mx-1 shrink-0" />

                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="px-2 py-1 border border-slate-200 rounded-md bg-white text-slate-700 text-xs focus:outline-none cursor-pointer"
                >
                  <option value="all">All Categories</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Inventory Grid */}
            <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-xs">
              <div className="flex items-center justify-between mb-2 px-1">
                <span className="text-xs font-semibold text-slate-500">
                  Select item to add to register ({filteredInventory.length} results)
                </span>
                <button
                  onClick={loadInventoryData}
                  className="text-slate-400 hover:text-slate-600 p-1 rounded"
                  title="Refresh stock levels"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingInventory ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {isLoadingInventory ? (
                <div className="py-16 text-center text-slate-400 text-xs">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
                  Loading dispensary catalog...
                </div>
              ) : filteredInventory.length === 0 ? (
                <div className="py-16 text-center text-slate-400 text-xs">
                  <AlertCircle className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  No inventory items match &quot;{searchQuery}&quot;
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[560px] overflow-y-auto pr-1">
                  {filteredInventory.map((item) => {
                    const isExpired = isBatchExpired(item);
                    const isQuarantined = item.status === 'quarantined';
                    const isOutOfStock = item.current_stock <= 0;
                    const isBlocked = isOutOfStock || isExpired || isQuarantined;
                    const isLowStock = item.current_stock <= item.reorder_level;
                    const isFefoFirst = fefoRecommendedIds.has(item.id);
                    const cartQty = cart.find((ci) => ci.inventory_id === item.id)?.quantity || 0;

                    return (
                      <div
                        key={item.id}
                        onClick={() => !isBlocked && handleAddToCart(item)}
                        className={`group p-3 rounded-lg border transition-all text-left relative flex flex-col justify-between ${
                          isBlocked
                            ? 'bg-slate-50 border-rose-200/80 opacity-65 cursor-not-allowed'
                            : cartQty > 0
                            ? 'bg-emerald-50/50 border-emerald-300 shadow-xs cursor-pointer hover:border-emerald-500'
                            : 'bg-white border-slate-200 hover:border-slate-300 hover:shadow-xs cursor-pointer'
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-1">
                            <span
                              className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                                item.item_type === 'supplement'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-blue-100 text-blue-800'
                              }`}
                            >
                              {item.category || item.dosage_form}
                            </span>
                            <div className="flex items-center gap-1">
                              {isExpired && (
                                <span className="text-[10px] font-bold text-rose-800 bg-rose-100 px-1.5 py-0.5 rounded">
                                  EXPIRED · BLOCKED
                                </span>
                              )}
                              {!isExpired && isFefoFirst && (
                                <span className="text-[10px] font-semibold text-teal-800 bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200">
                                  FEFO First
                                </span>
                              )}
                              {item.is_prescription_required && (
                                <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-1 py-0.5 rounded border border-rose-200">
                                  Rx
                                </span>
                              )}
                            </div>
                          </div>

                          <h3 className="font-bold text-slate-900 text-sm mt-1.5 leading-snug group-hover:text-emerald-700 transition-colors">
                            {item.brand_name}
                          </h3>
                          <p className="text-xs text-slate-500 line-clamp-1">
                            {item.generic_name} • {item.strength} ({item.dosage_form})
                          </p>
                          <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                            Batch {item.batch_number} · Exp {item.expiry_date}
                          </p>
                        </div>

                        <div className="pt-2 mt-2 border-t border-slate-100 flex items-end justify-between">
                          <div>
                            <div className="text-base font-bold font-mono text-slate-900">
                              KES {item.unit_price_kes.toLocaleString()}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              Stock:{' '}
                              <span
                                className={`font-semibold ${
                                  isOutOfStock || isExpired
                                    ? 'text-rose-600'
                                    : isLowStock
                                    ? 'text-amber-600'
                                    : 'text-emerald-600'
                                }`}
                              >
                                {item.current_stock} units
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={isBlocked}
                            className={`p-1.5 rounded-md font-semibold text-xs flex items-center gap-1 transition-colors ${
                              isBlocked
                                ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                                : cartQty > 0
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-100 text-slate-700 group-hover:bg-emerald-600 group-hover:text-white'
                            }`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            {cartQty > 0 && <span className="font-bold">{cartQty}</span>}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Active Cart, Patient Assignment & Payment (5 cols) */}
          <div className="lg:col-span-5 space-y-3">
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
              {/* Cart Top Bar */}
              <div className="bg-slate-900 text-white p-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-emerald-400" />
                  <span className="font-bold text-sm">Sale Register</span>
                  <span className="text-xs bg-slate-800 text-slate-300 px-2 py-0.5 rounded-full">
                    {cart.reduce((a, b) => a + b.quantity, 0)} items
                  </span>
                </div>
                {cart.length > 0 && (
                  <button
                    onClick={handleClearCart}
                    className="text-xs text-rose-300 hover:text-rose-100 flex items-center gap-1 p-1 rounded cursor-pointer"
                    title="Hold or discard current items"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear</span>
                  </button>
                )}
              </div>

              {/* Customer Selector */}
              <div className="p-3 border-b border-slate-100 bg-slate-50/70 space-y-2">
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-500 font-medium">Customer:</span>
                  <div className="flex bg-white rounded-md border border-slate-200 p-0.5 text-xs font-medium">
                    <button
                      type="button"
                      onClick={() => setCustomerType('walk_in')}
                      className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                        customerType === 'walk_in'
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Walk-in
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomerType('registered_patient')}
                      className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                        customerType === 'registered_patient'
                          ? 'bg-emerald-700 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Patient Record
                    </button>
                  </div>
                </div>

                {customerType === 'registered_patient' ? (
                  <div className="space-y-1.5">
                    <select
                      value={selectedPatientId}
                      onChange={(e) => setSelectedPatientId(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:ring-1 focus:ring-emerald-500"
                    >
                      <option value="">Select registered patient...</option>
                      {patients.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.id}) • {p.phone}
                        </option>
                      ))}
                    </select>
                    {selectedPatient && (
                      <div className="p-2 bg-emerald-50 rounded-lg border border-emerald-200 text-[11px] text-emerald-900 flex items-start justify-between">
                        <div>
                          <div className="font-semibold">{selectedPatient.name}</div>
                          <div className="text-emerald-700">
                            DOB: {selectedPatient.dob} • Gender: {selectedPatient.gender} • Phone: {selectedPatient.phone}
                          </div>
                          {selectedPatient.chronic_conditions && selectedPatient.chronic_conditions.length > 0 && (
                            <div className="text-emerald-800 mt-0.5">
                              Rx Profile: {selectedPatient.chronic_conditions.join(', ')}
                            </div>
                          )}
                        </div>
                        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="Customer Name (optional)"
                      value={walkInName}
                      onChange={(e) => setWalkInName(e.target.value)}
                      className="px-2.5 py-2 sm:py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                    <input
                      type="tel"
                      placeholder="M-Pesa / Phone (optional)"
                      value={walkInPhone}
                      onChange={(e) => setWalkInPhone(e.target.value)}
                      className="px-2.5 py-2 sm:py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                )}
              </div>

              {/* Cart Items List */}
              <div className="p-3 divide-y divide-slate-100 max-h-[260px] overflow-y-auto">
                {cart.length === 0 ? (
                  <div className="py-12 text-center text-slate-400">
                    <ShoppingCart className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    <p className="text-xs">Counter register is empty.</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Select items on the left to add to sale.
                    </p>
                  </div>
                ) : (
                  cart.map((item) => (
                    <div key={item.inventory_id} className="py-2.5 first:pt-0 last:pb-0 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1">
                          <div className="text-xs font-bold text-slate-900 leading-tight">
                            {item.brand_name}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {item.strength} • Batch: {item.batch_number}
                          </div>
                        </div>

                        {/* Line subtotal */}
                        <div className="text-right">
                          <div className="text-xs font-bold font-mono text-slate-900">
                            KES {item.subtotal_kes.toLocaleString()}
                          </div>
                        </div>
                      </div>

                      {/* Controls: Price Edit + Qty + Remove */}
                      <div className="flex items-center justify-between text-xs pt-1">
                        {/* Unit price with Admin Override */}
                        <div className="flex items-center gap-1.5">
                          {editingPriceItemId === item.inventory_id ? (
                            <div className="flex items-center gap-1 bg-amber-50 p-1 rounded border border-amber-300">
                              <span className="text-[10px] font-mono text-slate-600">KES</span>
                              <input
                                type="number"
                                min="0"
                                value={customPriceInput}
                                onChange={(e) => setCustomPriceInput(e.target.value)}
                                className="w-16 px-1 py-0.5 text-xs font-mono border border-slate-300 rounded bg-white"
                                autoFocus
                              />
                              <button
                                onClick={() => handleSaveItemPrice(item.inventory_id)}
                                className="p-0.5 text-emerald-700 hover:bg-emerald-100 rounded"
                                title="Apply customized unit price"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => setEditingPriceItemId(null)}
                                className="p-0.5 text-slate-400 hover:bg-slate-200 rounded"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleStartEditPrice(item)}
                              className="inline-flex items-center gap-1 text-[11px] text-slate-600 hover:text-emerald-700 bg-slate-100 hover:bg-emerald-50 px-1.5 py-0.5 rounded transition-colors"
                              title="Click to edit unit price for this sale (Admin privilege)"
                            >
                              <span>@ KES {item.unit_price_kes}</span>
                              <Edit2 className="w-2.5 h-2.5 opacity-60" />
                            </button>
                          )}
                        </div>

                        {/* Quantity Stepper */}
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => handleUpdateQuantity(item.inventory_id, -1)}
                            aria-label="Decrease quantity"
                            className="min-h-[34px] min-w-[34px] sm:min-h-[24px] sm:min-w-[24px] rounded bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center font-bold text-xs cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                          </button>
                          <span className="w-7 text-center font-mono tabular-nums font-bold text-xs text-slate-900">
                            {item.quantity}
                          </span>
                          <button
                            onClick={() => handleUpdateQuantity(item.inventory_id, 1)}
                            aria-label="Increase quantity"
                            className="min-h-[34px] min-w-[34px] sm:min-h-[24px] sm:min-w-[24px] rounded bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center font-bold text-xs cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                          </button>
                          <button
                            onClick={() => handleRemoveFromCart(item.inventory_id)}
                            className="min-h-[34px] min-w-[34px] sm:min-h-[24px] sm:min-w-[24px] flex items-center justify-center text-slate-400 hover:text-rose-600 ml-1 cursor-pointer"
                            title="Remove item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Pricing & Adjustments */}
              {cart.length > 0 && (
                <div className="p-3 bg-slate-50 border-t border-slate-200 space-y-2 text-xs">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Subtotal:</span>
                    <span className="font-mono font-semibold">KES {subtotalKes.toLocaleString()}</span>
                  </div>

                  {/* Discount row */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600 flex items-center gap-1">
                      <Percent className="w-3 h-3 text-slate-400" />
                      Discount (KES):
                    </span>
                    <input
                      type="number"
                      min="0"
                      max={subtotalKes}
                      value={discountKes === 0 ? '' : discountKes}
                      placeholder="0"
                      onChange={(e) => setDiscountKes(Math.max(0, parseFloat(e.target.value) || 0))}
                      className="w-24 px-2 py-0.5 text-right font-mono border border-slate-300 rounded bg-white text-xs"
                    />
                  </div>

                  {/* VAT toggle */}
                  <div className="flex items-center justify-between text-slate-600">
                    <span className="flex items-center gap-1">
                      <span>VAT Rate:</span>
                    </span>
                    <div className="flex items-center gap-1 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setTaxRate(0)}
                        className={`px-2 py-0.5 rounded border ${
                          taxRate === 0
                            ? 'bg-slate-900 text-white border-slate-900 font-bold'
                            : 'bg-white text-slate-600 border-slate-200'
                        }`}
                      >
                        0% (Rx Exempt)
                      </button>
                      <button
                        type="button"
                        onClick={() => setTaxRate(16)}
                        className={`px-2 py-0.5 rounded border ${
                          taxRate === 16
                            ? 'bg-slate-900 text-white border-slate-900 font-bold'
                            : 'bg-white text-slate-600 border-slate-200'
                        }`}
                      >
                        16% Standard
                      </button>
                    </div>
                  </div>

                  {taxRate > 0 && (
                    <div className="flex items-center justify-between text-slate-600">
                      <span>VAT (16%):</span>
                      <span className="font-mono">KES {taxAmountKes.toLocaleString()}</span>
                    </div>
                  )}

                  {/* Grand Total */}
                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                    <div>
                      <span className="text-xs uppercase font-bold text-slate-500 tracking-wider">
                        Amount Payable
                      </span>
                    </div>
                    <div className="text-xl font-black font-mono text-emerald-700">
                      KES {grandTotalKes.toLocaleString()}
                    </div>
                  </div>
                </div>
              )}

              {/* Payment Tender Section */}
              {cart.length > 0 && (
                <form ref={posFormHook.formRef} noValidate onSubmit={handleCompleteSale} className="p-3 border-t border-slate-200 bg-white space-y-3">
                  <div className="text-xs font-bold text-slate-700">Payment Tender:</div>

                  <FormBannerError message={posFormHook.fieldErrors.form} />

                  {/* Payment Method Tabs */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentMethod('mpesa');
                        posFormHook.resetFormState();
                      }}
                      className={`p-2 min-h-[44px] rounded-lg border text-xs font-semibold flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                        paymentMethod === 'mpesa'
                          ? 'bg-emerald-50 text-emerald-900 border-emerald-500 shadow-xs'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Smartphone className="w-4 h-4 text-emerald-600" />
                      <span>M-Pesa</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPaymentMethod('cash');
                        posFormHook.resetFormState();
                      }}
                      className={`p-2 min-h-[44px] rounded-lg border text-xs font-semibold flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                        paymentMethod === 'cash'
                          ? 'bg-amber-50 text-amber-900 border-amber-500 shadow-xs'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Banknote className="w-4 h-4 text-amber-600" />
                      <span>Cash</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPaymentMethod('card');
                        posFormHook.resetFormState();
                      }}
                      className={`p-2 min-h-[44px] rounded-lg border text-xs font-semibold flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                        paymentMethod === 'card'
                          ? 'bg-blue-50 text-blue-900 border-blue-500 shadow-xs'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <CreditCard className="w-4 h-4 text-blue-600" />
                      <span>Card</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPaymentMethod('insurance');
                        posFormHook.resetFormState();
                      }}
                      className={`p-2 min-h-[44px] rounded-lg border text-xs font-semibold flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                        paymentMethod === 'insurance'
                          ? 'bg-purple-50 text-purple-900 border-purple-500 shadow-xs'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <ShieldCheck className="w-4 h-4 text-purple-600" />
                      <span>Insurance</span>
                    </button>
                  </div>

                  {/* Payment Details Form */}
                  {paymentMethod === 'mpesa' && (
                    <div className="space-y-2 p-2.5 bg-emerald-50/50 rounded-lg border border-emerald-100 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-emerald-900">M-Pesa STK / Till</span>
                        <span className="text-[10px] text-emerald-700">AfyaCare Chemist Till</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] text-slate-500 block mb-0.5">Phone Number</label>
                          <input
                            type="text"
                            name="mpesaPhone"
                            placeholder="07XX XXX XXX"
                            value={mpesaPhone}
                            onChange={(e) => {
                              setMpesaPhone(e.target.value);
                              posFormHook.clearFieldError('mpesaPhone');
                            }}
                            className={getInputErrorClass(
                              !!posFormHook.fieldErrors.mpesaPhone,
                              'w-full px-2 py-1.5 border rounded bg-white text-xs font-mono outline-none',
                              'border-slate-300'
                            )}
                          />
                          <FormFieldError message={posFormHook.fieldErrors.mpesaPhone} />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-500 block mb-0.5">M-Pesa Ref (Optional)</label>
                          <input
                            type="text"
                            placeholder="e.g. QGK92HY5PL"
                            value={mpesaRef}
                            onChange={(e) => setMpesaRef(e.target.value.toUpperCase())}
                            className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white text-xs font-mono"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {paymentMethod === 'cash' && (
                    <div className="space-y-2 p-2.5 bg-amber-50/50 rounded-lg border border-amber-100 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-amber-900">Cash Received & Change Calculator</span>
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-500 block mb-0.5">Cash Tendered (KES)</label>
                        <input
                          type="number"
                          name="cashTendered"
                          placeholder={`Enter amount e.g. ${grandTotalKes}`}
                          value={cashTendered}
                          onChange={(e) => {
                            setCashTendered(e.target.value);
                            posFormHook.clearFieldError('cashTendered');
                          }}
                          className={getInputErrorClass(
                            !!posFormHook.fieldErrors.cashTendered,
                            'w-full px-2.5 py-1.5 border rounded bg-white text-sm font-mono font-bold outline-none',
                            'border-slate-300'
                          )}
                        />
                        <FormFieldError message={posFormHook.fieldErrors.cashTendered} />
                      </div>

                      {/* Quick preset cash buttons */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => {
                            setCashTendered(grandTotalKes.toString());
                            posFormHook.clearFieldError('cashTendered');
                          }}
                          className="px-2 py-0.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-800 text-[10px] font-mono cursor-pointer"
                        >
                          Exact (KES {grandTotalKes})
                        </button>
                        {[500, 1000, 2000, 5000].map((amt) => (
                          amt >= grandTotalKes && (
                            <button
                              key={amt}
                              type="button"
                              onClick={() => {
                                setCashTendered(amt.toString());
                                posFormHook.clearFieldError('cashTendered');
                              }}
                              className="px-2 py-0.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-800 text-[10px] font-mono cursor-pointer"
                            >
                              KES {amt}
                            </button>
                          )
                        ))}
                      </div>

                      {tenderedNum > 0 && (
                        <div className="p-2 bg-white rounded border border-amber-200 flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-600">Change Due to Customer:</span>
                          <span
                            className={`font-mono text-sm font-bold ${
                              tenderedNum < grandTotalKes ? 'text-rose-600' : 'text-emerald-700'
                            }`}
                          >
                            {tenderedNum < grandTotalKes
                              ? `Short by KES ${(grandTotalKes - tenderedNum).toLocaleString()}`
                              : `KES ${changeDueKes.toLocaleString()}`}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {paymentMethod === 'insurance' && (
                    <div className="space-y-2 p-2.5 bg-purple-50/50 rounded-lg border border-purple-100 text-xs">
                      <div>
                        <label className="text-[10px] text-slate-500 block mb-0.5">Insurance Provider</label>
                        <select
                          value={insuranceProvider}
                          onChange={(e) => setInsuranceProvider(e.target.value)}
                          className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-xs"
                        >
                          <option value="NHIF / Social Health Authority (SHA)">NHIF / Social Health Authority (SHA)</option>
                          <option value="Jubilee Health Insurance">Jubilee Health Insurance</option>
                          <option value="AAR Insurance Kenya">AAR Insurance Kenya</option>
                          <option value="APA Insurance">APA Insurance</option>
                          <option value="CIC General Insurance">CIC General Insurance</option>
                          <option value="Madison Insurance">Madison Insurance</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-500 block mb-0.5">Member / Policy No.</label>
                        <input
                          type="text"
                          placeholder="e.g. SHA-908122-01"
                          value={insuranceMemberNo}
                          onChange={(e) => setInsuranceMemberNo(e.target.value)}
                          className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-xs font-mono"
                        />
                      </div>
                    </div>
                  )}

                  {paymentMethod === 'card' && (
                    <div className="space-y-1 p-2.5 bg-blue-50/50 rounded-lg border border-blue-100 text-xs">
                      <span className="text-[10px] text-slate-500 block">POS Card Reader Reference</span>
                      <input
                        type="text"
                        placeholder="Swipe on terminal; ref e.g. STANBIC-POS-449"
                        value={mpesaRef}
                        onChange={(e) => setMpesaRef(e.target.value)}
                        className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-xs font-mono"
                      />
                    </div>
                  )}

                  {/* Checkout Submit Button */}
                  <div className="w-full [&>div]:items-stretch">
                    <FormSubmitButton
                      type="submit"
                      isSubmitting={posFormHook.isSubmitting}
                      isSlow={posFormHook.isSlow}
                      label={`Complete Sale & Print Receipt (KES ${grandTotalKes.toLocaleString()})`}
                      loadingLabel="Processing Sale & Deducting Stock..."
                      icon={<Printer className="w-4 h-4" />}
                      className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    />
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: SALES REGISTER / DAY BOOK */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          {/* Day Book Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
              <div className="text-xs text-slate-500 flex items-center justify-between">
                <span>Total Gross Sales</span>
                <Receipt className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-xl font-black font-mono text-slate-900 mt-1">
                KES {totalGrossToday.toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">{salesHistory.length} total receipts</div>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
              <div className="text-xs text-slate-500 flex items-center justify-between">
                <span>M-Pesa Receipts</span>
                <Smartphone className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="text-xl font-black font-mono text-emerald-600 mt-1">
                KES {totalMpesaToday.toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Direct Safaricom Settlement</div>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
              <div className="text-xs text-slate-500 flex items-center justify-between">
                <span>Cash in Drawer</span>
                <Banknote className="w-4 h-4 text-amber-500" />
              </div>
              <div className="text-xl font-black font-mono text-amber-600 mt-1">
                KES {totalCashToday.toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Physical cash collected</div>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
              <div className="text-xs text-slate-500 flex items-center justify-between">
                <span>Insurance Claims</span>
                <ShieldCheck className="w-4 h-4 text-purple-500" />
              </div>
              <div className="text-xl font-black font-mono text-purple-600 mt-1">
                KES {totalInsuranceToday.toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Authorized insurance bills</div>
            </div>
          </div>

          {/* Search & Filter Bar */}
          <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search by Receipt No, Customer Name, M-Pesa Ref..."
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-900"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500">Method:</span>
              <select
                value={historyPaymentFilter}
                onChange={(e) => setHistoryPaymentFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">All Payment Methods</option>
                <option value="mpesa">M-Pesa</option>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
                <option value="insurance">Insurance</option>
              </select>
              <button
                onClick={loadSalesHistory}
                className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg border border-slate-200 bg-white"
                title="Refresh history"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingHistory ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Sales History Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            {isLoadingHistory ? (
              <div className="py-16 text-center text-slate-400 text-xs">
                <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
                Loading sales register...
              </div>
            ) : filteredSalesHistory.length === 0 ? (
              <div className="py-16 text-center text-slate-400 text-xs">
                <Receipt className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                No sales records found.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
                      <th className="px-4 py-3">Receipt #</th>
                      <th className="px-4 py-3">Date & Time</th>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Items Sold</th>
                      <th className="px-4 py-3">Payment Method</th>
                      <th className="px-4 py-3">Cashier</th>
                      <th className="px-4 py-3 text-right">Total (KES)</th>
                      <th className="px-4 py-3 text-center">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredSalesHistory.map((sale) => (
                      <tr key={sale.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-3 font-mono font-bold text-slate-900">
                          {sale.receipt_number}
                        </td>
                        <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                          {new Date(sale.created_at).toLocaleString('en-GB', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">
                            {sale.patient_name || 'Walk-In'}
                          </div>
                          {sale.patient_phone && (
                            <div className="text-[10px] text-slate-400 font-mono">
                              {sale.patient_phone}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          <span className="font-semibold text-slate-800">
                            {sale.items.length} items
                          </span>{' '}
                          ({sale.items.reduce((s, i) => s + i.quantity, 0)} units)
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                              sale.payment_method === 'mpesa'
                                ? 'bg-emerald-100 text-emerald-800'
                                : sale.payment_method === 'cash'
                                ? 'bg-amber-100 text-amber-800'
                                : sale.payment_method === 'insurance'
                                ? 'bg-purple-100 text-purple-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {sale.payment_method}
                            {sale.mpesa_reference && (
                              <span className="font-mono text-[9px] lowercase opacity-80">
                                ({sale.mpesa_reference})
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-500">
                          {sale.cashier_name}
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-slate-900 text-right">
                          <span className={sale.is_reversed ? 'line-through text-slate-400' : ''}>
                            KES {sale.total_kes.toLocaleString()}
                          </span>
                          {sale.is_reversed && (
                            <div className="text-[10px] font-sans font-semibold text-rose-700">Reversed</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => {
                                setCompletedSale(sale);
                                setShowReceiptModal(true);
                              }}
                              className="p-1.5 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 rounded transition-colors"
                              title="Print / View Receipt"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            {!sale.is_reversed && ['admin', 'pharmacist', 'pharmTech'].includes(currentUser.role) && (
                              <button
                                onClick={async () => {
                                  try {
                                    await api.reversePosSale(sale.id, 'Reversed from POS Sales Register');
                                    setPosNotice({ type: 'success', message: `Receipt ${sale.receipt_number} reversed and stock restored.` });
                                    loadInventoryData();
                                    loadSalesHistory();
                                    onRefresh();
                                  } catch (err: any) {
                                    setPosNotice({
                                      type: 'error',
                                      message: sanitizeFriendlyErrorMessage(err?.message) || 'Could not reverse sale. Please try again.',
                                    });
                                  }
                                }}
                                className="px-2 py-1 text-[10px] font-semibold text-rose-700 hover:bg-rose-50 rounded border border-rose-200 transition-colors cursor-pointer"
                                title="Reverse / void sale and restore inventory"
                              >
                                Reverse
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* RECEIPT MODAL (Thermal / Professional Print) */}
      {showReceiptModal && completedSale && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white shadow-2xl w-full max-h-[92dvh] flex flex-col border border-slate-200 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            {/* Modal Header */}
            <div className="p-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <span className="font-bold text-sm text-slate-900">Sale Completed</span>
              </div>
              <button
                onClick={() => setShowReceiptModal(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Printable Receipt Canvas */}
            <div className="p-5 overflow-y-auto font-mono text-xs text-slate-800 space-y-3 bg-white print:p-0">
              {/* Receipt Header */}
              <div className="text-center space-y-1 border-b border-dashed border-slate-300 pb-3">
                <h2 className="text-base font-black tracking-tight text-slate-900 uppercase">
                  {completedSale.pharmacy_name || 'AfyaCare Chemist'}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {activePharmacy?.address || 'Kenyatta Avenue, Nairobi'}
                </p>
                <p className="text-[10px] text-slate-400">
                  PPB Reg: {activePharmacy?.registration_number || 'PPB/RET/2023/04481'} • KRA PIN: P051982110Z
                </p>
                <p className="text-[10px] text-slate-400">Tel: {activePharmacy?.phone || '+254 20 790 1100'}</p>
              </div>

              {/* Transaction Metadata */}
              <div className="text-[11px] space-y-0.5 border-b border-dashed border-slate-300 pb-2">
                <div className="flex justify-between">
                  <span>RECEIPT NO:</span>
                  <span className="font-bold">{completedSale.receipt_number}</span>
                </div>
                <div className="flex justify-between">
                  <span>DATE:</span>
                  <span>{new Date(completedSale.created_at).toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span>CASHIER:</span>
                  <span>{completedSale.cashier_name}</span>
                </div>
                <div className="flex justify-between">
                  <span>CUSTOMER:</span>
                  <span className="font-semibold">{completedSale.patient_name || 'Walk-In Customer'}</span>
                </div>
                {completedSale.patient_phone && (
                  <div className="flex justify-between">
                    <span>PHONE:</span>
                    <span>{completedSale.patient_phone}</span>
                  </div>
                )}
              </div>

              {/* Items Line Breakdown */}
              <div className="space-y-1.5 border-b border-dashed border-slate-300 pb-3">
                <div className="flex justify-between text-[10px] font-bold text-slate-500 uppercase">
                  <span>Description</span>
                  <span>Qty × Price = Total</span>
                </div>
                {completedSale.items.map((item, idx) => (
                  <div key={idx} className="text-[11px] space-y-0.5">
                    <div className="font-bold text-slate-900 leading-tight">
                      {item.brand_name} {item.strength ? `(${item.strength})` : ''}
                    </div>
                    <div className="flex justify-between text-slate-500 text-[10px]">
                      <span>Batch: {item.batch_number}</span>
                      <span>
                        {item.quantity} × KES {item.unit_price_kes} ={' '}
                        <strong className="text-slate-900">KES {item.subtotal_kes.toLocaleString()}</strong>
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Financial Summary */}
              <div className="space-y-1 text-xs border-b border-dashed border-slate-300 pb-2">
                <div className="flex justify-between">
                  <span>SUBTOTAL:</span>
                  <span>KES {completedSale.subtotal_kes.toLocaleString()}</span>
                </div>
                {completedSale.discount_kes > 0 && (
                  <div className="flex justify-between text-rose-600">
                    <span>DISCOUNT:</span>
                    <span>- KES {completedSale.discount_kes.toLocaleString()}</span>
                  </div>
                )}
                {completedSale.tax_kes > 0 && (
                  <div className="flex justify-between">
                    <span>VAT (16%):</span>
                    <span>KES {completedSale.tax_kes.toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-black text-slate-900 pt-1">
                  <span>TOTAL PAID:</span>
                  <span>KES {completedSale.total_kes.toLocaleString()}</span>
                </div>
              </div>

              {/* Payment Details */}
              <div className="text-[11px] space-y-0.5 border-b border-dashed border-slate-300 pb-2">
                <div className="flex justify-between uppercase">
                  <span>PAYMENT METHOD:</span>
                  <span className="font-bold">{completedSale.payment_method}</span>
                </div>
                {completedSale.mpesa_reference && (
                  <div className="flex justify-between">
                    <span>M-PESA REF:</span>
                    <span className="font-bold">{completedSale.mpesa_reference}</span>
                  </div>
                )}
                {completedSale.cash_tendered_kes !== undefined && (
                  <>
                    <div className="flex justify-between">
                      <span>CASH TENDERED:</span>
                      <span>KES {completedSale.cash_tendered_kes.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between font-bold text-emerald-700">
                      <span>CHANGE GIVEN:</span>
                      <span>KES {(completedSale.change_returned_kes || 0).toLocaleString()}</span>
                    </div>
                  </>
                )}
                {completedSale.insurance_provider && (
                  <div className="flex justify-between">
                    <span>INSURANCE:</span>
                    <span>{completedSale.insurance_provider}</span>
                  </div>
                )}
              </div>

              {/* Regulatory Notice & Barcode simulation */}
              <div className="text-center pt-2 space-y-1 text-[10px] text-slate-500">
                <p>Pharmacy & Poisons Board Rules Apply</p>
                <p>Medicines once dispensed cannot be returned.</p>
                <div className="font-mono text-center tracking-widest text-[9px] pt-1 text-slate-400">
                  ||| | ||||| || |||||| | || |||||
                </div>
                <p className="text-[9px] text-slate-400">Thank you for your visit!</p>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
              <button
                onClick={() => setShowReceiptModal(false)}
                className="px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Close & Next Sale
              </button>
              <button
                onClick={() => window.print()}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Official Receipt</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
