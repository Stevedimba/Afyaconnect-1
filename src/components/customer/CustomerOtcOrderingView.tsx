import React, { useState, useEffect } from 'react';
import {
  Pill,
  Search,
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  CheckCircle2,
  AlertCircle,
  Truck,
  Building2,
  Phone,
  CreditCard,
  ShieldCheck,
  Package,
  X,
  Briefcase,
  Clock,
} from 'lucide-react';
import {
  PharmacyTenant,
  InventoryItem,
  CustomerOrder,
  CustomerProfile,
  UserSession,
  CorporateEligibilityCheckResult,
} from '../../types';
import { api } from '../../services/api';
import { KlinikPaymentDetailsCard } from './KlinikPaymentDetailsCard';
import { ContextualPrivacyNoticeCard } from './ContextualPrivacyNoticeCard';

interface CustomerOtcOrderingViewProps {
  customer: CustomerProfile | null;
  currentUser: UserSession;
  selectedPharmacy: PharmacyTenant | null;
  allPharmacies: PharmacyTenant[];
  onSelectPharmacy: (pharmacy: PharmacyTenant) => void;
  onNavigate: (tabId: string, options?: { rxMode?: 'upload' | 'history'; ticketId?: string; orderId?: string }) => void;
}

interface CartItem {
  inventory: InventoryItem;
  quantity: number;
}

export const CustomerOtcOrderingView: React.FC<CustomerOtcOrderingViewProps> = ({
  customer,
  currentUser,
  selectedPharmacy,
  allPharmacies,
  onSelectPharmacy,
  onNavigate,
}) => {
  const [remotePharmacies, setRemotePharmacies] = useState<PharmacyTenant[]>([]);

  const pharmacyFacilities = React.useMemo(() => {
    const byId = new Map<string, PharmacyTenant>();
    for (const p of [...remotePharmacies, ...allPharmacies]) {
      const st = String(p.status || '').trim().toLowerCase();
      const appSt = String(p.approval_status || '').trim().toLowerCase();
      if (
        p.id &&
        (p.facility_type || 'pharmacy') !== 'professional_centre' &&
        st === 'active' &&
        (!appSt || appSt === 'approved') &&
        !byId.has(p.id)
      ) {
        byId.set(p.id, p);
      }
    }
    return Array.from(byId.values());
  }, [remotePharmacies, allPharmacies]);

  const [activePharmacy, setActivePharmacy] = useState<PharmacyTenant | null>(
    selectedPharmacy && (selectedPharmacy.facility_type || 'pharmacy') === 'pharmacy'
      ? selectedPharmacy
      : pharmacyFacilities[0] || null
  );
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [deliveryType, setDeliveryType] = useState<'delivery' | 'pickup'>('delivery');
  const [deliveryAddress, setDeliveryAddress] = useState(
    customer?.physical_address || `${customer?.town || 'Westlands'}, ${customer?.county || 'Nairobi'}`
  );
  const [mpesaPhone, setMpesaPhone] = useState(customer?.phone || currentUser.phone || '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isVerifyingManualCode, setIsVerifyingManualCode] = useState(false);
  const [manualCodeError, setManualCodeError] = useState<string | null>(null);
  const [pendingManualOrderId, setPendingManualOrderId] = useState<string | null>(null);
  const [orderAwaitingVerification, setOrderAwaitingVerification] = useState<any>(null);
  const [stkSucceeded, setStkSucceeded] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState<any>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const resolved = customer?.phone || currentUser.phone || '';
    if (resolved) {
      setMpesaPhone((prev) => prev || resolved);
    }
  }, [customer?.phone, currentUser.phone]);

  // Corporate billing state
  const [billingMode, setBillingMode] = useState<'personal' | 'corporate'>('personal');
  const [corpPhone, setCorpPhone] = useState(customer?.phone || currentUser.phone || '');
  const [corpEmail, setCorpEmail] = useState(customer?.email || currentUser.email || '');
  const [corpChecking, setCorpChecking] = useState(false);
  const [corpEligibility, setCorpEligibility] = useState<CorporateEligibilityCheckResult | null>(null);
  const [copayRef, setCopayRef] = useState('');

  useEffect(() => {
    let mounted = true;
    api
      .getCustomerPharmacies()
      .then((list) => {
        if (mounted && Array.isArray(list)) setRemotePharmacies(list);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const selectedPharmacyId =
    selectedPharmacy && (selectedPharmacy.facility_type || 'pharmacy') !== 'professional_centre'
      ? selectedPharmacy.id
      : '';

  useEffect(() => {
    if (selectedPharmacy && (selectedPharmacy.facility_type || 'pharmacy') !== 'professional_centre') {
      setActivePharmacy((prev) => (prev?.id === selectedPharmacy.id ? prev : selectedPharmacy));
    } else if (pharmacyFacilities.length > 0) {
      setActivePharmacy((prev) =>
        prev && pharmacyFacilities.some((p) => p.id === prev.id) ? prev : pharmacyFacilities[0]
      );
    }
  }, [selectedPharmacyId, selectedPharmacy, pharmacyFacilities]);

  const activePharmacyId = activePharmacy?.id || '';

  useEffect(() => {
    if (activePharmacyId) {
      loadInventory(activePharmacyId);
    }
  }, [activePharmacyId]);

  const [inventoryLoading, setInventoryLoading] = useState(false);
  const [inventoryError, setInventoryError] = useState<string | null>(null);

  const loadInventory = async (pharmacyId: string) => {
    setInventoryLoading(true);
    setInventoryError(null);
    try {
      const items = await api.getCustomerPharmacyInventory(pharmacyId);
      setInventory(items);
    } catch (err: any) {
      console.error('Failed to load pharmacy inventory:', err);
      setInventoryError(err?.message || 'Failed to load pharmacy inventory.');
      setInventory([]);
    } finally {
      setInventoryLoading(false);
    }
  };

  const addToCart = (item: InventoryItem) => {
    setPendingManualOrderId(null);
    setManualCodeError(null);
    setStkSucceeded(false);
    setCart((prev) => {
      const existing = prev.find((c) => c.inventory.id === item.id);
      if (existing) {
        return prev.map((c) =>
          c.inventory.id === item.id ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [...prev, { inventory: item, quantity: 1 }];
    });
  };

  const updateQuantity = (itemId: string, delta: number) => {
    setPendingManualOrderId(null);
    setManualCodeError(null);
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.inventory.id === itemId) {
            const newQty = c.quantity + delta;
            return newQty > 0 ? { ...c, quantity: newQty } : null;
          }
          return c;
        })
        .filter(Boolean) as CartItem[]
    );
  };

  const removeFromCart = (itemId: string) => {
    setPendingManualOrderId(null);
    setManualCodeError(null);
    setCart((prev) => prev.filter((c) => c.inventory.id !== itemId));
  };

  // 4-Line Customer Billing Architecture:
  // 1. Product fees as shared by pharmacy
  const productFees = cart.reduce(
    (sum, item) => sum + (item.inventory.price ?? item.inventory.unit_price_kes ?? 0) * item.quantity,
    0
  );
  // 2. Delivery fees to be paid to the rider
  const deliveryFee = deliveryType === 'delivery' ? activePharmacy?.delivery_fee || 150 : 0;
  // 3. Service fee KES 30 to be paid to AfyaConnect
  const serviceFee = 30;
  // 4. Total bill
  const totalAmount = productFees + deliveryFee + serviceFee;

  const handleVerifyCorporateCoverage = async () => {
    if (!activePharmacy || cart.length === 0) return;
    if (!corpPhone.trim() && !corpEmail.trim()) {
      setErrorMessage('Enter your corporate phone number or work email to verify coverage.');
      return;
    }
    setCorpChecking(true);
    setErrorMessage(null);
    try {
      const res = await api.verifyCorporateEligibility({
        facility_id: activePharmacy.id,
        service_category: 'otc_medicines',
        gross_amount_kes: totalAmount,
        phone: corpPhone.trim() || undefined,
        email: corpEmail.trim() || undefined,
      });
      setCorpEligibility(res);
    } catch (err: any) {
      setErrorMessage(err.message || 'Corporate eligibility check failed.');
      setCorpEligibility(null);
    } finally {
      setCorpChecking(false);
    }
  };

  const handleCheckoutWithPayment = async (
    paymentRef: string,
    paymentMethod: 'mpesa' | 'bank' | 'corporate'
  ) => {
    if (!activePharmacy) return;
    if (cart.length === 0) {
      setErrorMessage('Your cart is empty');
      return;
    }
    if (deliveryType === 'delivery' && !deliveryAddress.trim()) {
      setErrorMessage('Please provide a delivery address in Kenya');
      return;
    }

    if (paymentMethod === 'corporate') {
      if (!corpEligibility?.eligible) {
        setErrorMessage(
          corpEligibility?.reason_message ||
            'Verify corporate membership eligibility before settling via corporate account.'
        );
        return;
      }
      if (corpEligibility.customer_copay_kes > 0 && !copayRef.trim() && !paymentRef.trim()) {
        setErrorMessage(
          `Customer co-payment of KES ${corpEligibility.customer_copay_kes.toLocaleString()} is required alongside corporate settlement.`
        );
        return;
      }
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    const checkoutIdempotencyKey = `otc-${currentUser.id}-${activePharmacy.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      const order = await api.createCustomerOrder({
        customer_id: currentUser.id,
        pharmacy_id: activePharmacy.id,
        order_type: 'otc',
        idempotency_key: checkoutIdempotencyKey,
        items: cart.map((c) => {
          const price = c.inventory.price ?? c.inventory.unit_price_kes ?? 0;
          return {
            item_id: c.inventory.id,
            medicine_name: c.inventory.name || c.inventory.brand_name || 'Medicine',
            quantity: c.quantity,
            unit_price: price,
            total_price: price * c.quantity,
            requires_prescription: c.inventory.requires_prescription ?? c.inventory.is_prescription_required ?? false,
          };
        }),
        delivery_type: deliveryType,
        delivery_address: deliveryType === 'delivery' ? deliveryAddress : undefined,
        product_fees_kes: productFees,
        subtotal_kes: productFees,
        delivery_fee: deliveryFee,
        delivery_fee_kes: deliveryFee,
        service_fee_kes: serviceFee,
        total_amount: totalAmount,
        total_kes: totalAmount,
        notes:
          paymentMethod === 'corporate'
            ? `Customer OTC order (${corpEligibility?.organization_name} Corporate Billing)`
            : `Customer OTC order via web portal. ${
                paymentMethod === 'bank'
                  ? `Paid via DTB Bank (A/c 0982834001, Ref: ${paymentRef})`
                  : `M-Pesa payment to ${paymentRef || mpesaPhone}`
              }`,
      });

      const resolvedRef =
        paymentMethod === 'corporate'
          ? copayRef.trim() || paymentRef || undefined
          : paymentMethod === 'bank'
          ? `DTB-${paymentRef}`
          : paymentRef || mpesaPhone;

      const paymentRes = await api.payCustomerOrder(
        order.id,
        resolvedRef,
        paymentMethod === 'corporate'
          ? {
              payment_method: 'corporate',
              corporate_phone: corpPhone.trim() || undefined,
              corporate_email: corpEmail.trim() || undefined,
              corporate_client_id: corpEligibility?.corporate_client_id,
              copay_reference: copayRef.trim() || paymentRef || undefined,
            }
          : { payment_method: paymentMethod === 'bank' ? 'bank' : 'mpesa' }
      );
      setStkSucceeded(true);
      setOrderAwaitingVerification(null);
      setPendingManualOrderId(null);
      setManualCodeError(null);
      setOrderSuccess({
        ...paymentRes.order,
        mpesa_receipt:
          paymentRes.order.mpesa_receipt ||
          paymentRes.order.payment_reference ||
          (paymentMethod === 'bank' ? `DTB-${paymentRef}` : undefined),
      });
      setCart([]);
      setCorpEligibility(null);
      setCopayRef('');
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to complete order checkout');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleManualMpesaSubmit = async (code: string, phone: string) => {
    if (!activePharmacy) return;
    if (isVerifyingManualCode || isSubmitting) return;
    if (cart.length === 0) {
      setManualCodeError('Your cart is empty');
      return;
    }
    if (deliveryType === 'delivery' && !deliveryAddress.trim()) {
      setManualCodeError('Please provide a delivery address in Kenya');
      return;
    }

    const normalizedCode = String(code || '').replace(/\s+/g, '').trim().toUpperCase();
    if (!/^[A-Z0-9]{10}$/.test(normalizedCode)) {
      setManualCodeError('Enter the 10-character code from your M-Pesa SMS.');
      return;
    }
    const resolvedPhone = String(phone || currentUser.phone || mpesaPhone || '').trim();

    setIsVerifyingManualCode(true);
    setManualCodeError(null);
    setErrorMessage(null);
    try {
      let targetOrderId = pendingManualOrderId;
      let verifiedOrder: (CustomerOrder & { verificationMessage?: string }) | null = null;

      if (!targetOrderId) {
        const createdOrder = await api.createCustomerOrder({
          customer_id: currentUser.id,
          customer_name: currentUser.name,
          customer_phone: resolvedPhone || currentUser.phone,
          customer_email: currentUser.email,
          pharmacy_id: activePharmacy.id,
          order_type: 'otc',
          idempotency_key: `otc-manual-${currentUser.id}-${activePharmacy.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          items: cart.map((c) => {
            const price = c.inventory.price ?? c.inventory.unit_price_kes ?? 0;
            return {
              item_id: c.inventory.id,
              medicine_name: c.inventory.name || c.inventory.brand_name || 'Medicine',
              quantity: c.quantity,
              unit_price: price,
              total_price: price * c.quantity,
              requires_prescription: c.inventory.requires_prescription ?? c.inventory.is_prescription_required ?? false,
            };
          }),
          delivery_type: deliveryType,
          delivery_address: deliveryType === 'delivery' ? deliveryAddress : undefined,
          contact_phone: resolvedPhone,
          mpesa_code: normalizedCode,
          mpesa_phone: resolvedPhone,
          payment_method: 'manual_mpesa',
          payment_status: 'pending_verification',
          product_fees_kes: productFees,
          subtotal_kes: productFees,
          delivery_fee: deliveryFee,
          delivery_fee_kes: deliveryFee,
          service_fee_kes: serviceFee,
          total_amount: totalAmount,
          total_kes: totalAmount,
          notes: `Manual Lipa na M-Pesa (Paybill 756756 / Acc 500467) from ${resolvedPhone}`,
        });
        targetOrderId = createdOrder.id;

        if (
          createdOrder.payment_status === 'pending_verification' &&
          createdOrder.mpesa_code === normalizedCode
        ) {
          verifiedOrder = {
            ...createdOrder,
            verificationMessage:
              (createdOrder as any).__verificationMessage ||
              "Code received. We'll verify it and confirm your order shortly.",
          };
        } else {
          setPendingManualOrderId(createdOrder.id);
        }
      }

      if (!verifiedOrder && targetOrderId) {
        const verifyRes = await api.submitManualMpesaPayment(targetOrderId, {
          mpesa_code: normalizedCode,
          mpesa_phone: resolvedPhone,
        });
        verifiedOrder = {
          ...verifyRes.order,
          verificationMessage: verifyRes.message || "Code received. We'll verify it and confirm your order shortly.",
        };
      }

      if (verifiedOrder) {
        setOrderSuccess(null);
        setOrderAwaitingVerification(verifiedOrder);
        setPendingManualOrderId(null);
        setCart([]);
        setCorpEligibility(null);
        setCopayRef('');
      }
    } catch (err: any) {
      setManualCodeError(err.message || 'Failed to submit M-Pesa transaction code.');
    } finally {
      setIsVerifyingManualCode(false);
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    await handleCheckoutWithPayment(mpesaPhone, 'mpesa');
  };

  const categories = [
    'All',
    'Pain & Fever',
    'Cough & Cold',
    'Antibiotics',
    'Chronic Care',
    'Vitamins & Supplements',
    'First Aid',
  ];

  // Group by medicine name + batch_number so each product appears only once,
  // keeping only items with current_stock > 0 and status IN ('in_stock', 'low_stock')
  const groupedInventory = React.useMemo(() => {
    const byNameAndBatch = new Map<string, InventoryItem>();
    for (const item of inventory) {
      const stock = Number(item.current_stock ?? 0);
      const st = String(item.status || 'in_stock').trim().toLowerCase();
      if (stock <= 0 || (st !== 'in_stock' && st !== 'low_stock')) continue;
      const medName = String(item.name || item.brand_name || '').trim().toLowerCase();
      const batch = String(item.batch_number || '').trim().toLowerCase();
      const key = `${medName}::${batch}`;
      if (!byNameAndBatch.has(key)) {
        byNameAndBatch.set(key, item);
      }
    }
    return Array.from(byNameAndBatch.values());
  }, [inventory]);

  const filteredItems = groupedInventory.filter((item) => {
    const itemName = item.name || item.brand_name || '';
    const itemGeneric = item.generic_name || '';
    const itemBatch = item.batch_number || '';
    const itemStrength = item.strength || '';
    const itemCat = item.category || '';
    const qLower = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !qLower ||
      itemName.toLowerCase().includes(qLower) ||
      itemGeneric.toLowerCase().includes(qLower) ||
      itemBatch.toLowerCase().includes(qLower) ||
      itemStrength.toLowerCase().includes(qLower) ||
      itemCat.toLowerCase().includes(qLower);
    const matchesCategory =
      selectedCategory === 'All' ||
      itemCat.toLowerCase().includes(selectedCategory.toLowerCase());
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="space-y-6">
      {/* Top Header & Pharmacy Selector */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Pill className="w-5 h-5 text-emerald-600" />
            Order Medicines &amp; Healthcare Products
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Browse verified live dispensary stock, OTC essentials, and fast home delivery in Kenya.
          </p>
        </div>

        {/* Pharmacy Dropdown */}
        <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 p-2 rounded-xl">
          <Building2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="text-xs font-semibold text-slate-700 whitespace-nowrap">Ordering From:</span>
          <select
            value={activePharmacy?.id || ''}
            onChange={(e) => {
              const ph = pharmacyFacilities.find((p) => p.id === e.target.value);
              if (ph) {
                setActivePharmacy(ph);
                onSelectPharmacy(ph);
                setCorpEligibility(null);
              }
            }}
            className="text-xs font-bold text-slate-900 bg-transparent focus:outline-none cursor-pointer"
          >
            {pharmacyFacilities.map((ph) => (
              <option key={ph.id} value={ph.id}>
                {ph.name} ({ph.county || 'Nairobi'})
              </option>
            ))}
          </select>
        </div>
      </div>

      <ContextualPrivacyNoticeCard
        touchpoint="first_purchase"
        facilityId={activePharmacy?.id}
        facilityName={activePharmacy?.name}
      />

      {orderAwaitingVerification && (
        <div className="p-6 bg-amber-50 border border-amber-200 rounded-2xl space-y-4 animate-in fade-in">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 text-amber-950 font-bold text-sm">
              <Clock className="w-5 h-5 text-amber-600" />
              <span>Order #{orderAwaitingVerification.order_number || orderAwaitingVerification.id} — Awaiting Verification</span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
              Awaiting Verification
            </span>
          </div>
          <p className="text-xs text-amber-900">
            {orderAwaitingVerification.verificationMessage || "Code received. We'll verify it and confirm your order shortly."}
          </p>
          <div className="p-3 bg-white rounded-xl border border-amber-200 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <div>
              <span className="text-[10px] text-slate-500 block">M-Pesa Code</span>
              <span className="font-mono font-bold text-slate-900">{orderAwaitingVerification.mpesa_code}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block">Phone Used</span>
              <span className="font-mono font-semibold text-slate-800">{orderAwaitingVerification.mpesa_phone}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block">Order Total</span>
              <span className="font-bold text-slate-900">
                KES {(orderAwaitingVerification.total_amount ?? orderAwaitingVerification.total_kes ?? 0).toLocaleString()}
              </span>
            </div>
          </div>

          <div className="flex gap-3 pt-1">
            <button
              onClick={() => onNavigate('orders', { orderId: orderAwaitingVerification.id })}
              className="py-2 px-4 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold cursor-pointer"
            >
              Track Order Status
            </button>
            <button
              onClick={() => setOrderAwaitingVerification(null)}
              className="py-2 px-4 bg-white border border-amber-300 text-amber-900 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      )}

      {orderSuccess && (
        <div className="p-6 bg-emerald-50 border border-emerald-200 rounded-2xl space-y-4 animate-in fade-in">
          <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <span>Order #{orderSuccess.order_number} Confirmed &amp; Paid!</span>
          </div>
          <p className="text-xs text-emerald-800">
            Payment of <strong>KES {orderSuccess.total_amount.toLocaleString()}</strong> verified to Klinik Telehealth Limited.
            {orderSuccess.mpesa_receipt && ` (Receipt: ${orderSuccess.mpesa_receipt})`}
            The pharmacy dispensary is preparing your items.
          </p>

          <KlinikPaymentDetailsCard
            amount={orderSuccess.total_amount}
            referenceId={orderSuccess.order_number}
            isPaid={true}
            mpesaReceipt={orderSuccess.mpesa_receipt}
            compact={true}
          />

          <div className="flex gap-3 pt-2">
            <button
              onClick={() => onNavigate('orders', { orderId: orderSuccess.id })}
              className="py-2 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold cursor-pointer"
            >
              Track Order Status
            </button>
            <button
              onClick={() => setOrderSuccess(null)}
              className="py-2 px-4 bg-white border border-emerald-300 text-emerald-800 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      )}

      {/* Main Grid: Products Catalog (8 cols) + Cart & Checkout Drawer (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Products Column */}
        <div className="lg:col-span-8 space-y-4">
          {/* Search & Category Pills */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search medication name, generic name, paracetamol, amoxicillin..."
                className="w-full pl-10 pr-3.5 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Product Items Grid */}
          {inventoryError ? (
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-6 text-center text-xs text-rose-800">
              {inventoryError}
            </div>
          ) : inventoryLoading ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
              Loading live stock for {activePharmacy?.name || 'selected pharmacy'}...
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
              No in-stock medicines found{searchQuery.trim() ? ` matching "${searchQuery.trim()}"` : ''} for{' '}
              <strong>{activePharmacy?.name || 'this pharmacy'}</strong>.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
              {filteredItems.map((item) => {
                const inCart = cart.find((c) => c.inventory.id === item.id);
                const availableUnits = Number(item.current_stock ?? 0);
                const isLowStock = item.status === 'low_stock';

                return (
                  <div
                    key={item.id}
                    className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between hover:border-slate-300 transition-all"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-1 mb-2 flex-wrap">
                        <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {item.category}
                        </span>
                        <div className="flex items-center gap-1">
                          {isLowStock && (
                            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                              Low Stock
                            </span>
                          )}
                          {item.requires_prescription && (
                            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                              Rx Required
                            </span>
                          )}
                        </div>
                      </div>

                      <h4 className="font-bold text-slate-900 text-xs line-clamp-1">
                        {item.name || item.brand_name}
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {[item.generic_name, item.strength || item.form || item.dosage_form]
                          .filter(Boolean)
                          .join(' • ') || 'Standard'}
                      </p>
                      {item.batch_number && (
                        <p className="text-[10px] text-slate-400 mt-0.5 font-mono">
                          Batch: {item.batch_number}
                        </p>
                      )}

                      <div className="mt-2 text-xs font-extrabold text-slate-900">
                        KES {(item.price ?? item.unit_price_kes ?? 0).toLocaleString()}
                      </div>
                    </div>

                    <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between">
                      <span
                        className={`text-[11px] font-medium ${
                          isLowStock ? 'text-amber-700' : 'text-emerald-600'
                        }`}
                      >
                        {availableUnits > 0 ? `${availableUnits} in stock` : 'In Stock'}
                      </span>
                      {inCart ? (
                        <div className="flex items-center gap-1.5 bg-slate-100 rounded-lg p-1">
                          <button
                            onClick={() => updateQuantity(item.id, -1)}
                            className="w-5 h-5 rounded bg-white text-slate-700 flex items-center justify-center hover:bg-slate-200 cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="text-xs font-bold px-1.5">{inCart.quantity}</span>
                          <button
                            onClick={() => updateQuantity(item.id, 1)}
                            className="w-5 h-5 rounded bg-white text-slate-700 flex items-center justify-center hover:bg-slate-200 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => addToCart(item)}
                          className="py-1 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer shadow-xs"
                        >
                          Add to Cart
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Shopping Cart & Checkout Drawer (4 cols) */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs sticky top-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-emerald-600" />
                <h3 className="font-bold text-slate-900 text-sm">Your Order</h3>
              </div>
              <span className="text-xs font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                {cart.reduce((sum, c) => sum + c.quantity, 0)} items
              </span>
            </div>

            {cart.length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-xs">
                Your basket is empty. Select medicines from the catalog to build your order.
              </div>
            ) : (
              <div className="space-y-4 pt-3">
                {/* Cart Items List */}
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {cart.map((c) => (
                    <div
                      key={c.inventory.id}
                      className="p-2.5 bg-slate-50 rounded-xl border border-slate-200/80 flex items-center justify-between text-xs"
                    >
                      <div className="max-w-[150px]">
                        <div className="font-semibold text-slate-900 truncate">
                          {c.inventory.name || c.inventory.brand_name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {c.quantity} × KES {c.inventory.price ?? c.inventory.unit_price_kes ?? 0}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">
                          KES {(((c.inventory.price ?? c.inventory.unit_price_kes ?? 0)) * c.quantity).toLocaleString()}
                        </span>
                        <button
                          onClick={() => removeFromCart(c.inventory.id)}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Delivery Options */}
                <div className="pt-2 border-t border-slate-100 space-y-2.5">
                  <label className="block text-xs font-bold text-slate-800">Fulfillment Method</label>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setDeliveryType('delivery')}
                      className={`p-2 rounded-lg border text-center font-semibold cursor-pointer ${
                        deliveryType === 'delivery'
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      <Truck className="w-3.5 h-3.5 mx-auto mb-1 text-emerald-600" />
                      Home Delivery (+KES {activePharmacy?.delivery_fee || 150})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeliveryType('pickup')}
                      className={`p-2 rounded-lg border text-center font-semibold cursor-pointer ${
                        deliveryType === 'pickup'
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      <Building2 className="w-3.5 h-3.5 mx-auto mb-1 text-slate-600" />
                      Pharmacy Pickup (Free)
                    </button>
                  </div>

                  {deliveryType === 'delivery' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Delivery Address in Kenya
                      </label>
                      <input
                        type="text"
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        placeholder="Estate, House/Apartment No, Road..."
                        className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs focus:border-emerald-600 focus:outline-none"
                        required
                      />
                    </div>
                  )}
                </div>

                {/* Itemized 4-Line Customer Billing Breakdown */}
                <div className="pt-3 border-t border-slate-200/80 space-y-2 text-xs">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Transparent Itemized Bill
                  </div>

                  {/* 1. Product fees as shared by pharmacy */}
                  <div className="flex justify-between items-center text-slate-700">
                    <div className="flex items-center gap-1.5">
                      <Package className="w-3.5 h-3.5 text-slate-500" />
                      <span>Product fees (as shared by pharmacy)</span>
                    </div>
                    <span className="font-semibold text-slate-900">KES {productFees.toLocaleString()}</span>
                  </div>

                  {/* 2. Delivery fees to be paid to the rider */}
                  <div className="flex justify-between items-center text-slate-700">
                    <div className="flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-slate-500" />
                      <span>Delivery fees (to be paid to the rider)</span>
                    </div>
                    <span className="font-semibold text-slate-900">
                      {deliveryType === 'delivery' ? `KES ${deliveryFee.toLocaleString()}` : 'KES 0 (Pharmacy Collection)'}
                    </span>
                  </div>

                  {/* 3. Service fee ksh.30 to be paid to afyaconnect */}
                  <div className="flex justify-between items-center p-2 rounded-lg bg-emerald-50 border border-emerald-200/80 text-emerald-950">
                    <div className="flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <div className="font-bold text-xs text-emerald-900">
                          Service fee (to be paid to AfyaConnect)
                        </div>
                        <div className="text-[10px] text-emerald-700">
                          Platform verification &amp; digital dispatch safety
                        </div>
                      </div>
                    </div>
                    <span className="font-extrabold text-xs text-emerald-800 bg-white px-2 py-0.5 rounded border border-emerald-200 shadow-2xs">
                      KES 30
                    </span>
                  </div>

                  {/* 4. Total bill */}
                  <div className="flex justify-between items-center text-slate-900 font-extrabold text-sm pt-2 border-t-2 border-slate-200">
                    <div>
                      <span>Total Bill</span>
                      <p className="text-[10px] text-slate-500 font-normal">All fees inclusive</p>
                    </div>
                    <span className="text-emerald-700 text-base">KES {totalAmount.toLocaleString()}</span>
                  </div>
                </div>

                {errorMessage && (
                  <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs">
                    {errorMessage}
                  </div>
                )}

                {/* Payment Option Switcher: Personal vs Corporate Billing */}
                <div className="pt-2 border-t border-slate-200/80 space-y-3">
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => {
                        setBillingMode('personal');
                        setErrorMessage(null);
                      }}
                      className={`flex-1 py-1.5 px-2.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        billingMode === 'personal'
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Personal Pay
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBillingMode('corporate');
                        setErrorMessage(null);
                      }}
                      className={`flex-1 py-1.5 px-2.5 text-xs font-semibold rounded-md transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                        billingMode === 'corporate'
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Briefcase className="w-3.5 h-3.5" />
                      <span>Corporate Cover</span>
                    </button>
                  </div>

                  {billingMode === 'personal' ? (
                    <KlinikPaymentDetailsCard
                      amount={totalAmount}
                      defaultPhone={mpesaPhone}
                      onSimulateMpesaStk={(phone) => {
                        setMpesaPhone(phone);
                        handleCheckoutWithPayment(phone, 'mpesa');
                      }}
                      onConfirmBankReference={(refCode) => handleCheckoutWithPayment(refCode, 'bank')}
                      onSubmitManualMpesaCode={handleManualMpesaSubmit}
                      isLoading={isSubmitting}
                      isVerifyingManualCode={isVerifyingManualCode}
                      manualCodeError={manualCodeError}
                      stkSucceeded={stkSucceeded || Boolean(orderSuccess)}
                      compact={true}
                      title="Klinik Payment Details"
                      subtitle="Lipa na M-Pesa (756756) or DTB Bank Transfer"
                    />
                  ) : (
                    <div className="space-y-3 p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                      <div className="font-bold text-slate-900">Corporate Account Verification</div>
                      <p className="text-[11px] text-slate-500">
                        Verify employer or corporate sponsor eligibility at {activePharmacy?.name}.
                      </p>

                      <div className="space-y-2">
                        <input
                          type="text"
                          value={corpPhone}
                          onChange={(e) => {
                            setCorpPhone(e.target.value);
                            setCorpEligibility(null);
                          }}
                          placeholder="Corporate Phone (e.g. +254712345678)"
                          className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                        />
                        <input
                          type="email"
                          value={corpEmail}
                          onChange={(e) => {
                            setCorpEmail(e.target.value);
                            setCorpEligibility(null);
                          }}
                          placeholder="Work / Whitelisted Email"
                          className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                        />
                        <button
                          type="button"
                          onClick={handleVerifyCorporateCoverage}
                          disabled={corpChecking}
                          className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-semibold rounded-lg text-xs cursor-pointer"
                        >
                          {corpChecking ? 'Verifying Whitelist...' : 'Verify Corporate Eligibility'}
                        </button>
                      </div>

                      {corpEligibility && (
                        <div
                          className={`p-3 rounded-lg border text-xs space-y-2 ${
                            corpEligibility.eligible
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                              : 'bg-rose-50 border-rose-200 text-rose-900'
                          }`}
                        >
                          <div className="font-bold">
                            {corpEligibility.eligible
                              ? `Approved: ${corpEligibility.organization_name}`
                              : `Ineligible: ${corpEligibility.reason_code}`}
                          </div>
                          <p className="text-[11px]">{corpEligibility.reason_message}</p>

                          {corpEligibility.eligible ? (
                            <div className="space-y-2 pt-1 border-t border-emerald-200/80">
                              <div className="flex justify-between">
                                <span>Corporate Share ({corpEligibility.coverage_percentage}%):</span>
                                <span className="font-bold tabular-nums">
                                  KES {corpEligibility.corporate_share_kes.toLocaleString()}
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span>Customer Co-Pay Due:</span>
                                <span className="font-bold tabular-nums">
                                  KES {corpEligibility.customer_copay_kes.toLocaleString()}
                                </span>
                              </div>

                              {corpEligibility.customer_copay_kes > 0 && (
                                <div>
                                  <label className="block text-[11px] font-semibold mb-1">
                                    Personal Co-Pay M-Pesa / DTB Reference
                                  </label>
                                  <input
                                    type="text"
                                    value={copayRef}
                                    onChange={(e) => setCopayRef(e.target.value)}
                                    placeholder="e.g. MPESA-COPAY-8812"
                                    className="w-full px-2.5 py-1.5 bg-white border border-emerald-300 rounded-lg text-xs"
                                  />
                                </div>
                              )}

                              <button
                                type="button"
                                disabled={isSubmitting}
                                onClick={() => handleCheckoutWithPayment(copayRef, 'corporate')}
                                className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold rounded-lg text-xs cursor-pointer"
                              >
                                {isSubmitting
                                  ? 'Processing Settlement...'
                                  : corpEligibility.customer_copay_kes > 0
                                  ? `Confirm Split Settlement (Co-pay KES ${corpEligibility.customer_copay_kes.toLocaleString()})`
                                  : 'Confirm Order via Corporate Account'}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setBillingMode('personal')}
                              className="w-full py-1.5 bg-white border border-rose-300 text-rose-800 hover:bg-rose-100 font-semibold rounded-lg text-xs cursor-pointer"
                            >
                              Switch to Personal Payment (M-Pesa / DTB)
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
