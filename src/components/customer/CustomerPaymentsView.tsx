import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  CheckCircle2,
  Clock,
  Download,
  Search,
  ShieldCheck,
  FileText,
} from 'lucide-react';
import { CustomerOrder, CustomerConsultation, UserSession } from '../../types';
import { api } from '../../services/api';
import { KlinikPaymentDetailsCard } from './KlinikPaymentDetailsCard';
import { ThreeLayerDocumentViewerModal } from '../finance/ThreeLayerDocumentViewerModal';

interface CustomerPaymentsViewProps {
  currentUser: UserSession;
  onNavigate: (tabId: string) => void;
}

export const CustomerPaymentsView: React.FC<CustomerPaymentsViewProps> = ({
  currentUser,
  onNavigate,
}) => {
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [consultations, setConsultations] = useState<CustomerConsultation[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [viewerReceiptBookingId, setViewerReceiptBookingId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    loadPayments();
  }, [currentUser.id]);

  const loadPayments = async () => {
    setLoadError(null);
    try {
      const [ordList, consultList, apptRes] = await Promise.all([
        api.getCustomerOrders(currentUser.id),
        api.getCustomerConsultations(currentUser.id),
        api.getConsultationAppointments(currentUser.id),
      ]);
      setOrders(ordList);
      setConsultations(consultList);
      setAppointments(apptRes.appointments || []);
    } catch (err) {
      console.error('Failed to load payments:', err);
      setLoadError('Unable to connect to AfyaConnect services. Please check your connection and try again.');
    }
  };

  // Combine transactions with itemized fee breakdown
  const transactions = [
    ...orders.map((o: any) => {
      const productFees = o.product_fees_kes ?? o.subtotal_kes ?? o.items.reduce((sum: number, it: any) => sum + (it.total_price ?? ((it.unit_price || 0) * it.quantity)), 0);
      const deliveryFee = o.delivery_fee_kes ?? o.delivery_fee ?? (o.delivery_type === 'delivery' ? 150 : 0);
      const serviceFee = o.service_fee_kes ?? 30;
      const totalAmount = o.total_amount ?? o.total_kes ?? (productFees + deliveryFee + serviceFee);
      const corpNote = o.corporate_client_name
        ? ` · Corp (${o.corporate_client_name}): KES ${(o.corporate_covered_kes || 0).toLocaleString()} / Co-pay: KES ${(o.customer_copay_kes || 0).toLocaleString()}`
        : '';

      return {
        id: o.id,
        ref: o.mpesa_receipt || o.payment_reference || o.mpesa_code || o.order_number || o.id,
        title: `Medicine Order #${o.order_number || o.id.slice(0, 8)}`,
        subtitle: `Products: KES ${productFees.toLocaleString()} · Rider: KES ${deliveryFee.toLocaleString()} · Platform: KES ${serviceFee}${corpNote}`,
        type: o.corporate_client_name ? 'Pharmacy (Corporate)' : 'Pharmacy Order',
        amount: totalAmount,
        status: o.payment_status === 'paid' || o.payment_status === 'verified' || o.payment_status === 'partial_paid' ? 'Completed' : 'Pending',
        date: o.created_at,
        receiptLookupId: null as string | null,
      };
    }),
    ...appointments.map((a) => {
      const isUnderpaid = a.payment_status === 'underpaid' || Number(a.shortfall_kes || 0) > 0.01;
      const isPaidStatus = ['paid', 'corporate_billed', 'partial_paid'].includes(a.payment_status);
      const displayPaid = isUnderpaid
        ? Number(a.amount_paid_kes ?? 0)
        : Number(a.amount_paid_kes ?? a.total_payable_kes ?? a.fee_kes ?? 0);
      return {
        id: a.id,
        ref: a.booking_receipt_number || a.payment_reference || a.appointment_number,
        title: `Consultation with ${a.professional_name} (${a.facility_name})`,
        subtitle: a.corporate_client_name
          ? `${a.consultation_mode.toUpperCase()} · Corporate (${a.corporate_client_name}) Covered KES ${(a.corporate_covered_kes || 0).toLocaleString()} / Co-pay KES ${(a.customer_copay_kes || 0).toLocaleString()}`
          : isUnderpaid
            ? `Requested: KES ${Number(a.amount_requested_kes ?? a.total_payable_kes ?? 0).toFixed(2)} · Paid: KES ${displayPaid.toFixed(2)} · Shortfall: KES ${Number(a.shortfall_kes || 0).toFixed(2)}`
            : `${a.consultation_mode.toUpperCase()} · ${a.professional_category}${
                a.medical_service_fee_kes !== undefined && a.platform_fee_kes !== undefined
                  ? ` · Medical: KES ${Number(a.medical_service_fee_kes).toLocaleString()} · Platform Fee: KES ${Number(a.platform_fee_kes).toLocaleString()}`
                  : ''
              }`,
        type: a.corporate_client_name ? 'Consultation (Corporate)' : 'Consultation Fee',
        amount: displayPaid > 0 ? displayPaid : (a.total_payable_kes ?? a.fee_kes ?? 0),
        status: isUnderpaid ? 'Underpaid' : isPaidStatus ? 'Completed' : 'Pending',
        date: a.created_at,
        receiptLookupId:
          a.booking_receipt_id || isPaidStatus || isUnderpaid ? a.id : null,
      };
    }),
    ...consultations.map((c) => ({
      id: c.id,
      ref: `SASAPAY-${c.id.slice(0, 8).toUpperCase()}`,
      title: `Consultation with ${c.professional_name}`,
      subtitle: `Clinical Specialist Fee (${c.category || 'General Practice'})`,
      type: 'Doctor Fee',
      amount: c.fee_amount ?? c.fee_kes ?? 0,
      status: 'Completed',
      date: c.created_at,
      receiptLookupId: null as string | null,
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const filtered = transactions.filter(
    (t) =>
      t.title.toLowerCase().includes(search.toLowerCase()) ||
      t.ref.toLowerCase().includes(search.toLowerCase())
  );

  const totalSpent = transactions
    .filter((t) => t.status === 'Completed' || t.status === 'Underpaid')
    .reduce((sum, t) => sum + (t.amount || 0), 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-emerald-600" />
            My Payment Records &amp; M-Pesa Receipts
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Official SasaPay &amp; Safaricom M-Pesa transaction statements for medicines and medical consultations.
          </p>
        </div>

        <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl flex items-center gap-3">
          <span className="text-xs text-slate-500">Total Settled:</span>
          <span className="text-sm font-extrabold text-emerald-700">
            KES {totalSpent.toLocaleString()}
          </span>
        </div>
      </div>

      {loadError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={loadPayments}
            className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Official Settlement Channels */}
      <KlinikPaymentDetailsCard
        amount={totalSpent}
        isPaid={true}
        title="Official Klinik Settlement Channels (M-Pesa & DTB Bank)"
        subtitle="Authoritative settlement coordinates for prescription orders, consultations and insurance claims"
      />

      {/* Transactions Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search receipt code, order number..."
            className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs w-64 focus:outline-none focus:border-emerald-600"
          />
          <span className="text-xs text-slate-400">{filtered.length} entries</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Receipt / Reference</th>
                <th className="py-3 px-4">Description</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Amount (KES)</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4 text-right">Documents</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No transactions found.
                  </td>
                </tr>
              ) : (
                filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{t.ref}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{t.title}</div>
                      {t.subtitle && (
                        <div className="text-[10px] text-slate-500 font-mono mt-0.5">{t.subtitle}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-500">{t.type}</td>
                    <td className="py-3 px-4 font-extrabold text-slate-900 font-mono tabular-nums">KES {t.amount.toLocaleString()}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        t.status === 'Completed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : t.status === 'Underpaid'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                      }`}>
                        {t.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-500 font-mono tabular-nums">{new Date(t.date).toLocaleDateString()}</td>
                    <td className="py-3 px-4 text-right">
                      {t.receiptLookupId ? (
                        <button
                          type="button"
                          onClick={() => setViewerReceiptBookingId(t.receiptLookupId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                        >
                          <FileText className="w-3 h-3" />
                          <span>Receipt &amp; Tax Invoices</span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {viewerReceiptBookingId && (
        <ThreeLayerDocumentViewerModal
          bookingOrReceiptId={viewerReceiptBookingId}
          viewerRole="patient"
          onClose={() => setViewerReceiptBookingId(null)}
        />
      )}
    </div>
  );
};
