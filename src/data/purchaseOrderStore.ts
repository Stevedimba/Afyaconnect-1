import { PurchaseOrder, PharmaceuticalSupplier } from '../types/purchaseOrder';

export const VERIFIED_KENYAN_SUPPLIERS: PharmaceuticalSupplier[] = [
  {
    id: 'sup-001',
    code: 'SUP-001',
    name: 'Medsource Kenya Ltd',
    category: 'Essential Generics & Wholesaler (GDP Certified)',
    leadTime: '24 hours',
    email: 'orders@medsource.co.ke',
    phone: '+254 709 822 000',
    location: 'Enterprise Road, Industrial Area, Nairobi',
    ppbLicense: 'PPB/WHL/2026/0142',
    paymentTerms: '30 Days Net',
    minimumOrderKes: 5000,
    activePO: 'PO-2026-881 (Metformin 500mg, 50 packs)',
    status: 'PO Approved',
  },
  {
    id: 'sup-002',
    code: 'SUP-002',
    name: 'Surgipharm Ltd',
    category: 'Multinational Brands & Cold-Chain Logistics',
    leadTime: '48 hours',
    email: 'orders@surgipharm.com',
    phone: '+254 722 204 466',
    location: 'Road C, Off Enterprise Road, Nairobi',
    ppbLicense: 'PPB/WHL/2026/0088',
    paymentTerms: 'Credit 60 Days',
    minimumOrderKes: 10000,
    activePO: 'PO-2026-882 (Amlodipine 10mg, 30 packs)',
    status: 'In Transit',
  },
  {
    id: 'sup-003',
    code: 'SUP-003',
    name: 'KEMSA National Depot',
    category: 'Universal Healthcare Essential Supplies & Public Depot',
    leadTime: '3–5 days',
    email: 'supplychain@kemsa.co.ke',
    phone: '+254 20 392 2000',
    location: 'Commercial Street, Industrial Area, Nairobi',
    ppbLicense: 'PPB/DEP/2026/0001',
    paymentTerms: '30 Days Net',
    minimumOrderKes: 5000,
    activePO: 'PO-2026-879 (Losartan 50mg, 100 packs)',
    status: 'Delivered',
  },
  {
    id: 'sup-004',
    code: 'SUP-004',
    name: 'Cosmos Pharmaceuticals',
    category: 'Local GMP Manufacturer & Parenterals',
    leadTime: '24 hours',
    email: 'sales@cosmos-pharm.com',
    phone: '+254 733 600 400',
    location: 'Rangwe Road, Off Lunga Lunga Road, Industrial Area, Nairobi',
    ppbLicense: 'PPB/MFG/2026/0019',
    paymentTerms: 'Credit Note / Return Offset',
    minimumOrderKes: 5000,
    activePO: 'PO-2026-884 (Stock return & credit note)',
    status: 'Credit Pending',
  },
  {
    id: 'sup-005',
    code: 'SUP-005',
    name: 'Laborex Kenya Ltd',
    category: 'Speciality, Vaccines & Oncology Wholesaler',
    leadTime: '24 hours',
    email: 'customer.care@laborex.co.ke',
    phone: '+254 722 890 011',
    location: 'Babadogo Road, Ruaraka, Nairobi',
    ppbLicense: 'PPB/WHL/2026/0034',
    paymentTerms: '30 Days Net',
    minimumOrderKes: 8000,
  },
  {
    id: 'sup-006',
    code: 'SUP-006',
    name: 'Harleys Ltd',
    category: 'Critical Care, Diagnostics & Hospital Supplies',
    leadTime: '24–48 hours',
    email: 'orders@harleysltd.com',
    phone: '+254 733 333 444',
    location: 'Westlands Commercial Centre, Nairobi',
    ppbLicense: 'PPB/WHL/2026/0055',
    paymentTerms: '30 Days Net',
    minimumOrderKes: 5000,
  },
];

export const INITIAL_PURCHASE_ORDERS: PurchaseOrder[] = [
  {
    id: 'po-2026-881',
    po_number: 'PO-2026-881',
    pharmacy_id: 'default',
    supplier_id: 'sup-001',
    supplier_name: 'Medsource Kenya Ltd',
    supplier_code: 'SUP-001',
    supplier_phone: '+254 709 822 000',
    supplier_email: 'orders@medsource.co.ke',
    supplier_lead_time: '24 hours',
    requisition_date: '2026-11-02',
    expected_delivery_date: '2026-11-04',
    destination_branch: 'Main Dispensary & Store',
    urgency: 'Routine',
    payment_terms: '30 Days Net',
    status: 'PO Approved',
    items: [
      {
        id: 'item-881-1',
        item_name: 'Metformin 500mg (Glucophage)',
        generic_name: 'Metformin HCl',
        dosage_form: 'Tablet',
        strength: '500mg',
        pack_size: 'Pack of 100 tablets',
        quantity: 50,
        unit_cost_kes: 450,
        subtotal_kes: 22500,
        notes: 'Monthly chronic hypertension/diabetes clinic stock replenishment',
      },
      {
        id: 'item-881-2',
        item_name: 'Amoxicillin / Clavulanate 625mg (Augmentin)',
        generic_name: 'Amoxicillin + Clavulanic Acid',
        dosage_form: 'Tablet',
        strength: '625mg',
        pack_size: 'Pack of 14 tablets',
        quantity: 30,
        unit_cost_kes: 1200,
        subtotal_kes: 36000,
        notes: 'High turnover pediatric & outpatient antibiotic',
      },
    ],
    total_amount_kes: 58500,
    requisition_notes: 'Urgent restock ahead of scheduled outpatient clinics; PPB batch release certificates required.',
    requested_by_name: 'Dan Kago',
    requested_by_role: 'Admin',
    approved_by_name: 'Dr. Sarah Muthoni (Superintendent Pharmacist)',
    approved_at: '2026-11-02 11:30',
    created_at: '2026-11-02 09:15',
  },
  {
    id: 'po-2026-882',
    po_number: 'PO-2026-882',
    pharmacy_id: 'default',
    supplier_id: 'sup-002',
    supplier_name: 'Surgipharm Ltd',
    supplier_code: 'SUP-002',
    supplier_phone: '+254 722 204 466',
    supplier_email: 'orders@surgipharm.com',
    supplier_lead_time: '48 hours',
    requisition_date: '2026-11-01',
    expected_delivery_date: '2026-11-03',
    destination_branch: 'Main Dispensary & Store',
    urgency: 'Urgent (Stockout Risk)',
    payment_terms: 'Credit 60 Days',
    status: 'In Transit',
    items: [
      {
        id: 'item-882-1',
        item_name: 'Amlodipine 10mg (Norvasc)',
        generic_name: 'Amlodipine Besylate',
        dosage_form: 'Tablet',
        strength: '10mg',
        pack_size: 'Pack of 30 tablets',
        quantity: 30,
        unit_cost_kes: 380,
        subtotal_kes: 11400,
        notes: 'Critical buffer stock for cardiology refill patients',
      },
      {
        id: 'item-882-2',
        item_name: 'Atorvastatin 20mg (Lipitor)',
        generic_name: 'Atorvastatin Calcium',
        dosage_form: 'Tablet',
        strength: '20mg',
        pack_size: 'Pack of 30 tablets',
        quantity: 40,
        unit_cost_kes: 850,
        subtotal_kes: 34000,
        notes: 'Cold storage / regulated humidity required',
      },
    ],
    total_amount_kes: 45400,
    requisition_notes: 'Dispatched via Surgipharm Logistics van #KBZ-492L. Driver contact shared.',
    requested_by_name: 'Dan Kago',
    requested_by_role: 'Admin',
    approved_by_name: 'Dr. Sarah Muthoni (Superintendent Pharmacist)',
    approved_at: '2026-11-01 14:10',
    created_at: '2026-11-01 10:00',
  },
  {
    id: 'po-2026-879',
    po_number: 'PO-2026-879',
    pharmacy_id: 'default',
    supplier_id: 'sup-003',
    supplier_name: 'KEMSA National Depot',
    supplier_code: 'SUP-003',
    supplier_phone: '+254 20 392 2000',
    supplier_email: 'supplychain@kemsa.co.ke',
    supplier_lead_time: '3–5 days',
    requisition_date: '2026-10-28',
    expected_delivery_date: '2026-11-02',
    destination_branch: 'Main Dispensary & Store',
    urgency: 'Routine',
    payment_terms: '30 Days Net',
    status: 'Delivered',
    items: [
      {
        id: 'item-879-1',
        item_name: 'Losartan Potassium 50mg',
        generic_name: 'Losartan Potassium',
        dosage_form: 'Tablet',
        strength: '50mg',
        pack_size: 'Pack of 30 tablets',
        quantity: 100,
        unit_cost_kes: 320,
        subtotal_kes: 32000,
      },
      {
        id: 'item-879-2',
        item_name: 'Omeprazole 20mg Capsules',
        generic_name: 'Omeprazole',
        dosage_form: 'Capsule',
        strength: '20mg',
        pack_size: 'Pack of 30 capsules',
        quantity: 80,
        unit_cost_kes: 280,
        subtotal_kes: 22400,
      },
    ],
    total_amount_kes: 54400,
    requisition_notes: 'All items received in good order. Batch certificates verified.',
    requested_by_name: 'Dan Kago',
    requested_by_role: 'Admin',
    approved_by_name: 'Dr. Sarah Muthoni (Superintendent Pharmacist)',
    approved_at: '2026-10-28 16:00',
    created_at: '2026-10-28 11:20',
    received_at: '2026-11-02 14:30',
    grn_number: 'GRN-2026-441',
  },
  {
    id: 'po-2026-884',
    po_number: 'PO-2026-884',
    pharmacy_id: 'default',
    supplier_id: 'sup-004',
    supplier_name: 'Cosmos Pharmaceuticals',
    supplier_code: 'SUP-004',
    supplier_phone: '+254 733 600 400',
    supplier_email: 'sales@cosmos-pharm.com',
    supplier_lead_time: '24 hours',
    requisition_date: '2026-11-02',
    expected_delivery_date: '2026-11-04',
    destination_branch: 'Main Dispensary & Store',
    urgency: 'Routine',
    payment_terms: 'Credit Note / Return Offset',
    status: 'Credit Pending',
    items: [
      {
        id: 'item-884-1',
        item_name: 'Paracetamol IV Infusion 10mg/ml (100ml bottle)',
        generic_name: 'Paracetamol IV',
        dosage_form: 'Liquid',
        strength: '1g/100ml',
        pack_size: 'Box of 10 bottles',
        quantity: 60,
        unit_cost_kes: 250,
        subtotal_kes: 15000,
        notes: 'Credit note adjustment for damaged batch #CS-9918 returned',
      },
    ],
    total_amount_kes: 15000,
    requisition_notes: 'Stock return & credit note offset pending Cosmos accounts ledger reconciliation.',
    requested_by_name: 'Dan Kago',
    requested_by_role: 'Admin',
    approved_by_name: 'Dr. Sarah Muthoni (Superintendent Pharmacist)',
    approved_at: '2026-11-02 12:45',
    created_at: '2026-11-02 10:15',
  },
];

const STORAGE_KEY_PREFIX = 'afyaconnect_purchase_orders_';

export function getStorageKey(pharmacyId?: string): string {
  return `${STORAGE_KEY_PREFIX}${pharmacyId || 'default'}`;
}

export function loadPurchaseOrders(pharmacyId?: string): PurchaseOrder[] {
  try {
    const raw = localStorage.getItem(getStorageKey(pharmacyId));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.error('Error loading purchase orders:', err);
  }
  return INITIAL_PURCHASE_ORDERS;
}

export function savePurchaseOrders(orders: PurchaseOrder[], pharmacyId?: string): void {
  try {
    localStorage.setItem(getStorageKey(pharmacyId), JSON.stringify(orders));
  } catch (err) {
    console.error('Error saving purchase orders:', err);
  }
}

export function saveSinglePurchaseOrder(order: PurchaseOrder, pharmacyId?: string): PurchaseOrder[] {
  const current = loadPurchaseOrders(pharmacyId);
  const existingIdx = current.findIndex((o) => o.id === order.id || o.po_number === order.po_number);
  let updated: PurchaseOrder[];
  if (existingIdx >= 0) {
    updated = [...current];
    updated[existingIdx] = order;
  } else {
    updated = [order, ...current];
  }
  savePurchaseOrders(updated, pharmacyId);
  return updated;
}
