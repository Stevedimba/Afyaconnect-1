import { storageManager } from './storage.ts';
import {
  CustomerOrder,
  DeliveryTask,
  PrescriptionTicket,
  PrescriptionTicketStatus,
  PrescriptionUploadSubmission,
} from '../types/index.ts';

function mapTicketStatusToRxUploadStatus(
  ticketStatus: PrescriptionTicketStatus
): PrescriptionUploadSubmission['status'] {
  switch (ticketStatus) {
    case 'NEW – AWAITING PHARMACY RESPONSE':
    case 'NEW':
      return 'submitted';
    case 'VIEWED':
    case 'QUOTATION IN PROGRESS':
    case 'NEEDS CLARIFICATION':
    case 'CLARIFICATION REQUESTED':
    case 'PATIENT RESPONDED – AWAITING PHARMACIST REVIEW':
    case 'PATIENT RESPONDED':
    case 'ON HOLD':
    case 'PARTIALLY AVAILABLE':
      return 'under_review';
    case 'QUOTATION SENT':
    case 'CUSTOMER REVIEW':
      return 'quoted';
    case 'ACCEPTED':
    case 'PAYMENT PENDING':
      return 'awaiting_payment';
    case 'PAID':
      return 'paid';
    case 'PROCESSING':
      return 'processing';
    case 'READY FOR COLLECTION':
      return 'ready_for_collection';
    case 'OUT FOR DELIVERY':
      return 'out_for_delivery';
    case 'COMPLETED':
      return 'completed';
    case 'REJECTED':
    case 'DECLINED':
      return 'rejected';
    case 'CANCELLED':
    case 'EXPIRED':
      return 'cancelled';
    default:
      return 'under_review';
  }
}

function mapTicketStatusToOrderStatus(
  ticketStatus: PrescriptionTicketStatus
): CustomerOrder['status'] {
  switch (ticketStatus) {
    case 'NEW – AWAITING PHARMACY RESPONSE':
    case 'NEW':
    case 'VIEWED':
    case 'QUOTATION IN PROGRESS':
    case 'QUOTATION SENT':
    case 'CUSTOMER REVIEW':
    case 'ACCEPTED':
    case 'PAYMENT PENDING':
    case 'NEEDS CLARIFICATION':
    case 'CLARIFICATION REQUESTED':
    case 'PATIENT RESPONDED – AWAITING PHARMACIST REVIEW':
    case 'PATIENT RESPONDED':
    case 'ON HOLD':
    case 'PARTIALLY AVAILABLE':
      return 'awaiting_payment';
    case 'PAID':
      return 'paid';
    case 'PROCESSING':
      return 'processing';
    case 'READY FOR COLLECTION':
      return 'ready_for_collection';
    case 'OUT FOR DELIVERY':
      return 'out_for_delivery';
    case 'COMPLETED':
      return 'completed';
    case 'REJECTED':
    case 'DECLINED':
    case 'CANCELLED':
    case 'EXPIRED':
      return 'cancelled';
    default:
      return 'pending';
  }
}

function mapOrderStatusToTicketStatus(order: CustomerOrder): PrescriptionTicketStatus {
  const s = (order.status || '').toLowerCase();
  if (s === 'completed' || s === 'delivered') return 'COMPLETED';
  if (s === 'cancelled') return 'CANCELLED';
  if (s === 'out_for_delivery' || s === 'dispatched') return 'OUT FOR DELIVERY';
  if (s === 'ready_for_collection' || s === 'ready_for_pickup') return 'READY FOR COLLECTION';
  if (s === 'processing') {
    // Keep newly paid OTC orders in PAID unless packing explicitly happened
    return order.payment_status === 'paid' || order.payment_status === 'verified' ? 'PAID' : 'PROCESSING';
  }
  if (s === 'paid' || order.payment_status === 'paid' || order.payment_status === 'verified') return 'PAID';
  if (s === 'awaiting_payment' || s === 'awaiting_verification') return 'PAYMENT PENDING';
  return 'NEW – AWAITING PHARMACY RESPONSE';
}

export interface SyncLinkedRecordsParams {
  source?: 'ticket' | 'order' | 'task';
  ticketId?: string;
  orderId?: string;
  deliveryTaskId?: string;
  rxId?: string;
  actorId?: string;
  actorName?: string;
  actorRole?: string;
  comments?: string;
}

/**
 * Keeps PrescriptionTicket, CustomerOrder, PrescriptionUploadSubmission, and DeliveryTask
 * synchronized cleanly through every lifecycle transition.
 */
export function syncLinkedRecords(params: SyncLinkedRecordsParams): {
  ticket?: PrescriptionTicket;
  order?: CustomerOrder;
  rxUpload?: PrescriptionUploadSubmission;
  task?: DeliveryTask;
} {
  const db = storageManager.getState();
  const tickets = db.prescriptionTickets || (db.prescriptionTickets = []);
  const orders = db.customerOrders || (db.customerOrders = []);
  const rxUploads = db.prescriptionUploads || (db.prescriptionUploads = []);
  const tasks = db.deliveryTasks || (db.deliveryTasks = []);
  const now = new Date().toISOString();

  // Locate task first if specified
  let task = params.deliveryTaskId
    ? tasks.find((t) => t.id === params.deliveryTaskId)
    : undefined;

  let ticket =
    (params.ticketId ? tickets.find((t) => t.id === params.ticketId || t.ticket_number === params.ticketId) : undefined) ||
    (params.orderId ? tickets.find((t) => t.order_id === params.orderId) : undefined) ||
    (task?.prescription_id ? tickets.find((t) => t.id === task!.prescription_id || t.ticket_number === task!.prescription_id) : undefined) ||
    (task ? tickets.find((t) => t.delivery_task_id === task!.id) : undefined);

  let order =
    (params.orderId ? orders.find((o) => o.id === params.orderId || o.order_number === params.orderId) : undefined) ||
    (ticket?.order_id ? orders.find((o) => o.id === ticket!.order_id || o.order_number === ticket!.order_id) : undefined) ||
    (ticket ? orders.find((o) => o.ticket_id === ticket!.id || o.prescription_id === ticket!.id) : undefined) ||
    (task?.order_id ? orders.find((o) => o.id === task!.order_id || o.order_number === task!.order_id) : undefined) ||
    (task ? orders.find((o) => o.delivery_task_id === task!.id) : undefined);

  if (!ticket && order?.ticket_id) {
    ticket = tickets.find((t) => t.id === order!.ticket_id || t.ticket_number === order!.ticket_id);
  }
  if (!ticket && order?.prescription_id) {
    ticket = tickets.find((t) => t.id === order!.prescription_id || t.ticket_number === order!.prescription_id);
  }
  if (!task && (ticket?.delivery_task_id || order?.delivery_task_id)) {
    const dtId = ticket?.delivery_task_id || order?.delivery_task_id;
    task = tasks.find((t) => t.id === dtId);
  }

  const rxLookupId = params.rxId || ticket?.id || order?.prescription_id;
  const rxUpload = rxLookupId
    ? rxUploads.find((r) => r.id === rxLookupId || r.prescription_number === rxLookupId)
    : undefined;

  // Enforce mutual reference IDs
  if (ticket && order) {
    if (!ticket.order_id) ticket.order_id = order.id;
    if (!order.ticket_id) order.ticket_id = ticket.id;
  }
  if (ticket && task && !ticket.delivery_task_id) {
    ticket.delivery_task_id = task.id;
  }
  if (order && task && !order.delivery_task_id) {
    order.delivery_task_id = task.id;
  }

  const source = params.source || (params.ticketId ? 'ticket' : params.orderId ? 'order' : 'task');

  if (source === 'ticket' && ticket) {
    const isPaidTicket =
      ticket.payment_status === 'paid' ||
      ['PAID', 'PROCESSING', 'READY FOR COLLECTION', 'OUT FOR DELIVERY', 'COMPLETED'].includes(ticket.status);

    if (isPaidTicket) {
      ticket.payment_status = 'paid';
      if (!ticket.paid_at) ticket.paid_at = now;
      if (ticket.quotation) {
        ticket.quotation.status = 'accepted';
        ticket.quotation.is_locked = true;
        if (!ticket.quotation.locked_at) ticket.quotation.locked_at = ticket.paid_at;
      }
    }
    if (ticket.status === 'COMPLETED' && !ticket.completed_at) {
      ticket.completed_at = now;
    }

    if (rxUpload) {
      rxUpload.status = mapTicketStatusToRxUploadStatus(ticket.status);
      if (isPaidTicket) {
        rxUpload.payment_status = 'paid';
      } else if (ticket.payment_status === 'refunded') {
        rxUpload.payment_status = 'refunded';
      }
      if (ticket.payment_reference) {
        rxUpload.payment_reference = ticket.payment_reference;
      }
      if (ticket.quotation) {
        rxUpload.quoted_price = ticket.quotation.grand_total_kes;
        rxUpload.quoted_items = (ticket.quotation.items || []).map((i) => ({
          name: i.medicine_name,
          quantity: i.quantity,
          price: i.unit_price_kes,
        }));
      }
      rxUpload.updated_at = now;
    }

    if (order) {
      order.status = mapTicketStatusToOrderStatus(ticket.status);
      if (isPaidTicket) {
        order.payment_status = 'paid';
        if (!order.paid_at) order.paid_at = ticket.paid_at || now;
      }
      if (ticket.payment_reference && !order.payment_reference) {
        order.payment_reference = ticket.payment_reference;
      }
      if (ticket.completed_at) {
        order.completed_at = ticket.completed_at;
      }
      if (ticket.pickup_verification_code) order.pickup_verification_code = ticket.pickup_verification_code;
      if (ticket.pickup_verification_status) order.pickup_verification_status = ticket.pickup_verification_status;
      if (ticket.pickup_verified_by) order.pickup_verified_by = ticket.pickup_verified_by;
      if (ticket.pickup_verified_at) order.pickup_verified_at = ticket.pickup_verified_at;
      if (ticket.pickup_id_document) order.pickup_id_document = ticket.pickup_id_document;
      if (ticket.delivery_otp) order.delivery_otp = ticket.delivery_otp;
      if (ticket.dispatch_pickup_code) order.dispatch_pickup_code = ticket.dispatch_pickup_code;
      if (ticket.assigned_courier_id) order.assigned_courier_id = ticket.assigned_courier_id;
      if (ticket.assigned_courier_name) order.assigned_courier_name = ticket.assigned_courier_name;
      if (ticket.assigned_fleet_id) order.assigned_fleet_id = ticket.assigned_fleet_id;
      if (ticket.assigned_fleet_name) order.assigned_fleet_name = ticket.assigned_fleet_name;
      order.updated_at = now;
    }
  } else if (source === 'order' && order) {
    const isPaidOrder =
      order.payment_status === 'paid' ||
      order.payment_status === 'verified' ||
      ['paid', 'processing', 'ready_for_collection', 'ready_for_pickup', 'out_for_delivery', 'dispatched', 'delivered', 'completed'].includes(order.status);
    if (isPaidOrder && !order.paid_at) {
      order.paid_at = now;
    }
    if ((order.status === 'completed' || order.status === 'delivered') && !order.completed_at) {
      order.completed_at = now;
    }

    if (ticket) {
      const prevStatus = ticket.status;
      const targetTicketStatus = mapOrderStatusToTicketStatus(order);
      if (ticket.status !== targetTicketStatus && ticket.status !== 'COMPLETED') {
        ticket.status = targetTicketStatus;
        ticket.audit_trail = ticket.audit_trail || [];
        ticket.audit_trail.push({
          timestamp: now,
          user_id: params.actorId || order.customer_id || 'system',
          user_name: params.actorName || order.customer_name || 'System Sync',
          user_role: params.actorRole || 'system',
          previous_status: prevStatus,
          new_status: targetTicketStatus,
          comments: params.comments || `Synchronized from Order #${order.order_number || order.id} (${order.status})`,
        });
      }
      if (isPaidOrder) {
        ticket.payment_status = 'paid';
        if (!ticket.paid_at) ticket.paid_at = order.paid_at || now;
        if (ticket.quotation) {
          ticket.quotation.status = 'accepted';
          ticket.quotation.is_locked = true;
          if (!ticket.quotation.locked_at) ticket.quotation.locked_at = ticket.paid_at;
        }
      }
      if (order.payment_reference) ticket.payment_reference = order.payment_reference;
      if (order.payment_method) ticket.payment_method = order.payment_method;
      if (order.completed_at) ticket.completed_at = order.completed_at;
      if (order.pickup_verification_code) ticket.pickup_verification_code = order.pickup_verification_code;
      if (order.pickup_verification_status) ticket.pickup_verification_status = order.pickup_verification_status;
      if (order.pickup_verified_by) ticket.pickup_verified_by = order.pickup_verified_by;
      if (order.pickup_verified_at) ticket.pickup_verified_at = order.pickup_verified_at;
      if (order.pickup_id_document) ticket.pickup_id_document = order.pickup_id_document;
      if (order.delivery_otp) ticket.delivery_otp = order.delivery_otp;
      if (order.dispatch_pickup_code) ticket.dispatch_pickup_code = order.dispatch_pickup_code;
      if (order.assigned_courier_id) ticket.assigned_courier_id = order.assigned_courier_id;
      if (order.assigned_courier_name) ticket.assigned_courier_name = order.assigned_courier_name;
      if (order.assigned_fleet_id) ticket.assigned_fleet_id = order.assigned_fleet_id;
      if (order.assigned_fleet_name) ticket.assigned_fleet_name = order.assigned_fleet_name;
      ticket.updated_at = now;
    }

    if (rxUpload) {
      rxUpload.status = ticket ? mapTicketStatusToRxUploadStatus(ticket.status) : (order.status === 'delivered' || order.status === 'completed' ? 'completed' : isPaidOrder ? 'paid' : rxUpload.status);
      if (isPaidOrder) rxUpload.payment_status = 'paid';
      if (order.payment_reference) rxUpload.payment_reference = order.payment_reference;
      rxUpload.updated_at = now;
    }
  } else if (source === 'task' && task) {
    if (rxUpload) {
      if (task.status === 'delivered') {
        rxUpload.status = 'completed';
        rxUpload.payment_status = 'paid';
      } else if (task.status === 'out_for_delivery') {
        rxUpload.status = 'out_for_delivery';
        rxUpload.payment_status = 'paid';
      }
      rxUpload.updated_at = now;
    }
    if (ticket && ticket.status === 'COMPLETED' && !ticket.completed_at) {
      ticket.completed_at = task.delivered_at || now;
      ticket.payment_status = 'paid';
      if (!ticket.paid_at) ticket.paid_at = ticket.completed_at;
    }
    if (order && (order.status === 'delivered' || order.status === 'completed')) {
      order.status = 'completed';
      order.payment_status = 'paid';
      if (!order.completed_at) order.completed_at = task.delivered_at || now;
      if (!order.paid_at) order.paid_at = order.completed_at;
    }
  }

  return { ticket, order, rxUpload, task };
}

export function validateTicketCompletionPrerequisites(params: {
  ticket: PrescriptionTicket;
  order?: CustomerOrder;
  task?: DeliveryTask;
  actorRole?: string;
  authorizedException?: boolean;
  exceptionReason?: string;
}): { allowed: boolean; error?: string; isExceptionUsed?: boolean } {
  const { ticket, order, task, actorRole = '', authorizedException = false, exceptionReason = '' } = params;

  const isPaid =
    ticket.payment_status === 'paid' ||
    (ticket as any).payment_status === 'verified' ||
    order?.payment_status === 'paid' ||
    order?.payment_status === 'verified' ||
    ['PAID', 'PROCESSING', 'READY FOR COLLECTION', 'OUT FOR DELIVERY', 'COMPLETED'].includes(ticket.status) ||
    (ticket.audit_trail || []).some((a) => a.new_status === 'PAID');

  const isPickupFulfilled =
    ticket.delivery_type === 'collection' &&
    (ticket.pickup_verification_status === 'verified' ||
      order?.pickup_verification_status === 'verified');

  const isDeliveryFulfilled =
    ticket.delivery_type !== 'collection' &&
    (task?.status === 'delivered' ||
      task?.otp_verified === true ||
      order?.status === 'delivered' ||
      order?.status === 'completed');

  if (isPaid && (isPickupFulfilled || isDeliveryFulfilled)) {
    return { allowed: true, isExceptionUsed: false };
  }

  const normalizedRole = actorRole.toLowerCase();
  const isAuthorizedAdmin = ['admin', 'superadmin', 'centre_admin'].includes(normalizedRole);

  if (authorizedException) {
    if (!isAuthorizedAdmin) {
      return {
        allowed: false,
        error: 'Only an authorized Pharmacy Administrator or SuperAdmin can execute an administrative completion exception.',
      };
    }
    if (!exceptionReason || exceptionReason.trim().length < 5) {
      return {
        allowed: false,
        error: 'A mandatory audit reason (at least 5 characters) is required when completing a ticket via administrative exception.',
      };
    }
    return { allowed: true, isExceptionUsed: true };
  }

  const missing: string[] = [];
  if (!isPaid) {
    missing.push('verified customer payment (status must be PAID)');
  }
  if (ticket.delivery_type === 'collection' && !isPickupFulfilled) {
    missing.push('self-pickup verification (6-digit PIN & ID check)');
  } else if (ticket.delivery_type !== 'collection' && !isDeliveryFulfilled) {
    missing.push('courier proof of delivery (OTP or rider delivery confirmation)');
  }

  return {
    allowed: false,
    error: `Cannot mark ticket as COMPLETED before prerequisites are met: missing ${missing.join(' and ')}. Complete normal verification or use an Authorized Admin Exception with an audit reason.`,
  };
}
