export interface PurchaseOrderItem {
  id: string;
  inventory_id?: string;
  item_name: string;
  generic_name?: string;
  dosage_form?: string;
  strength?: string;
  pack_size: string;
  quantity: number;
  unit_cost_kes: number;
  subtotal_kes: number;
  notes?: string;
}

export type PurchaseOrderStatus =
  | 'Draft'
  | 'Pending Approval'
  | 'PO Approved'
  | 'Sent to Supplier'
  | 'In Transit'
  | 'Delivered'
  | 'Credit Pending'
  | 'Cancelled';

export type PurchaseOrderUrgency = 'Routine' | 'Urgent (Stockout Risk)' | 'Emergency';

export interface PurchaseOrder {
  id: string;
  po_number: string;
  pharmacy_id: string;
  supplier_id: string;
  supplier_name: string;
  supplier_code: string;
  supplier_phone?: string;
  supplier_email?: string;
  supplier_lead_time?: string;
  requisition_date: string;
  expected_delivery_date: string;
  destination_branch: string;
  urgency: PurchaseOrderUrgency;
  payment_terms: string;
  status: PurchaseOrderStatus;
  items: PurchaseOrderItem[];
  total_amount_kes: number;
  requisition_notes?: string;
  requested_by_name: string;
  requested_by_role: string;
  approved_by_name?: string;
  approved_at?: string;
  created_at: string;
  received_at?: string;
  grn_number?: string;
}

export interface PharmaceuticalSupplier {
  id: string;
  code: string;
  name: string;
  category: string;
  leadTime: string;
  email: string;
  phone: string;
  location: string;
  ppbLicense: string;
  paymentTerms: string;
  minimumOrderKes: number;
  activePO?: string;
  status?: PurchaseOrderStatus;
}
