import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertCircle,
  FileText,
  User,
  Phone,
  Building2,
  Calendar,
  DollarSign,
  Download,
  Eye,
  RefreshCw,
  ArrowRight,
  ShieldCheck,
  Check,
  Trash2,
  Smartphone,
  X,
} from 'lucide-react';
import { PharmacyInvoice, PharmacyTenant, UserSession, PatientRecord } from '../../types';
import { api } from '../../services/api';
import { SasaPayCheckoutModal } from './SasaPayCheckoutModal';
import { useCreateForm, emitAppToast } from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface InvoicesViewProps {
  currentUser: UserSession;
  activePharmacy: PharmacyTenant | null;
  patients: PatientRecord[];
  onRefreshParent?: () => void;
}

export const InvoicesView: React.FC<InvoicesViewProps> = ({
  currentUser,
  activePharmacy,
  patients,
  onRefreshParent,
}) => {
  const [invoices, setInvoices] = useState<PharmacyInvoice[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');

  // Checkout modal
  const [checkoutInvoice, setCheckoutInvoice] = useState<PharmacyInvoice | null>(null);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState<boolean>(false);

  // View invoice slip modal
  const [viewingInvoice, setViewingInvoice] = useState<PharmacyInvoice | null>(null);

  // Create invoice modal
  const [isCreateOpen, setIsCreateOpen] = useState<boolean>(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('+254 7');
  const [customerEmail, setCustomerEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [lineItems, setLineItems] = useState<
    Array<{ description: string; quantity: number; unit_price_kes: number }>
  >([
    { description: 'Prescription Dispensing Consultation', quantity: 1, unit_price_kes: 1500 },
  ]);
  const form = useCreateForm<'customer_name' | 'customer_phone' | 'line_items'>();

  useEffect(() => {
    loadInvoices();
  }, [activePharmacy?.id]);

  const loadInvoices = async () => {
    setLoading(true);
    try {
      const data = await api.getInvoices({
        pharmacy_id: activePharmacy?.id,
      });
      setInvoices(data);
    } catch (err) {
      console.error('[InvoicesView] Failed to load invoices', err);
    } finally {
      setLoading(false);
    }
  };

  // KPIs
  const totalInvoiced = invoices.reduce((acc, i) => acc + i.total_kes, 0);
  const totalCollected = invoices.reduce((acc, i) => acc + (i.amount_paid_kes || 0), 0);
  const totalOutstanding = invoices.reduce((acc, i) => acc + (i.balance_due_kes || 0), 0);
  const paidCount = invoices.filter((i) => i.status === 'PAID').length;

  // Filtered invoices
  const filteredInvoices = invoices.filter((inv) => {
    const matchesStatus = selectedStatus === 'ALL' || inv.status === selectedStatus;
    const q = searchQuery.toLowerCase().trim();
    const matchesQuery =
      !q ||
      inv.invoice_number.toLowerCase().includes(q) ||
      inv.customer_name.toLowerCase().includes(q) ||
      inv.customer_phone.includes(q);
    return matchesStatus && matchesQuery;
  });

  const handleOpenPay = (inv: PharmacyInvoice) => {
    setCheckoutInvoice(inv);
    setIsCheckoutOpen(true);
  };

  const handlePaymentSuccess = (_txn: any, updatedInv?: PharmacyInvoice) => {
    if (updatedInv) {
      setInvoices((prev) => prev.map((i) => (i.id === updatedInv.id ? updatedInv : i)));
    } else {
      loadInvoices();
    }
    onRefreshParent?.();
  };

  const handleAddLineItem = () => {
    setLineItems((prev) => [...prev, { description: '', quantity: 1, unit_price_kes: 500 }]);
    form.clearFieldError('line_items');
  };

  const handleRemoveLineItem = (index: number) => {
    setLineItems((prev) => prev.filter((_, i) => i !== index));
    form.clearFieldError('line_items');
  };

  const handleLineItemChange = (index: number, field: string, value: any) => {
    setLineItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
    form.clearFieldError('line_items');
  };

  // Quick select existing patient
  const handleSelectPatient = (patientId: string) => {
    const pt = patients.find((p) => p.id === patientId);
    if (pt) {
      setCustomerName(pt.name);
      setCustomerPhone(pt.phone);
      if (pt.email) setCustomerEmail(pt.email);
      form.clearFieldError('customer_name');
      form.clearFieldError('customer_phone');
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const valid = form.validateFields([
      { field: 'customer_name', value: customerName, required: true },
      { field: 'customer_phone', value: customerPhone, required: true, type: 'phone' },
      {
        field: 'line_items',
        value: lineItems,
        custom: () =>
          lineItems.length === 0 || !lineItems.some((it) => it.description.trim())
            ? 'Please enter at least one line item with description.'
            : null,
      },
    ]);
    if (!valid) return;

    await form.runSubmit(async () => {
      const res = await api.createInvoice({
        pharmacy_id: activePharmacy?.id,
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        customer_email: customerEmail.trim() || undefined,
        items: lineItems.map((it) => ({
          id: `item-${Date.now()}`,
          description: it.description.trim(),
          quantity: it.quantity,
          unit_price_kes: it.unit_price_kes,
          total_kes: it.quantity * it.unit_price_kes,
        })),
        notes: notes.trim() || undefined,
        due_date: dueDate || undefined,
        status: 'ISSUED',
      });

      setInvoices((prev) => [res.invoice, ...prev]);
      setIsCreateOpen(false);
      setCustomerName('');
      setCustomerPhone('+254 7');
      setCustomerEmail('');
      setNotes('');
      setLineItems([{ description: 'Pharmaceutical Dispensing & Consultation', quantity: 1, unit_price_kes: 1500 }]);
      form.resetFormState();
      emitAppToast(`Invoice ${res.invoice.invoice_number} created successfully`, 'success');
      onRefreshParent?.();
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Title */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              Pharmacy Invoices &amp; SasaPay Payments
            </h2>
            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold border border-emerald-300">
              SasaPay C2B Integrated
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Customer billing, automated mobile money STK collections, payment tracking, and audit reconciliation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadInvoices}
            className="p-2 border border-slate-300 hover:bg-slate-50 rounded-xl text-slate-600 transition-colors cursor-pointer"
            title="Refresh Invoices"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {currentUser.role !== 'patient' && (
            <button
              type="button"
              onClick={() => {
                form.resetFormState();
                setIsCreateOpen(true);
              }}
              className="py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-2 text-xs shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Generate Invoice</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Total Invoiced</span>
          <div className="text-xl font-black text-slate-900 mt-1">
            KES {totalInvoiced.toLocaleString()}
          </div>
          <span className="text-[10px] text-slate-400">{invoices.length} total invoices issued</span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-emerald-200 bg-emerald-50/20 shadow-xs">
          <span className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider">Collected (Paid)</span>
          <div className="text-xl font-black text-emerald-950 mt-1">
            KES {totalCollected.toLocaleString()}
          </div>
          <span className="text-[10px] text-emerald-600 font-medium">
            {paidCount} fully paid ({Math.round((totalCollected / (totalInvoiced || 1)) * 100)}% recovery)
          </span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-amber-200 bg-amber-50/20 shadow-xs">
          <span className="text-[11px] font-semibold text-amber-700 uppercase tracking-wider">Outstanding Balance</span>
          <div className="text-xl font-black text-amber-950 mt-1">
            KES {totalOutstanding.toLocaleString()}
          </div>
          <span className="text-[10px] text-amber-600">Pending customer collection</span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">SasaPay Channel</span>
          <div className="text-base font-bold text-slate-900 mt-1 flex items-center gap-1.5">
            <Smartphone className="w-4 h-4 text-emerald-600" />
            <span>M-Pesa STK (63902)</span>
          </div>
          <span className="text-[10px] text-slate-500">Paybill: 500467 · Live Gateway</span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        {/* Status Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
          {[
            { id: 'ALL', label: 'All Invoices' },
            { id: 'ISSUED', label: 'Unpaid / Issued' },
            { id: 'PARTIALLY_PAID', label: 'Partially Paid' },
            { id: 'PAID', label: 'Paid' },
            { id: 'OVERDUE', label: 'Overdue' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSelectedStatus(tab.id)}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                selectedStatus === tab.id
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search input */}
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by invoice #, name, phone..."
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-slate-900 text-xs focus:ring-1 focus:ring-slate-900 focus:outline-none"
          />
        </div>
      </div>

      {/* Invoices Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Invoice #</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Customer / Patient</th>
                <th className="px-4 py-3">Items Summary</th>
                <th className="px-4 py-3 text-right">Total (KES)</th>
                <th className="px-4 py-3 text-right">Balance Due</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-slate-400" />
                    <span>Loading pharmacy invoices...</span>
                  </td>
                </tr>
              ) : filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-400">
                    <FileText className="w-6 h-6 mx-auto mb-2 text-slate-300" />
                    <span>No invoices found matching your filters.</span>
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => {
                  const isPaid = inv.status === 'PAID';
                  const isPartiallyPaid = inv.status === 'PARTIALLY_PAID';
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3.5 font-bold font-mono text-slate-900">
                        {inv.invoice_number}
                      </td>
                      <td className="px-4 py-3.5 text-slate-500">
                        {new Date(inv.created_at).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-slate-900">{inv.customer_name}</div>
                        <div className="text-[11px] text-slate-400 flex items-center gap-1">
                          <Phone className="w-3 h-3" />
                          <span>{inv.customer_phone}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 max-w-xs truncate text-slate-600">
                        {inv.items.map((it) => it.description).join(', ')}
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold text-slate-900">
                        {inv.total_kes.toLocaleString()}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <span
                          className={`font-black ${
                            inv.balance_due_kes > 0 ? 'text-amber-700' : 'text-emerald-700'
                          }`}
                        >
                          {inv.balance_due_kes.toLocaleString()}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            isPaid
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                              : isPartiallyPaid
                              ? 'bg-indigo-100 text-indigo-800 border border-indigo-300'
                              : inv.status === 'OVERDUE'
                              ? 'bg-rose-100 text-rose-800 border border-rose-300'
                              : 'bg-amber-100 text-amber-800 border border-amber-300'
                          }`}
                        >
                          {inv.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setViewingInvoice(inv)}
                          className="px-2.5 py-1.5 border border-slate-300 hover:bg-slate-100 rounded-lg text-slate-700 font-semibold transition-colors cursor-pointer text-xs"
                          title="View Invoice Slip"
                        >
                          <Eye className="w-3.5 h-3.5 inline mr-1" />
                          <span>View</span>
                        </button>

                        {!isPaid && (
                          <button
                            type="button"
                            onClick={() => handleOpenPay(inv)}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg transition-colors cursor-pointer text-xs shadow-xs inline-flex items-center gap-1"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            <span>Pay Now</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* SasaPay Checkout Modal */}
      <SasaPayCheckoutModal
        isOpen={isCheckoutOpen}
        onClose={() => {
          setIsCheckoutOpen(false);
          setCheckoutInvoice(null);
        }}
        invoice={checkoutInvoice}
        onPaymentSuccess={handlePaymentSuccess}
      />

      {/* View Printable Invoice Slip Modal */}
      {viewingInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white shadow-2xl w-full border border-slate-200 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="bg-slate-900 text-white p-5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-emerald-400" />
                <h3 className="font-bold text-base">Invoice Slip: {viewingInvoice.invoice_number}</h3>
              </div>
              <button
                onClick={() => setViewingInvoice(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-4 text-xs flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
              <div className="flex flex-wrap justify-between gap-2 border-b border-slate-200 pb-3">
                <div className="min-w-0 flex-1">
                  <h4 className="font-bold text-sm text-slate-900 break-words">{viewingInvoice.pharmacy_name}</h4>
                  <p className="text-slate-500 text-[11px]">PPB Registered Facility · Kenya ODPC Compliant</p>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono font-bold text-slate-800 break-all">{viewingInvoice.invoice_number}</div>
                  <div className="text-[11px] text-slate-500">
                    Date: {new Date(viewingInvoice.created_at).toLocaleDateString()}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="min-w-0">
                  <span className="text-slate-500 font-semibold">Billed To:</span>
                  <div className="font-bold text-slate-900 break-words">{viewingInvoice.customer_name}</div>
                  <div className="text-slate-600 break-all">{viewingInvoice.customer_phone}</div>
                  {viewingInvoice.customer_email && (
                    <div className="text-slate-500 break-all">{viewingInvoice.customer_email}</div>
                  )}
                </div>
                <div className="sm:text-right min-w-0">
                  <span className="text-slate-500 font-semibold">Payment Status:</span>
                  <div className="font-bold uppercase text-emerald-700">{viewingInvoice.status}</div>
                  {viewingInvoice.paid_at && (
                    <div className="text-[11px] text-slate-500">
                      Paid: {new Date(viewingInvoice.paid_at).toLocaleString()}
                    </div>
                  )}
                </div>
              </div>

              {/* Items Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden mt-2">
                <table className="w-full table-fixed text-left text-xs">
                  <colgroup>
                    <col className="w-[46%]" />
                    <col className="w-[12%]" />
                    <col className="w-[21%]" />
                    <col className="w-[21%]" />
                  </colgroup>
                  <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 text-[11px]">
                    <tr>
                      <th className="p-2 min-w-0">Description</th>
                      <th className="p-2 text-center whitespace-nowrap">Qty</th>
                      <th className="p-2 text-right whitespace-nowrap">Unit</th>
                      <th className="p-2 text-right whitespace-nowrap">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {viewingInvoice.items.map((it, idx) => (
                      <tr key={idx}>
                        <td className="p-2 font-medium text-slate-800 break-words min-w-0">{it.description}</td>
                        <td className="p-2 text-center tabular-nums whitespace-nowrap">{it.quantity}</td>
                        <td className="p-2 text-right tabular-nums whitespace-nowrap">{it.unit_price_kes.toLocaleString()}</td>
                        <td className="p-2 text-right font-bold tabular-nums whitespace-nowrap">{it.total_kes.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Total Summary */}
              <div className="p-3 bg-slate-50 rounded-xl space-y-1 text-right text-xs tabular-nums">
                <div>
                  <span className="text-slate-500">Subtotal: </span>
                  <strong className="whitespace-nowrap">KES {viewingInvoice.subtotal_kes.toLocaleString()}</strong>
                </div>
                {viewingInvoice.discount_kes > 0 && (
                  <div className="text-emerald-700">
                    <span>Discount: </span>
                    <strong className="whitespace-nowrap">- KES {viewingInvoice.discount_kes.toLocaleString()}</strong>
                  </div>
                )}
                <div className="text-base font-black text-slate-900 pt-1 border-t border-slate-200">
                  <span>Total Due: </span>
                  <span className="whitespace-nowrap">KES {viewingInvoice.total_kes.toLocaleString()}</span>
                </div>
                <div className="text-emerald-800 font-bold">
                  <span>Amount Paid: </span>
                  <span className="whitespace-nowrap">KES {viewingInvoice.amount_paid_kes.toLocaleString()}</span>
                </div>
                <div className="text-sm font-black text-amber-900">
                  <span>Balance Outstanding: </span>
                  <span className="whitespace-nowrap">KES {viewingInvoice.balance_due_kes.toLocaleString()}</span>
                </div>
              </div>
            </div>

            <div className="sticky bottom-0 z-10 bg-white p-3 border-t border-slate-200 flex flex-wrap justify-between items-center gap-2 shrink-0">
              <span className="text-[11px] text-slate-400">
                Payment Gateway: SasaPay C2B (Paybill 500467)
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="py-1.5 px-3 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100 font-semibold cursor-pointer text-xs"
                >
                  <Download className="w-3.5 h-3.5 inline mr-1" />
                  <span>Print Receipt</span>
                </button>
                {viewingInvoice.balance_due_kes > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setViewingInvoice(null);
                      handleOpenPay(viewingInvoice);
                    }}
                    className="py-1.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer text-xs"
                  >
                    Pay with SasaPay
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Generate Invoice Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white shadow-2xl w-full border border-slate-200 flex flex-col rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="bg-slate-900 text-white p-5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Plus className="w-5 h-5 text-emerald-400" />
                <h3 className="font-bold text-base">Generate Pharmacy Invoice</h3>
              </div>
              <button
                onClick={() => setIsCreateOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form ref={form.formRef} onSubmit={handleCreateSubmit} noValidate className="p-6 overflow-y-auto space-y-4 text-xs">
              <FormBannerError message={form.fieldErrors.form} />

              {/* Quick Patient Select */}
              {patients.length > 0 && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Select Existing Patient (Optional)
                  </label>
                  <select
                    onChange={(e) => handleSelectPatient(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 bg-white"
                  >
                    <option value="">-- Choose Patient or Enter Below --</option>
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.phone})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Customer Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    name="customer_name"
                    type="text"
                    value={customerName}
                    onChange={(e) => {
                      setCustomerName(e.target.value);
                      form.clearFieldError('customer_name');
                    }}
                    placeholder="e.g. Amina Hassan"
                    className={getInputErrorClass(
                      form.fieldErrors.customer_name,
                      'w-full px-3 py-2 border rounded-lg text-slate-900 focus:outline-none'
                    )}
                  />
                  <FormFieldError message={form.fieldErrors.customer_name} />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Mobile Phone <span className="text-rose-500">*</span>
                  </label>
                  <input
                    name="customer_phone"
                    type="text"
                    value={customerPhone}
                    onChange={(e) => {
                      setCustomerPhone(e.target.value);
                      form.clearFieldError('customer_phone');
                    }}
                    placeholder="+254 7XX XXX XXX"
                    className={getInputErrorClass(
                      form.fieldErrors.customer_phone,
                      'w-full px-3 py-2 border rounded-lg text-slate-900 focus:outline-none'
                    )}
                  />
                  <FormFieldError message={form.fieldErrors.customer_phone} />
                </div>
              </div>

              {/* Line Items */}
              <div data-field="line_items">
                <div className="flex items-center justify-between mb-2">
                  <label className="font-semibold text-slate-800">Invoice Line Items</label>
                  <button
                    type="button"
                    onClick={handleAddLineItem}
                    className="text-emerald-700 hover:text-emerald-900 font-bold text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {lineItems.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-2"
                    >
                      <input
                        type="text"
                        placeholder="Description (e.g. Metformin 500mg)"
                        value={item.description}
                        onChange={(e) => handleLineItemChange(idx, 'description', e.target.value)}
                        className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                        required
                      />
                      <input
                        type="number"
                        min="1"
                        placeholder="Qty"
                        value={item.quantity}
                        onChange={(e) =>
                          handleLineItemChange(idx, 'quantity', Math.max(1, Number(e.target.value)))
                        }
                        className="w-16 px-2.5 py-1.5 border border-slate-300 rounded-lg text-center bg-white"
                        required
                      />
                      <input
                        type="number"
                        min="0"
                        placeholder="Unit KES"
                        value={item.unit_price_kes}
                        onChange={(e) =>
                          handleLineItemChange(idx, 'unit_price_kes', Number(e.target.value))
                        }
                        className="w-24 px-2.5 py-1.5 border border-slate-300 rounded-lg text-right bg-white"
                        required
                      />
                      {lineItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveLineItem(idx)}
                          className="text-rose-500 hover:text-rose-700 cursor-pointer p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <FormFieldError message={form.fieldErrors.line_items} />
              </div>

              {/* Total Calculation Note */}
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-950 flex justify-between items-center text-xs">
                <span>Total Amount:</span>
                <strong className="text-sm">
                  KES{' '}
                  {lineItems
                    .reduce((sum, it) => sum + (it.quantity || 0) * (it.unit_price_kes || 0), 0)
                    .toLocaleString()}
                </strong>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notes / Instructions</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Chronic prescription monthly collection."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  disabled={form.isSubmitting}
                  className="py-2 px-4 border border-slate-300 rounded-lg text-slate-700 font-semibold cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={form.isSubmitting}
                  isSlow={form.isSlow}
                  label="Create & Issue Invoice"
                  loadingLabel="Saving..."
                  className="py-2 px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs shadow-xs"
                />
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
