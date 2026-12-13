import {
  CustomerOrder,
  DeliveryTask,
  PrescriptionTicket,
  PrescriptionUploadSubmission,
} from '../types';

export type CustomerLifecycleLabel =
  | 'Awaiting Pharmacy Response'
  | 'Under Review'
  | 'Action Required'
  | 'Quotation Received'
  | 'Awaiting Payment'
  | 'Awaiting Verification'
  | 'Amount Mismatch'
  | 'Payment Rejected'
  | 'Paid'
  | 'Processing'
  | 'Ready for Collection'
  | 'Out for Delivery'
  | 'Completed'
  | 'Rejected'
  | 'Cancelled'
  | 'On Hold';

export type LifecycleTone = 'emerald' | 'blue' | 'amber' | 'purple' | 'rose' | 'slate' | 'teal';

export interface AuthoritativeLifecycleState {
  customerLabel: CustomerLifecycleLabel;
  tone: LifecycleTone;
  isPaid: boolean;
  isCompleted: boolean;
  isTerminal: boolean;
  paymentStatus: 'unpaid' | 'paid' | 'refunded';
  fulfilmentStatus:
    | 'pending'
    | 'quoted'
    | 'awaiting_payment'
    | 'paid'
    | 'processing'
    | 'ready_for_collection'
    | 'out_for_delivery'
    | 'completed'
    | 'rejected'
    | 'cancelled';
}

export function mapTicketStatusToCustomerLabel(
  status?: string,
  paymentStatus?: string
): { label: CustomerLifecycleLabel; tone: LifecycleTone } {
  const s = (status || '').toUpperCase().trim();
  const ps = (paymentStatus || '').toLowerCase().trim();

  if (s === 'COMPLETED') {
    return { label: 'Completed', tone: 'emerald' };
  }
  if (s === 'REJECTED' || s === 'DECLINED') {
    return { label: 'Rejected', tone: 'rose' };
  }
  if (s === 'CANCELLED' || s === 'EXPIRED') {
    return { label: 'Cancelled', tone: 'slate' };
  }
  if (s === 'OUT FOR DELIVERY') {
    return { label: 'Out for Delivery', tone: 'blue' };
  }
  if (s === 'READY FOR COLLECTION') {
    return { label: 'Ready for Collection', tone: 'teal' };
  }
  if (s === 'PROCESSING') {
    return { label: 'Processing', tone: 'blue' };
  }
  if (s === 'PAID') {
    return { label: 'Paid', tone: 'emerald' };
  }
  if (s === 'PAYMENT PENDING' || s === 'ACCEPTED') {
    if (ps === 'paid') {
      return { label: 'Paid', tone: 'emerald' };
    }
    return { label: 'Awaiting Payment', tone: 'amber' };
  }
  if (s === 'QUOTATION SENT' || s === 'CUSTOMER REVIEW') {
    return { label: 'Quotation Received', tone: 'purple' };
  }
  if (s === 'CLARIFICATION REQUESTED' || s === 'NEEDS CLARIFICATION') {
    return { label: 'Action Required', tone: 'amber' };
  }
  if (s === 'ON HOLD') {
    return { label: 'On Hold', tone: 'amber' };
  }
  if (
    s === 'VIEWED' ||
    s === 'QUOTATION IN PROGRESS' ||
    s === 'PATIENT RESPONDED – AWAITING PHARMACIST REVIEW' ||
    s === 'PATIENT RESPONDED' ||
    s === 'PARTIALLY AVAILABLE'
  ) {
    return { label: 'Under Review', tone: 'blue' };
  }
  return { label: 'Awaiting Pharmacy Response', tone: 'blue' };
}

export function mapOrderStatusToCustomerLabel(
  status?: string,
  paymentStatus?: string
): { label: CustomerLifecycleLabel; tone: LifecycleTone } {
  const s = (status || '').toLowerCase().trim();
  const ps = (paymentStatus || '').toLowerCase().trim();

  if (s === 'completed' || s === 'delivered') {
    return { label: 'Completed', tone: 'emerald' };
  }
  if (s === 'cancelled') {
    return { label: 'Cancelled', tone: 'slate' };
  }
  if (
    s === 'picked_up' ||
    s === 'out_for_delivery' ||
    s === 'dispatched' ||
    s === 'arrived_at_customer'
  ) {
    return { label: 'Out for Delivery', tone: 'blue' };
  }
  if (s === 'ready_for_collection' || s === 'ready_for_pickup') {
    return { label: 'Ready for Collection', tone: 'teal' };
  }
  if (s === 'processing' || s === 'assigned' || s === 'accepted' || s === 'arrived_at_pickup') {
    return { label: 'Processing', tone: 'blue' };
  }
  if (s === 'paid' || ps === 'paid' || ps === 'verified') {
    return { label: 'Paid', tone: 'emerald' };
  }
  if (ps === 'amount_mismatch') {
    return { label: 'Amount Mismatch', tone: 'rose' };
  }
  if (ps === 'rejected') {
    return { label: 'Payment Rejected', tone: 'rose' };
  }
  if (s === 'awaiting_verification' || ps === 'pending_verification') {
    return { label: 'Awaiting Verification', tone: 'amber' };
  }
  if (s === 'awaiting_payment' || s === 'pending') {
    return { label: 'Awaiting Payment', tone: 'amber' };
  }
  return { label: 'Awaiting Pharmacy Response', tone: 'blue' };
}

export function mapRxUploadStatusToCustomerLabel(
  status?: string,
  paymentStatus?: string
): { label: CustomerLifecycleLabel; tone: LifecycleTone } {
  const s = (status || '').toLowerCase().trim();
  const ps = (paymentStatus || '').toLowerCase().trim();

  if (s === 'completed' || s === 'delivered' || s === 'dispensed') {
    return { label: 'Completed', tone: 'emerald' };
  }
  if (s === 'rejected') {
    return { label: 'Rejected', tone: 'rose' };
  }
  if (s === 'cancelled') {
    return { label: 'Cancelled', tone: 'slate' };
  }
  if (s === 'out_for_delivery') {
    return { label: 'Out for Delivery', tone: 'blue' };
  }
  if (s === 'ready_for_collection') {
    return { label: 'Ready for Collection', tone: 'teal' };
  }
  if (s === 'processing') {
    return { label: 'Processing', tone: 'blue' };
  }
  if (s === 'paid' || s === 'approved' || ps === 'paid') {
    return { label: 'Paid', tone: 'emerald' };
  }
  if (s === 'awaiting_payment') {
    return { label: 'Awaiting Payment', tone: 'amber' };
  }
  if (s === 'quoted') {
    return { label: 'Quotation Received', tone: 'purple' };
  }
  if (s === 'under_review' || s === 'awaiting_review' || s === 'awaiting_quotation') {
    return { label: 'Under Review', tone: 'blue' };
  }
  return { label: 'Awaiting Pharmacy Response', tone: 'blue' };
}

/**
 * Authoritative lifecycle derivation across Ticket, CustomerOrder, DeliveryTask,
 * and legacy PrescriptionUploadSubmission.
 * Prevents stale sub-records (e.g., rx.status === 'awaiting_payment') from ever
 * overriding confirmed payment or completion states.
 */
export function deriveAuthoritativeLifecycleState(params: {
  ticket?: Partial<PrescriptionTicket> | null;
  order?: Partial<CustomerOrder> | null;
  deliveryTask?: Partial<DeliveryTask> | null;
  prescriptionUpload?: Partial<PrescriptionUploadSubmission> | null;
}): AuthoritativeLifecycleState {
  const { ticket, order, deliveryTask, prescriptionUpload } = params;

  const tStatus = (ticket?.status || '').toUpperCase().trim();
  const oStatus = (order?.status || '').toLowerCase().trim();
  const rxStatus = (prescriptionUpload?.status || '').toLowerCase().trim();
  const dStatus = (deliveryTask?.status || '').toLowerCase().trim();

  const isCompleted =
    tStatus === 'COMPLETED' ||
    oStatus === 'completed' ||
    oStatus === 'delivered' ||
    dStatus === 'delivered' ||
    ticket?.pickup_verification_status === 'verified' ||
    order?.pickup_verification_status === 'verified' ||
    rxStatus === 'completed' ||
    rxStatus === 'delivered' ||
    rxStatus === 'dispensed';

  const isRejected =
    tStatus === 'REJECTED' ||
    tStatus === 'DECLINED' ||
    rxStatus === 'rejected';

  const isCancelled =
    tStatus === 'CANCELLED' ||
    tStatus === 'EXPIRED' ||
    oStatus === 'cancelled' ||
    rxStatus === 'cancelled' ||
    dStatus === 'cancelled';

  const isPaid =
    isCompleted ||
    ticket?.payment_status === 'paid' ||
    (ticket as any)?.payment_status === 'verified' ||
    order?.payment_status === 'paid' ||
    order?.payment_status === 'verified' ||
    prescriptionUpload?.payment_status === 'paid' ||
    (prescriptionUpload as any)?.payment_status === 'verified' ||
    ['PAID', 'PROCESSING', 'READY FOR COLLECTION', 'OUT FOR DELIVERY', 'COMPLETED'].includes(tStatus) ||
    [
      'paid',
      'processing',
      'assigned',
      'accepted',
      'arrived_at_pickup',
      'picked_up',
      'ready_for_pickup',
      'ready_for_collection',
      'out_for_delivery',
      'arrived_at_customer',
      'dispatched',
      'delivered',
      'completed',
    ].includes(oStatus) ||
    ['paid', 'approved', 'processing', 'ready_for_collection', 'out_for_delivery', 'dispensed', 'delivered', 'completed'].includes(rxStatus);

  const paymentStatus: 'unpaid' | 'paid' | 'refunded' =
    ticket?.payment_status === 'refunded' || order?.payment_status === 'refunded' || prescriptionUpload?.payment_status === 'refunded'
      ? 'refunded'
      : isPaid
      ? 'paid'
      : 'unpaid';

  if (isCompleted) {
    return {
      customerLabel: 'Completed',
      tone: 'emerald',
      isPaid: true,
      isCompleted: true,
      isTerminal: true,
      paymentStatus: paymentStatus === 'refunded' ? 'refunded' : 'paid',
      fulfilmentStatus: 'completed',
    };
  }

  if (isRejected) {
    return {
      customerLabel: 'Rejected',
      tone: 'rose',
      isPaid,
      isCompleted: false,
      isTerminal: true,
      paymentStatus,
      fulfilmentStatus: 'rejected',
    };
  }

  if (isCancelled) {
    return {
      customerLabel: 'Cancelled',
      tone: 'slate',
      isPaid,
      isCompleted: false,
      isTerminal: true,
      paymentStatus,
      fulfilmentStatus: 'cancelled',
    };
  }

  if (
    tStatus === 'OUT FOR DELIVERY' ||
    oStatus === 'picked_up' ||
    oStatus === 'out_for_delivery' ||
    oStatus === 'arrived_at_customer' ||
    oStatus === 'dispatched' ||
    dStatus === 'picked_up' ||
    dStatus === 'out_for_delivery' ||
    dStatus === 'arrived_at_customer' ||
    rxStatus === 'out_for_delivery'
  ) {
    return {
      customerLabel: 'Out for Delivery',
      tone: 'blue',
      isPaid: true,
      isCompleted: false,
      isTerminal: false,
      paymentStatus: 'paid',
      fulfilmentStatus: 'out_for_delivery',
    };
  }

  if (
    tStatus === 'READY FOR COLLECTION' ||
    oStatus === 'ready_for_collection' ||
    oStatus === 'ready_for_pickup' ||
    rxStatus === 'ready_for_collection'
  ) {
    return {
      customerLabel: 'Ready for Collection',
      tone: 'teal',
      isPaid: true,
      isCompleted: false,
      isTerminal: false,
      paymentStatus: 'paid',
      fulfilmentStatus: 'ready_for_collection',
    };
  }

  if (
    tStatus === 'PROCESSING' ||
    oStatus === 'processing' ||
    oStatus === 'assigned' ||
    oStatus === 'accepted' ||
    oStatus === 'arrived_at_pickup' ||
    dStatus === 'assigned' ||
    dStatus === 'accepted' ||
    dStatus === 'arrived_at_pickup' ||
    rxStatus === 'processing'
  ) {
    return {
      customerLabel: 'Processing',
      tone: 'blue',
      isPaid: true,
      isCompleted: false,
      isTerminal: false,
      paymentStatus: 'paid',
      fulfilmentStatus: 'processing',
    };
  }

  if (isPaid) {
    return {
      customerLabel: 'Paid',
      tone: 'emerald',
      isPaid: true,
      isCompleted: false,
      isTerminal: false,
      paymentStatus: 'paid',
      fulfilmentStatus: 'paid',
    };
  }

  if (ticket) {
    const mapped = mapTicketStatusToCustomerLabel(ticket.status, ticket.payment_status);
    return {
      customerLabel: mapped.label,
      tone: mapped.tone,
      isPaid: false,
      isCompleted: false,
      isTerminal: false,
      paymentStatus: 'unpaid',
      fulfilmentStatus:
        mapped.label === 'Awaiting Payment'
          ? 'awaiting_payment'
          : mapped.label === 'Quotation Received'
          ? 'quoted'
          : 'pending',
    };
  }

  if (order) {
    const mapped = mapOrderStatusToCustomerLabel(order.status, order.payment_status);
    return {
      customerLabel: mapped.label,
      tone: mapped.tone,
      isPaid: false,
      isCompleted: false,
      isTerminal: false,
      paymentStatus: 'unpaid',
      fulfilmentStatus:
        mapped.label === 'Awaiting Payment' ||
        mapped.label === 'Awaiting Verification' ||
        mapped.label === 'Amount Mismatch' ||
        mapped.label === 'Payment Rejected'
          ? 'awaiting_payment'
          : 'pending',
    };
  }

  const mapped = mapRxUploadStatusToCustomerLabel(prescriptionUpload?.status, prescriptionUpload?.payment_status);
  return {
    customerLabel: mapped.label,
    tone: mapped.tone,
    isPaid: false,
    isCompleted: false,
    isTerminal: false,
    paymentStatus: 'unpaid',
    fulfilmentStatus:
      mapped.label === 'Awaiting Payment'
        ? 'awaiting_payment'
        : mapped.label === 'Quotation Received'
        ? 'quoted'
        : 'pending',
  };
}

export function getCustomerLifecycleBadgeClass(tone: LifecycleTone): string {
  switch (tone) {
    case 'emerald':
      return 'bg-emerald-100 text-emerald-900 border border-emerald-300';
    case 'teal':
      return 'bg-teal-100 text-teal-900 border border-teal-300';
    case 'blue':
      return 'bg-blue-100 text-blue-900 border border-blue-200';
    case 'purple':
      return 'bg-purple-100 text-purple-900 border border-purple-200';
    case 'amber':
      return 'bg-amber-100 text-amber-900 border border-amber-300';
    case 'rose':
      return 'bg-rose-100 text-rose-900 border border-rose-200';
    case 'slate':
    default:
      return 'bg-slate-100 text-slate-700 border border-slate-200';
  }
}
