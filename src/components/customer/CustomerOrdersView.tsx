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
  RotateCcw,
  AlertTriangle,
  X,
  Flag,
  Key,
  RefreshCw,
} from 'lucide-react';
import {
  CustomerOrder,
  UserSession,
  PharmacyTenant,
  DeliveryTask,
  PrescriptionTicket,
  ReturnRequest,
  ReturnRequestCategory,
  RefundTransaction,
} from '../../types';
import { api } from '../../services/api';
import { KlinikPaymentDetailsCard } from './KlinikPaymentDetailsCard';
import {
  deriveAuthoritativeLifecycleState,
  getCustomerLifecycleBadgeClass,
} from '../../utils/orderLifecycle';
import { useCreateForm, emitAppToast, sanitizeFriendlyErrorMessage } from '../../hooks/useCreateForm';
import {
  FormFieldError,
  FormBannerError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface CustomerOrdersViewProps {
  currentUser: UserSession;
  allPharmacies: PharmacyTenant[];
  targetOrderId?: string;
  onNavigate: (tabId: string, options?: any) => void;
}

export const CustomerOrdersView: React.FC<CustomerOrdersViewProps> = ({
  currentUser,
  allPharmacies,
  targetOrderId,
  onNavigate,
}) => {
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [tickets, setTickets] = useState<PrescriptionTicket[]>([]);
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
  const [orderErrorNotice, setOrderErrorNotice] = useState<string | null>(null);

  // Return, Cancellation & Quality Issue State
  const [myReturns, setMyReturns] = useState<ReturnRequest[]>([]);
  const [myRefunds, setMyRefunds] = useState<RefundTransaction[]>([]);
  const [showReturnModal, setShowReturnModal] = useState<boolean>(false);
  const [returnCategory, setReturnCategory] = useState<ReturnRequestCategory>('damaged_product');
  const [returnResolution, setReturnResolution] = useState<ReturnRequest['requested_resolution']>('refund');
  const [returnDescription, setReturnDescription] = useState<string>('');
  const [returnEvidenceUrls, setReturnEvidenceUrls] = useState<string[]>([]);
  const [returnEvidenceNames, setReturnEvidenceNames] = useState<string[]>([]);
  const returnForm = useCreateForm<'returnDescription'>();
  const [returnReplyInputs, setReturnReplyInputs] = useState<Record<string, string>>({});
  const [escalatingId, setEscalatingId] = useState<string | null>(null);
  const [escalationReason, setEscalationReason] = useState<string>('');
  const [isGeneratingOtp, setIsGeneratingOtp] = useState<boolean>(false);
  const [otpStatusNotice, setOtpStatusNotice] = useState<string | null>(null);
  const [isVerifyingOrderMpesa, setIsVerifyingOrderMpesa] = useState<boolean>(false);
  const [orderMpesaError, setOrderMpesaError] = useState<string | null>(null);
  const [orderMpesaSuccess, setOrderMpesaSuccess] = useState<string | null>(null);

  const handleOrderReplyFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setOrderErrorNotice('Attachment exceeds 10MB limit.');
      setTimeout(() => setOrderErrorNotice(null), 5000);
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

  const handleReturnEvidenceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 3);
    files.forEach((file) => {
      if (file.size > 5 * 1024 * 1024) {
        setOrderErrorNotice(`File ${file.name} exceeds 5MB limit.`);
        setTimeout(() => setOrderErrorNotice(null), 5000);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        setReturnEvidenceUrls((prev) => [...prev, reader.result as string]);
        setReturnEvidenceNames((prev) => [...prev, file.name]);
      };
      reader.readAsDataURL(file);
    });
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
      const friendly = sanitizeFriendlyErrorMessage(err?.message, err?.status);
      setOrderErrorNotice(friendly);
      emitAppToast(friendly, 'error');
    } finally {
      setIsSubmittingOrderReply(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [currentUser.id]);

  useEffect(() => {
    if (targetOrderId && orders.length > 0) {
      const matched = orders.find((o) => o.id === targetOrderId || o.order_number === targetOrderId);
      if (matched) setSelectedOrder(matched);
    }
  }, [targetOrderId, orders]);

  const loadOrders = async () => {
    setOrderErrorNotice(null);
    try {
      const [data, tasks, returnsData, refundsData, ticketRes] = await Promise.all([
        api.getCustomerOrders(currentUser.id),
        api.getDeliveryTasks(),
        api.getMyReturnRequests(),
        api.getComplianceRefunds(),
        api.getPrescriptionTickets(undefined, currentUser.id),
      ]);
      setOrders(data);
      setDeliveryTasks(tasks);
      setMyReturns(returnsData);
      setMyRefunds(refundsData);
      setTickets(ticketRes.tickets || []);
      if (data.length > 0 && targetOrderId) {
        const deepLinked = data.find((d) => d.id === targetOrderId || d.order_number === targetOrderId);
        setSelectedOrder(deepLinked || data[0]);
      } else if (data.length > 0 && !selectedOrder) {
        setSelectedOrder(data[0]);
      } else if (data.length > 0 && selectedOrder) {
        const refreshed = data.find((d) => d.id === selectedOrder.id);
        if (refreshed) setSelectedOrder(refreshed);
      }
    } catch (err) {
      console.error('Failed to load orders:', err);
      setOrderErrorNotice('Unable to connect to AfyaConnect services. Please check your connection and try again.');
    }
  };

  const getOrderLifecycle = (ord: CustomerOrder) => {
    const tktMatch = tickets.find(
      (t) => t.id === ord.ticket_id || t.order_id === ord.id || t.id === ord.prescription_id
    );
    const taskMatch = deliveryTasks.find(
      (d) =>
        d.order_id === ord.id ||
        (ord.delivery_task_id && d.id === ord.delivery_task_id) ||
        (ord.prescription_id && d.prescription_id === ord.prescription_id)
    );
    return deriveAuthoritativeLifecycleState({
      order: ord,
      ticket: tktMatch,
      deliveryTask: taskMatch,
    });
  };

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    const ok = returnForm.validateFields([
      {
        field: 'returnDescription',
        value: returnDescription,
        required: true,
        custom: (v) =>
          String(v || '').trim().length < 5
            ? 'Please enter at least 5 characters describing the issue'
            : null,
      },
    ]);
    if (!ok) return;

    setOrderErrorNotice(null);
    await returnForm.runSubmit(async () => {
      const totalKes = selectedOrder.total_amount ?? (selectedOrder as any).total_kes ?? 0;
      const res = await api.submitReturnRequest({
        order_id: selectedOrder.id,
        order_type: 'otc',
        category: returnCategory,
        description: returnDescription.trim(),
        affected_items: (selectedOrder.items || []).map((it: any) => ({
          item_id: it.inventory_id || it.item_id,
          inventory_id: it.inventory_id,
          item_name: it.medicine_name || it.brand_name || 'Medication',
          quantity: it.quantity || 1,
          amount_kes: it.total_price ?? (it.unit_price || 0) * (it.quantity || 1),
        })),
        evidence_urls: returnEvidenceUrls,
        evidence_names: returnEvidenceNames,
        requested_resolution: returnResolution,
        requested_refund_kes: totalKes,
      });
      setMyReturns((prev) => [res.returnRequest, ...prev]);
      setShowReturnModal(false);
      setReturnDescription('');
      setReturnEvidenceUrls([]);
      setReturnEvidenceNames([]);
      returnForm.resetFormState();
      const successMsg = `Return / issue report ${res.returnRequest.return_code} submitted successfully.`;
      setOrderReplyNotice(`${successMsg} The dispensing pharmacy has been alerted.`);
      emitAppToast(successMsg, 'success');
      setTimeout(() => setOrderReplyNotice(null), 6000);
    });
  };

  const getPharmacyName = (id: string) => {
    return allPharmacies.find((p) => p.id === id)?.name || 'AfyaConnect Pharmacy';
  };

  const matchedDeliveryTask = selectedOrder
    ? deliveryTasks.find(
        (t) =>
          t.order_id === selectedOrder.id ||
          (selectedOrder.delivery_task_id && t.id === selectedOrder.delivery_task_id) ||
          (selectedOrder.prescription_id && t.prescription_id === selectedOrder.prescription_id)
      )
    : undefined;

  const handleGenerateOrderDeliveryOtp = async (order: CustomerOrder) => {
    setIsGeneratingOtp(true);
    setOrderErrorNotice(null);
    try {
      const res = await api.generateOrderDeliveryOtp(order.id, { user_name: currentUser.name });
      setSelectedOrder(res.order);
      setOrders((prev) => prev.map((o) => (o.id === res.order.id ? res.order : o)));
      if (res.task) {
        setDeliveryTasks((prev) => {
          const exists = prev.some((t) => t.id === res.task!.id);
          return exists ? prev.map((t) => (t.id === res.task!.id ? res.task! : t)) : [res.task!, ...prev];
        });
      }
      setOtpStatusNotice(`Delivery Confirmation OTP (${res.delivery_otp}) is ready. Share it with your rider upon receiving your sealed package.`);
      setTimeout(() => setOtpStatusNotice(null), 6000);
    } catch (err: any) {
      const friendly = sanitizeFriendlyErrorMessage(err?.message, err?.status);
      setOrderErrorNotice(friendly);
      emitAppToast(friendly, 'error');
      setTimeout(() => setOrderErrorNotice(null), 5000);
    } finally {
      setIsGeneratingOtp(false);
    }
  };

  const handleGenerateOrderPickupOtp = async (order: CustomerOrder) => {
    setIsGeneratingOtp(true);
    setOrderErrorNotice(null);
    try {
      const res = await api.generateOrderPickupOtp(order.id, { user_name: currentUser.name });
      setSelectedOrder(res.order);
      setOrders((prev) => prev.map((o) => (o.id === res.order.id ? res.order : o)));
      setOtpStatusNotice(`In-Store Pickup PIN (${res.pickup_code}) generated. Present this code at the pharmacy counter.`);
      setTimeout(() => setOtpStatusNotice(null), 6000);
    } catch (err: any) {
      const friendly = sanitizeFriendlyErrorMessage(err?.message, err?.status);
      setOrderErrorNotice(friendly);
      emitAppToast(friendly, 'error');
      setTimeout(() => setOrderErrorNotice(null), 5000);
    } finally {
      setIsGeneratingOtp(false);
    }
  };

  const handleRateCourier = async () => {
    if (!matchedDeliveryTask) return;
    setIsSubmittingRating(true);
    try {
      await api.rateCourierDelivery(matchedDeliveryTask.id, {
        rating: selectedRating,
        feedback: ratingFeedback,
      });
      setRatingSuccess(true);
      emitAppToast('Courier rating submitted successfully', 'success');
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message, err?.status), 'error');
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

      {orderErrorNotice && !selectedOrder && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{orderErrorNotice}</span>
          </div>
          <button
            type="button"
            onClick={loadOrders}
            className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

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
              const lc = getOrderLifecycle(ord);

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
                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${getCustomerLifecycleBadgeClass(lc.tone)}`}>
                      {lc.customerLabel}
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
              {orderErrorNotice && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{orderErrorNotice}</span>
                </div>
              )}

              {/* Top Summary */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Order #{selectedOrder.order_number}</h3>
                  <p className="text-xs text-slate-500">
                    From: {getPharmacyName(selectedOrder.pharmacy_id)} • Placed {new Date(selectedOrder.created_at).toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setReturnCategory('damaged_product');
                      setReturnResolution('refund');
                      setReturnDescription('');
                      setReturnEvidenceUrls([]);
                      setReturnEvidenceNames([]);
                      returnForm.resetFormState();
                      setShowReturnModal(true);
                    }}
                    className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Request Return / Report Issue</span>
                  </button>
                  <div className="text-right">
                    <div className="text-sm font-extrabold text-emerald-700">
                      KES {(selectedOrder.total_amount ?? (selectedOrder as any).total_kes ?? 0).toLocaleString()}
                    </div>
                    {(() => {
                      const lc = getOrderLifecycle(selectedOrder);
                      return (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${getCustomerLifecycleBadgeClass(lc.tone)}`}>
                          {lc.paymentStatus === 'paid' ? 'PAID' : lc.customerLabel}
                        </span>
                      );
                    })()}
                  </div>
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

              {otpStatusNotice && (
                <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{otpStatusNotice}</span>
                </div>
              )}

              {/* Mandatory Delivery Confirmation OTP Card (Customer Generates / Shares with Rider) */}
              {selectedOrder.delivery_type === 'delivery' &&
                !['delivered', 'completed', 'cancelled'].includes(selectedOrder.status) &&
                matchedDeliveryTask?.status !== 'delivered' && (() => {
                  const activeDeliveryOtp = selectedOrder.delivery_otp || matchedDeliveryTask?.delivery_otp;
                  const courierName = matchedDeliveryTask?.assigned_courier_name || selectedOrder.assigned_courier_name;
                  const fleetName = matchedDeliveryTask?.fleet_partner_name || selectedOrder.assigned_fleet_name;
                  const courierPhone = matchedDeliveryTask?.courier_phone || selectedOrder.assigned_courier_phone;
                  const vehiclePlate = matchedDeliveryTask?.courier_vehicle_plate;
                  const sealNumber = matchedDeliveryTask?.tamper_seal_number;

                  return (
                    <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 border-2 border-emerald-400 shadow-xs space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="w-5 h-5 text-emerald-700" />
                          <span className="font-extrabold text-xs text-emerald-950 uppercase tracking-wider">
                            Customer Delivery Confirmation OTP
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono font-bold bg-emerald-200 text-emerald-900 px-2.5 py-0.5 rounded">
                            6-DIGIT PROOF OF DELIVERY
                          </span>
                          <button
                            type="button"
                            disabled={isGeneratingOtp}
                            onClick={() => handleGenerateOrderDeliveryOtp(selectedOrder)}
                            className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${isGeneratingOtp ? 'animate-spin' : ''}`} />
                            <span>
                              {isGeneratingOtp
                                ? 'Generating...'
                                : activeDeliveryOtp
                                ? 'Regenerate Delivery OTP'
                                : 'Generate Delivery OTP'}
                            </span>
                          </button>
                        </div>
                      </div>

                      <div className="bg-white rounded-xl p-3 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <span className="text-[11px] text-slate-500 block mb-1">
                            {activeDeliveryOtp
                              ? 'Give this 6-digit OTP to the rider when confirming successful delivery of your package:'
                              : 'Click "Generate Delivery OTP" to create a 6-digit handover PIN for your rider.'}
                          </span>
                          {activeDeliveryOtp ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-3xl font-black text-emerald-800 tracking-widest bg-emerald-50 px-3 py-1 rounded-lg border border-emerald-200">
                                {activeDeliveryOtp}
                              </span>
                              <span className="text-[11px] text-emerald-700 font-medium">
                                Single-use delivery confirmation code
                              </span>
                            </div>
                          ) : (
                            <div className="text-xs text-amber-700 font-semibold">
                              No Delivery OTP active yet — generate one when ready to receive your package.
                            </div>
                          )}
                        </div>

                        {(courierName || fleetName) && (
                          <div className="sm:border-l sm:border-slate-100 sm:pl-4 text-xs space-y-1 shrink-0">
                            <span className="text-slate-400 text-[10px] uppercase font-bold block">Assigned Courier:</span>
                            <div className="font-bold text-slate-900 flex items-center gap-1.5">
                              <Truck className="w-3.5 h-3.5 text-emerald-600" />
                              <span>{courierName || fleetName}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              {vehiclePlate ? `Plate: ${vehiclePlate}` : fleetName || 'Dispatch Assigned'}
                              {courierPhone ? ` · ${courierPhone}` : ''}
                            </div>
                            {sealNumber && (
                              <div className="text-[10px] font-mono text-emerald-700 font-semibold">
                                Tamper Seal: {sealNumber}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <p className="text-[11px] text-emerald-800 leading-relaxed">
                        <strong>Safety Advisory:</strong> Only read out this 6-digit OTP to the courier after confirming your sealed package is intact and matches Order #{selectedOrder.order_number}.
                      </p>
                    </div>
                  );
                })()}

              {/* In-Store Pickup Verification PIN Card (For Self-Collection Orders) */}
              {(selectedOrder.delivery_type === 'collection' || selectedOrder.delivery_type === 'pickup') &&
                !['delivered', 'completed', 'cancelled'].includes(selectedOrder.status) && (
                  <div className="p-4 rounded-xl bg-gradient-to-r from-indigo-50 via-blue-50 to-indigo-50 border-2 border-indigo-300 shadow-xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Key className="w-5 h-5 text-indigo-700" />
                        <span className="font-extrabold text-xs text-indigo-950 uppercase tracking-wider">
                          In-Store Pharmacy Pickup PIN
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={isGeneratingOtp}
                        onClick={() => handleGenerateOrderPickupOtp(selectedOrder)}
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isGeneratingOtp ? 'animate-spin' : ''}`} />
                        <span>
                          {isGeneratingOtp
                            ? 'Generating...'
                            : selectedOrder.pickup_verification_code
                            ? 'Refresh Pickup PIN'
                            : 'Generate Pickup PIN'}
                        </span>
                      </button>
                    </div>
                    <div className="bg-white rounded-xl p-3 border border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <span className="text-[11px] text-slate-500 block mb-1">
                          Present this 6-digit verification PIN at <strong>{getPharmacyName(selectedOrder.pharmacy_id)}</strong> counter to collect your medicines:
                        </span>
                        {selectedOrder.pickup_verification_code ? (
                          <span className="font-mono text-3xl font-black text-indigo-800 tracking-widest bg-indigo-50 px-3 py-1 rounded-lg border border-indigo-200 inline-block">
                            {selectedOrder.pickup_verification_code}
                          </span>
                        ) : (
                          <span className="text-xs font-semibold text-amber-700">
                            Click &quot;Generate Pickup PIN&quot; to create your counter collection code.
                          </span>
                        )}
                      </div>
                      {selectedOrder.pickup_verification_status === 'verified' && (
                        <span className="text-xs font-bold bg-emerald-100 text-emerald-800 px-3 py-1 rounded-lg">
                          Counter Verified
                        </span>
                      )}
                    </div>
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
                      <span>Thank you! Your feedback and rating for courier rider {matchedDeliveryTask.assigned_courier_name || 'Assigned Courier'} has been recorded.</span>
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
                {(() => {
                  const lc = getOrderLifecycle(selectedOrder);
                  const stepIdx = lc.isCompleted
                    ? 4
                    : lc.fulfilmentStatus === 'out_for_delivery' || lc.fulfilmentStatus === 'ready_for_collection'
                    ? 3
                    : lc.fulfilmentStatus === 'processing' || lc.isPaid
                    ? 2
                    : 1;
                  return (
                <div className="grid grid-cols-4 gap-2 text-center text-[10px] font-semibold">
                  <div className={`p-2 rounded-lg ${
                    stepIdx >= 1
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-slate-50 text-slate-400'
                  }`}>
                    1. Order Received
                  </div>
                  <div className={`p-2 rounded-lg ${
                    stepIdx >= 2
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-slate-50 text-slate-400'
                  }`}>
                    2. Dispensary Packaging
                  </div>
                  <div className={`p-2 rounded-lg ${
                    stepIdx >= 3
                      ? 'bg-blue-50 text-blue-800 border border-blue-200'
                      : 'bg-slate-50 text-slate-400'
                  }`}>
                    3. {selectedOrder.delivery_type === 'collection' ? 'Ready for Pickup' : 'Out for Delivery'}
                  </div>
                  <div className={`p-2 rounded-lg ${
                    stepIdx >= 4
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-slate-50 text-slate-400'
                  }`}>
                    4. Completed
                  </div>
                </div>
                  );
                })()}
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
                  <span className="text-slate-500 block mb-0.5">M-Pesa Code / Receipt:</span>
                  <p className="font-mono font-bold text-slate-900">
                    {selectedOrder.mpesa_receipt || selectedOrder.mpesa_code || selectedOrder.provider_transaction_id || 'STK-PENDING'}
                  </p>
                </div>
              </div>

              {(selectedOrder.payment_status === 'pending_verification' ||
                selectedOrder.payment_status === 'amount_mismatch' ||
                selectedOrder.payment_status === 'rejected' ||
                orderMpesaSuccess) && (
                <div
                  className={`p-3 rounded-xl border text-xs space-y-1 ${
                    selectedOrder.payment_status === 'rejected' || selectedOrder.payment_status === 'amount_mismatch'
                      ? 'bg-rose-50 border-rose-200 text-rose-900'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  <div className="font-bold flex items-center gap-1.5">
                    <Clock className="w-4 h-4 shrink-0" />
                    <span>
                      {selectedOrder.payment_status === 'rejected'
                        ? 'M-Pesa Code Rejected — Action Required'
                        : selectedOrder.payment_status === 'amount_mismatch'
                        ? 'Payment Amount Mismatch Under Review'
                        : 'Awaiting Verification'}
                    </span>
                  </div>
                  <p>
                    {selectedOrder.payment_status === 'rejected'
                      ? selectedOrder.mpesa_rejected_reason || 'Submitted M-Pesa code could not be verified. Please enter the correct 10-character code below.'
                      : selectedOrder.payment_status === 'amount_mismatch'
                      ? selectedOrder.mpesa_verification_notes || 'Received amount differs from the order total. Our facility team is reviewing.'
                      : orderMpesaSuccess || "Code received. We'll verify it and confirm your order shortly."}
                  </p>
                  {selectedOrder.mpesa_code && (
                    <div className="text-[11px] font-mono">
                      Submitted Code: <strong>{selectedOrder.mpesa_code}</strong>
                      {selectedOrder.mpesa_phone ? ` · Phone: ${selectedOrder.mpesa_phone}` : ''}
                    </div>
                  )}
                </div>
              )}

              {/* Official Klinik Payment Channels & Settlement Receipt */}
              <div className="pt-2">
                {(() => {
                  const lc = getOrderLifecycle(selectedOrder);
                  return (
                <KlinikPaymentDetailsCard
                  amount={selectedOrder.total_amount ?? (selectedOrder as any).total_kes ?? 0}
                  referenceId={selectedOrder.order_number}
                  isPaid={lc.isPaid}
                  mpesaReceipt={selectedOrder.mpesa_receipt || selectedOrder.payment_reference}
                  defaultPhone={selectedOrder.mpesa_phone || selectedOrder.contact_phone || currentUser.phone || ''}
                  requireConsent={false}
                  isVerifyingManualCode={isVerifyingOrderMpesa}
                  manualCodeError={orderMpesaError}
                  onSubmitManualMpesaCode={
                    !lc.isPaid && selectedOrder.status !== 'cancelled'
                      ? async (code, phone) => {
                          setIsVerifyingOrderMpesa(true);
                          setOrderMpesaError(null);
                          setOrderMpesaSuccess(null);
                          try {
                            const res = await api.submitManualMpesaPayment(selectedOrder.id, {
                              mpesa_code: code,
                              mpesa_phone: phone,
                            });
                            setOrders((prev) => prev.map((o) => (o.id === res.order.id ? res.order : o)));
                            setSelectedOrder(res.order);
                            setOrderMpesaSuccess(res.message);
                          } catch (err: any) {
                            setOrderMpesaError(err?.message || 'Failed to verify M-Pesa code.');
                          } finally {
                            setIsVerifyingOrderMpesa(false);
                          }
                        }
                      : undefined
                  }
                  compact={true}
                  title={
                    lc.isPaid
                      ? 'Klinik Payment Receipt & Verified Settlement Channels'
                      : 'Klinik Payment Settlement Channels'
                  }
                />
                  );
                })()}
              </div>
              {/* Returns, Medicine Quality Cases & Refund Tracking for Selected Order */}
              {(() => {
                const orderReturns = myReturns.filter((r) => r.order_id === selectedOrder.id);
                const orderRefunds = myRefunds.filter((rf) => rf.order_id === selectedOrder.id);
                if (orderReturns.length === 0 && orderRefunds.length === 0) return null;

                return (
                  <div className="pt-4 border-t border-slate-200 space-y-3">
                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                      <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                      <span>Return, Quality &amp; Refund Cases ({orderReturns.length})</span>
                    </h4>

                    {orderReturns.map((ret) => (
                      <div key={ret.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-slate-900">{ret.return_code}</span>
                            <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 text-[10px] font-semibold uppercase">
                              {ret.category.replace(/_/g, ' ')}
                            </span>
                            {ret.is_medicine_quality_incident && (
                              <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">
                                Batch Quality Quarantine Review
                              </span>
                            )}
                          </div>
                          <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-900 text-[10px] font-bold uppercase">
                            {ret.status.replace(/_/g, ' ')}
                          </span>
                        </div>

                        <p className="text-slate-700">{ret.description}</p>
                        {ret.pharmacy_response && (
                          <div className="p-2.5 bg-white rounded-lg border border-slate-200 text-[11px] text-slate-700">
                            <strong className="text-slate-900">Pharmacy Assessment:</strong> {ret.pharmacy_response}
                          </div>
                        )}
                        {ret.rejection_reason && (
                          <div className="p-2.5 bg-rose-50 rounded-lg border border-rose-200 text-[11px] text-rose-800">
                            <strong>Rejection Reason:</strong> {ret.rejection_reason}
                          </div>
                        )}

                        {ret.thread && ret.thread.length > 0 && (
                          <div className="space-y-1.5 pt-2 border-t border-slate-200 max-h-40 overflow-y-auto">
                            {ret.thread.map((msg) => (
                              <div key={msg.id} className="p-2 rounded bg-white border border-slate-200 text-[11px]">
                                <div className="flex justify-between text-[10px] text-slate-400">
                                  <span className="font-bold text-slate-700">
                                    {msg.sender_name} ({msg.sender_role})
                                  </span>
                                  <span>{new Date(msg.timestamp).toLocaleString()}</span>
                                </div>
                                <p className="text-slate-800 mt-0.5">{msg.message}</p>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Reply & Escalation */}
                        <div className="flex flex-col sm:flex-row gap-2 pt-1">
                          <input
                            type="text"
                            value={returnReplyInputs[ret.id] || ''}
                            onChange={(e) =>
                              setReturnReplyInputs((prev) => ({ ...prev, [ret.id]: e.target.value }))
                            }
                            placeholder="Add follow-up details for pharmacy / compliance..."
                            className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              const msg = (returnReplyInputs[ret.id] || '').trim();
                              if (!msg) return;
                              const res = await api.replyToReturnRequest(ret.id, msg);
                              setMyReturns((prev) =>
                                prev.map((r) => (r.id === res.returnRequest.id ? res.returnRequest : r))
                              );
                              setReturnReplyInputs((prev) => ({ ...prev, [ret.id]: '' }));
                            }}
                            className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                          >
                            Send Reply
                          </button>
                          {ret.status !== 'ESCALATED_TO_KLINIK' && ret.status !== 'RESOLVED' && (
                            <button
                              type="button"
                              onClick={() => {
                                setEscalatingId(ret.id);
                                setEscalationReason('');
                              }}
                              className="px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Flag className="w-3 h-3" />
                              <span>Escalate to Klinik</span>
                            </button>
                          )}
                        </div>

                        {escalatingId === ret.id && (
                          <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg space-y-2">
                            <input
                              type="text"
                              value={escalationReason}
                              onChange={(e) => setEscalationReason(e.target.value)}
                              placeholder="Reason for escalating to Klinik compliance support..."
                              className="w-full px-2.5 py-1.5 border border-amber-300 rounded bg-white text-xs"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEscalatingId(null)}
                                className="px-2.5 py-1 text-[11px] text-slate-600"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (escalationReason.trim().length < 3) return;
                                  const res = await api.escalateReturnRequest(ret.id, escalationReason.trim());
                                  setMyReturns((prev) =>
                                    prev.map((r) => (r.id === res.returnRequest.id ? res.returnRequest : r))
                                  );
                                  setEscalatingId(null);
                                }}
                                className="px-3 py-1 bg-amber-600 text-white rounded text-[11px] font-bold cursor-pointer"
                              >
                                Confirm Escalation
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}

                    {orderRefunds.map((rf) => (
                      <div key={rf.id} className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/70 text-xs flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-emerald-950">
                            Refund KES {rf.refund_amount_kes.toLocaleString()} ·{' '}
                            <span className="uppercase">{rf.status.replace(/_/g, ' ')}</span>
                          </div>
                          <div className="text-[11px] text-emerald-800">
                            Settlement Type:{' '}
                            {rf.payment_recipient_type === 'pharmacy_direct'
                              ? 'Direct Pharmacy M-Pesa Reversal'
                              : 'Klinik SasaPay / Gateway Reversal'}
                            {rf.refund_tx_ref ? ` · Ref: ${rf.refund_tx_ref}` : ' · Expected SLA: 5–7 business days'}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          ) : (
            <div className="p-10 bg-white rounded-2xl border border-slate-200 text-center text-xs text-slate-400">
              Select an order from the left to view timeline status.
            </div>
          )}
        </div>
      </div>

      {/* Request Return / Report Issue Modal */}
      {showReturnModal && selectedOrder && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-950/70 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-6 space-y-4 shadow-2xl border border-slate-200 my-8 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Request Return, Cancellation or Report Issue
                </h3>
                <p className="text-[11px] text-slate-500">Order #{selectedOrder.order_number}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowReturnModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-950 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                <span>48-Hour Reporting Window &amp; Statutory Consumer Rights</span>
              </div>
              <p className="leading-relaxed">
                Please submit return or quality complaints within 48 hours of delivery/collection where possible.
                This operational window does not limit your non-excludable statutory rights under the Consumer Protection Act, 2012 (Kenya). Approved refunds follow the 5–7 business day SLA via original payment channel.
              </p>
            </div>

            <form ref={returnForm.formRef} noValidate onSubmit={handleSubmitReturn} className="space-y-3 text-xs">
              <FormBannerError message={returnForm.fieldErrors.form} />
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Issue / Return Category *</label>
                <select
                  value={returnCategory}
                  onChange={(e) => setReturnCategory(e.target.value as ReturnRequestCategory)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                >
                  <option value="incorrect_product">Incorrect Product Delivered</option>
                  <option value="damaged_product">Damaged Product / Broken Packaging</option>
                  <option value="expired_product">Expired Product (Medicine Safety)</option>
                  <option value="defective_product">Defective Product</option>
                  <option value="incomplete_order">Incomplete Order / Missing Items</option>
                  <option value="suspected_counterfeit">Suspected Counterfeit / Tampered Seal</option>
                  <option value="quality_concern">Medicine Quality Concern</option>
                  <option value="cancellation_request">Order Cancellation Request</option>
                  <option value="refund_request">Refund Request</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Preferred Resolution *</label>
                <select
                  value={returnResolution}
                  onChange={(e) =>
                    setReturnResolution(e.target.value as ReturnRequest['requested_resolution'])
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                >
                  <option value="refund">Refund to Original Payment Method</option>
                  <option value="replacement">Replacement Product Dispatch</option>
                  <option value="cancellation">Cancel Order &amp; Reverse Payment</option>
                  <option value="investigation">Clinical Quality &amp; Safety Investigation</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description of Issue *</label>
                <textarea
                  name="returnDescription"
                  rows={3}
                  value={returnDescription}
                  onChange={(e) => {
                    setReturnDescription(e.target.value);
                    returnForm.clearFieldError('returnDescription');
                  }}
                  placeholder="Describe what happened, batch number if visible, or missing items..."
                  className={getInputErrorClass(returnForm.fieldErrors.returnDescription)}
                />
                <FormFieldError message={returnForm.fieldErrors.returnDescription} />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Supporting Evidence (Photos / Receipt PDF - optional)
                </label>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  multiple
                  onChange={handleReturnEvidenceChange}
                  className="w-full text-[11px] text-slate-600"
                />
                {returnEvidenceNames.length > 0 && (
                  <div className="text-[11px] text-emerald-700 mt-1">
                    Attached: {returnEvidenceNames.join(', ')}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    returnForm.resetFormState();
                    setShowReturnModal(false);
                  }}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={returnForm.isSubmitting}
                  isSlow={returnForm.isSlow}
                  label="Submit Return / Issue"
                  loadingLabel="Submitting..."
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg text-xs"
                />
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
