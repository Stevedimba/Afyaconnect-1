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
  Star,
  Phone,
  AlertCircle,
  MessageSquare,
  Send,
  CornerDownLeft,
  Paperclip,
  Trash2,
  Image as ImageIcon,
  File,
  Download,
  HelpCircle,
} from 'lucide-react';
import { CustomerOrder, UserSession, PharmacyTenant, DeliveryTask } from '../../types';
import { api } from '../../services/api';
import { KlinikPaymentDetailsCard } from './KlinikPaymentDetailsCard';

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
  const [deliveryTasks, setDeliveryTasks] = useState<DeliveryTask[]>([]);
  const [selectedRating, setSelectedRating] = useState<number>(5);
  const [ratingFeedback, setRatingFeedback] = useState<string>('');
  const [isSubmittingRating, setIsSubmittingRating] = useState(false);
  const [ratingSuccess, setRatingSuccess] = useState(false);

  // Order Clarification Reply State
  const [showOrderReplyBox, setShowOrderReplyBox] = useState<boolean>(false);
  const [orderReplyText, setOrderReplyText] = useState<string>('');
  const [orderReplyAttachment, setOrderReplyAttachment] = useState<string | null>(null);
  const [orderReplyAttachmentName, setOrderReplyAttachmentName] = useState<string | null>(null);
  const [orderReplyAttachmentType, setOrderReplyAttachmentType] = useState<string | null>(null);
  const [isSubmittingOrderReply, setIsSubmittingOrderReply] = useState<boolean>(false);
  const [orderReplyNotice, setOrderReplyNotice] = useState<string | null>(null);

  const handleOrderReplyFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      alert('Attachment exceeds 10MB limit.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setOrderReplyAttachment(reader.result as string);
      setOrderReplyAttachmentName(file.name);
      setOrderReplyAttachmentType(file.type.includes('pdf') ? 'pdf' : 'image');
    };
    reader.readAsDataURL(file);
  };

  const handleSendOrderClarification = async (orderId: string) => {
    if (!orderReplyText.trim()) return;
    setIsSubmittingOrderReply(true);
    try {
      const res = await api.sendOrderClarification(orderId, {
        sender_role: 'patient',
        sender_id: currentUser.id,
        sender_name: currentUser.name,
        message: orderReplyText.trim(),
        attachment_url: orderReplyAttachment || undefined,
        attachment_name: orderReplyAttachmentName || undefined,
        attachment_type: orderReplyAttachmentType || undefined,
      });
      setSelectedOrder(res.order);
      setOrders((prev) => prev.map((o) => (o.id === res.order.id ? res.order : o)));
      setOrderReplyText('');
      setOrderReplyAttachment(null);
      setOrderReplyAttachmentName(null);
      setOrderReplyAttachmentType(null);
      setShowOrderReplyBox(false);
      setOrderReplyNotice(`Response submitted to pharmacist. Status updated to Patient Responded.`);
      setTimeout(() => setOrderReplyNotice(null), 5000);
    } catch (err: any) {
      console.error('Order clarification failed:', err);
    } finally {
      setIsSubmittingOrderReply(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [currentUser.id]);

  const loadOrders = async () => {
    try {
      const [data, tasks] = await Promise.all([
        api.getCustomerOrders(currentUser.id),
        api.getDeliveryTasks().catch(() => []),
      ]);
      setOrders(data);
      setDeliveryTasks(tasks);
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

  const matchedDeliveryTask = deliveryTasks.find(
    (t) =>
      t.customer_id === currentUser.id ||
      t.order_id === selectedOrder?.id ||
      (selectedOrder && (selectedOrder as any).task_id === t.id)
  ) || deliveryTasks[0];

  const handleRateCourier = async () => {
    if (!matchedDeliveryTask) return;
    setIsSubmittingRating(true);
    try {
      await api.rateCourierDelivery(matchedDeliveryTask.id, {
        rating: selectedRating,
        feedback: ratingFeedback,
      });
      setRatingSuccess(true);
    } catch (err) {
      console.error('Failed to submit courier rating:', err);
    } finally {
      setIsSubmittingRating(false);
    }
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

              {/* Order Clarification Banner & Reply Workflow */}
              {((selectedOrder.clarification_thread && selectedOrder.clarification_thread.length > 0) ||
                selectedOrder.clarification_status === 'clarification_requested' ||
                selectedOrder.clarification_status === 'patient_responded') && (
                <div className="space-y-3">
                  {orderReplyNotice && (
                    <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl text-xs flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{orderReplyNotice}</span>
                    </div>
                  )}

                  <div className="p-4 rounded-xl border border-amber-300 bg-amber-50/70 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0">
                          <HelpCircle className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-500 text-white">
                            {selectedOrder.clarification_status === 'patient_responded'
                              ? 'Patient Responded – Under Review'
                              : 'Dispensary Clarification Requested'}
                          </span>
                          <h4 className="text-xs font-bold text-slate-900 mt-1">
                            Dispensary Pharmacist needs clarification regarding your order items
                          </h4>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowOrderReplyBox(!showOrderReplyBox)}
                        className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 cursor-pointer shadow-xs self-start sm:self-auto shrink-0"
                      >
                        <CornerDownLeft className="w-3.5 h-3.5" />
                        <span>{showOrderReplyBox ? 'Close Box' : 'Reply to Pharmacist'}</span>
                      </button>
                    </div>

                    {/* Clarification Messages */}
                    {selectedOrder.clarification_thread && selectedOrder.clarification_thread.length > 0 && (
                      <div className="space-y-2 max-h-48 overflow-y-auto pt-2 border-t border-amber-200">
                        {selectedOrder.clarification_thread.map((msg) => {
                          const isPatient = ['customer', 'patient'].includes(msg.sender_role);
                          return (
                            <div
                              key={msg.id}
                              className={`p-2.5 rounded-xl text-xs ${
                                isPatient
                                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-950 ml-4'
                                  : 'bg-white border border-slate-200 text-slate-800 mr-4'
                              }`}
                            >
                              <div className="flex justify-between items-center text-[10px] text-slate-500 pb-1">
                                <span className="font-bold">{isPatient ? 'You (Patient)' : `Pharmacist (${msg.sender_name})`}</span>
                                <span>{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                              </div>
                              <p>{msg.message}</p>
                              {msg.attachment_url && (
                                <div className="mt-1 pt-1 border-t border-slate-200">
                                  <a
                                    href={msg.attachment_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-[10px] text-blue-600 underline font-semibold flex items-center gap-1"
                                  >
                                    <Download className="w-3 h-3" />
                                    <span>Attachment: {msg.attachment_name || 'View Attachment'}</span>
                                  </a>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Order Reply Box */}
                    {showOrderReplyBox && (
                      <div className="pt-2 border-t border-amber-200 space-y-2 bg-white p-3 rounded-xl border">
                        <label className="block text-xs font-bold text-slate-800">
                          Your Reply to Pharmacist:
                        </label>
                        <textarea
                          rows={2}
                          value={orderReplyText}
                          onChange={(e) => setOrderReplyText(e.target.value)}
                          placeholder="Type your response to the pharmacist regarding dosage, items, or instructions..."
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:border-amber-600 focus:outline-none"
                        />

                        {/* File Upload */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          {!orderReplyAttachment ? (
                            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-amber-800 cursor-pointer">
                              <Paperclip className="w-3.5 h-3.5 text-slate-400" />
                              <span>Attach supporting image / document</span>
                              <input
                                type="file"
                                accept="image/*,application/pdf"
                                onChange={handleOrderReplyFileChange}
                                className="hidden"
                              />
                            </label>
                          ) : (
                            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                              <span className="truncate max-w-xs">{orderReplyAttachmentName}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setOrderReplyAttachment(null);
                                  setOrderReplyAttachmentName(null);
                                  setOrderReplyAttachmentType(null);
                                }}
                                className="text-rose-600 hover:text-rose-800 text-xs"
                              >
                                Remove
                              </button>
                            </div>
                          )}

                          <div className="flex gap-2 justify-end">
                            <button
                              type="button"
                              onClick={() => setShowOrderReplyBox(false)}
                              className="px-3 py-1.5 text-xs text-slate-500 hover:text-slate-800"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSendOrderClarification(selectedOrder.id)}
                              disabled={!orderReplyText.trim() || isSubmittingOrderReply}
                              className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-lg text-xs flex items-center gap-1 cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>{isSubmittingOrderReply ? 'Sending...' : 'Submit Reply'}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Mandatory Handover OTP Card (Visible to Customer for Secure Delivery Proof) */}
              {matchedDeliveryTask && matchedDeliveryTask.delivery_otp && matchedDeliveryTask.status !== 'delivered' && (
                <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 border-2 border-emerald-400 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-emerald-700" />
                      <span className="font-extrabold text-xs text-emerald-950 uppercase tracking-wider">
                        Customer Delivery Handover PIN (OTP)
                      </span>
                    </div>
                    <span className="text-[10px] font-mono font-bold bg-emerald-200 text-emerald-900 px-2.5 py-0.5 rounded">
                      6-DIGIT SECURE CODE
                    </span>
                  </div>

                  <div className="bg-white rounded-xl p-3 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="text-[11px] text-slate-500 block mb-0.5">
                        Share this PIN with the rider when receiving your medicine package:
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-3xl font-black text-emerald-800 tracking-widest bg-emerald-50 px-3 py-1 rounded-lg border border-emerald-200">
                          {matchedDeliveryTask.delivery_otp}
                        </span>
                        <span className="text-[11px] text-emerald-700 font-medium">
                          ✓ Single-use delivery proof
                        </span>
                      </div>
                    </div>

                    {matchedDeliveryTask.assigned_courier_name && (
                      <div className="sm:border-l sm:border-slate-100 sm:pl-4 text-xs space-y-1">
                        <span className="text-slate-400 text-[10px] uppercase font-bold block">Assigned Fleet Courier:</span>
                        <div className="font-bold text-slate-900 flex items-center gap-1.5">
                          <Truck className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{matchedDeliveryTask.assigned_courier_name}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          Plate: {matchedDeliveryTask.courier_vehicle_plate || 'KMDE 482B'} · {matchedDeliveryTask.courier_phone || '+254 712 345 678'}
                        </div>
                      </div>
                    )}
                  </div>

                  <p className="text-[11px] text-emerald-800 leading-relaxed">
                    🛡️ <strong>Safety Advisory:</strong> Only read out this 6-digit PIN to the courier after you have visually confirmed that the tamper-evident pharmacy seal on your medication package is intact.
                  </p>
                </div>
              )}

              {/* Courier Completed & Rating Widget */}
              {matchedDeliveryTask && matchedDeliveryTask.status === 'delivered' && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                      <span className="font-bold text-xs text-slate-900">
                        Delivery Completed &amp; Verified
                      </span>
                    </div>
                    <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
                      OTP POD Confirmed
                    </span>
                  </div>

                  {ratingSuccess ? (
                    <div className="p-3 bg-emerald-50 text-emerald-800 rounded-lg text-xs font-medium flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Thank you! Your feedback and rating for courier rider {matchedDeliveryTask.assigned_courier_name || 'Peter Mwangi'} has been recorded.</span>
                    </div>
                  ) : (
                    <div className="space-y-2 pt-1 border-t border-slate-200/80">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-slate-700 font-semibold">Rate your delivery courier:</span>
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              onClick={() => setSelectedRating(star)}
                              className="text-amber-400 hover:scale-110 transition-transform cursor-pointer"
                            >
                              <Star
                                className={`w-4 h-4 ${
                                  star <= selectedRating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={ratingFeedback}
                          onChange={(e) => setRatingFeedback(e.target.value)}
                          placeholder="Optional feedback (e.g. Prompt, friendly, package safe)"
                          className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                        <button
                          type="button"
                          disabled={isSubmittingRating}
                          onClick={handleRateCourier}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
                        >
                          {isSubmittingRating ? 'Saving...' : 'Submit Rating'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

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

              {/* Official Klinik Payment Channels & Settlement Receipt */}
              <div className="pt-2">
                <KlinikPaymentDetailsCard
                  amount={selectedOrder.total_amount ?? (selectedOrder as any).total_kes ?? 0}
                  referenceId={selectedOrder.order_number}
                  isPaid={selectedOrder.payment_status === 'paid'}
                  mpesaReceipt={selectedOrder.mpesa_receipt}
                  compact={true}
                  title={
                    selectedOrder.payment_status === 'paid'
                      ? 'Klinik Payment Receipt & Verified Settlement Channels'
                      : 'Klinik Payment Settlement Channels'
                  }
                />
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
