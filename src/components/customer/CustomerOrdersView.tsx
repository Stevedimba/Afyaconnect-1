import React, { useState, useEffect } from 'react';
import {
  Package,
  Clock,
  Truck,
  CheckCircle2,
  Building2,
  FileText,
  CreditCard,
  MapPin,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';
import { CustomerOrder, UserSession, PharmacyTenant } from '../../types';
import { api } from '../../services/api';

interface CustomerOrdersViewProps {
  currentUser: UserSession;
  allPharmacies: PharmacyTenant[];
  onNavigate: (tabId: string) => void;
}

export const CustomerOrdersView: React.FC<CustomerOrdersViewProps> = ({
  currentUser,
  allPharmacies,
  onNavigate,
}) => {
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<CustomerOrder | null>(null);

  useEffect(() => {
    loadOrders();
  }, [currentUser.id]);

  const loadOrders = async () => {
    try {
      const data = await api.getCustomerOrders(currentUser.id);
      setOrders(data);
      if (data.length > 0) {
        setSelectedOrder(data[0]);
      }
    } catch (err) {
      console.error('Failed to load orders:', err);
    }
  };

  const getPharmacyName = (id: string) => {
    return allPharmacies.find((p) => p.id === id)?.name || 'AfyaConnect Pharmacy';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Package className="w-5 h-5 text-emerald-600" />
            My Medicine Orders &amp; Deliveries
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Real-time tracking of dispensary assembly, courier dispatch, and M-Pesa receipts.
          </p>
        </div>

        <button
          onClick={() => onNavigate('order-medicine')}
          className="py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer self-start md:self-auto"
        >
          + Order Medicines
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Orders List (5 cols) */}
        <div className="lg:col-span-5 space-y-3">
          <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
            Order History ({orders.length})
          </h3>

          {orders.length === 0 ? (
            <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center text-xs text-slate-500">
              No orders placed yet.
            </div>
          ) : (
            orders.map((ord) => {
              const isSelected = selectedOrder?.id === ord.id;

              return (
                <div
                  key={ord.id}
                  onClick={() => setSelectedOrder(ord)}
                  className={`p-4 bg-white rounded-xl border transition-all cursor-pointer shadow-xs space-y-2.5 ${
                    isSelected
                      ? 'border-emerald-600 ring-2 ring-emerald-500/10'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-slate-900">{ord.order_number}</span>
                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                      ord.status === 'delivered'
                        ? 'bg-emerald-100 text-emerald-800'
                        : ord.status === 'dispatched'
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}>
                      {ord.status.replace('_', ' ')}
                    </span>
                  </div>

                  <div className="text-xs text-slate-600">
                    <div className="font-semibold text-slate-800">{getPharmacyName(ord.pharmacy_id)}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {ord.items.length} items • {ord.delivery_type === 'delivery' ? 'Home Delivery' : 'Self Pickup'}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                    <span className="text-slate-400 text-[11px]">{new Date(ord.created_at).toLocaleDateString()}</span>
                    <span className="font-extrabold text-slate-900">KES {(ord.total_amount ?? (ord as any).total_kes ?? 0).toLocaleString()}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Order Details & Progress Stepper (7 cols) */}
        <div className="lg:col-span-7">
          {selectedOrder ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6">
              {/* Top Summary */}
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Order #{selectedOrder.order_number}</h3>
                  <p className="text-xs text-slate-500">
                    From: {getPharmacyName(selectedOrder.pharmacy_id)} • Placed {new Date(selectedOrder.created_at).toLocaleString()}
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-sm font-extrabold text-emerald-700">
                    KES {(selectedOrder.total_amount ?? 0).toLocaleString()}
                  </div>
                  <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded">
                    {selectedOrder.payment_status.toUpperCase()}
                  </span>
                </div>
              </div>

              {/* Live Tracking Timeline Stepper */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-3 uppercase tracking-wider">
                  Live Dispatch Stepper
                </label>
                <div className="grid grid-cols-4 gap-2 text-center text-[10px] font-semibold">
                  <div className={`p-2 rounded-lg ${
                    ['pending', 'processing', 'ready_for_pickup', 'dispatched', 'delivered'].includes(selectedOrder.status)
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-slate-50 text-slate-400'
                  }`}>
                    1. Order Received
                  </div>
                  <div className={`p-2 rounded-lg ${
                    ['processing', 'ready_for_pickup', 'dispatched', 'delivered'].includes(selectedOrder.status)
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-slate-50 text-slate-400'
                  }`}>
                    2. Dispensary Packaging
                  </div>
                  <div className={`p-2 rounded-lg ${
                    ['ready_for_pickup', 'dispatched', 'delivered'].includes(selectedOrder.status)
                      ? 'bg-blue-50 text-blue-800 border border-blue-200'
                      : 'bg-slate-50 text-slate-400'
                  }`}>
                    3. Out for Delivery
                  </div>
                  <div className={`p-2 rounded-lg ${
                    ['delivered'].includes(selectedOrder.status)
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-slate-50 text-slate-400'
                  }`}>
                    4. Completed
                  </div>
                </div>
              </div>

              {/* Order Items */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2 uppercase tracking-wider">
                  Medicines &amp; Items Ordered
                </label>
                <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
                  {selectedOrder.items.map((item, idx) => (
                    <div key={idx} className="p-3 bg-slate-50 flex justify-between items-center text-xs">
                      <div>
                        <span className="font-semibold text-slate-900">{item.medicine_name}</span>
                        <div className="text-[11px] text-slate-500">
                          {item.quantity} units × KES {item.unit_price}
                        </div>
                      </div>
                      <span className="font-bold text-slate-900">KES {(item.total_price ?? ((item.unit_price || 0) * item.quantity)).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* 4-Line Customer Billing Breakdown */}
              {(() => {
                const productFees = selectedOrder.product_fees_kes ?? selectedOrder.subtotal_kes ?? selectedOrder.items.reduce((sum, it) => sum + (it.total_price ?? ((it.unit_price || 0) * it.quantity)), 0);
                const deliveryFee = selectedOrder.delivery_fee_kes ?? selectedOrder.delivery_fee ?? (selectedOrder.delivery_type === 'delivery' ? 150 : 0);
                const serviceFee = selectedOrder.service_fee_kes ?? 30;
                const totalBill = selectedOrder.total_amount ?? selectedOrder.total_kes ?? (productFees + deliveryFee + serviceFee);

                return (
                  <div className="p-4 rounded-xl bg-slate-50/90 border border-slate-200 space-y-2.5 text-xs">
                    <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      Itemized Order Billing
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
                        {selectedOrder.delivery_type === 'delivery'
                          ? `KES ${deliveryFee.toLocaleString()}`
                          : 'KES 0 (Pharmacy Collection)'}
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
                            Platform verification &amp; digital dispatch tracking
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
                      <span className="text-emerald-700 text-base">KES {totalBill.toLocaleString()}</span>
                    </div>
                  </div>
                );
              })()}

              {/* Delivery & Payment Info */}
              <div className="grid grid-cols-2 gap-4 pt-3 border-t border-slate-100 text-xs">
                <div>
                  <span className="text-slate-500 block mb-0.5">Fulfillment Mode:</span>
                  <p className="font-semibold text-slate-900 capitalize">
                    {selectedOrder.delivery_type} {selectedOrder.delivery_address && `(${selectedOrder.delivery_address})`}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 block mb-0.5">M-Pesa Receipt:</span>
                  <p className="font-mono font-bold text-slate-900">
                    {selectedOrder.mpesa_receipt || 'STK-PENDING'}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-10 bg-white rounded-2xl border border-slate-200 text-center text-xs text-slate-400">
              Select an order from the left to view timeline status.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
