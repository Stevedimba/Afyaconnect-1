import React, { useState } from 'react';
import {
  X,
  Printer,
  CheckCircle2,
  Truck,
  Building2,
  Calendar,
  AlertTriangle,
  FileText,
  Clock,
  ShieldCheck,
  Send,
  PackageCheck,
  Phone,
  Mail,
  MapPin,
} from 'lucide-react';
import { PurchaseOrder, PurchaseOrderStatus } from '../../types/purchaseOrder';
import { PharmacyTenant } from '../../types';
import { api } from '../../services/api';

interface ViewPurchaseOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: PurchaseOrder | null;
  activePharmacy?: PharmacyTenant | null;
  onUpdateStatus?: (orderId: string, newStatus: PurchaseOrderStatus) => void;
  onStockRestocked?: () => void;
}

export const ViewPurchaseOrderModal: React.FC<ViewPurchaseOrderModalProps> = ({
  isOpen,
  onClose,
  order,
  activePharmacy,
  onUpdateStatus,
  onStockRestocked,
}) => {
  const [isReceiving, setIsReceiving] = useState(false);
  const [receiveSuccess, setReceiveSuccess] = useState<string | null>(null);
  const [receiveError, setReceiveError] = useState<string | null>(null);

  if (!isOpen || !order) return null;

  const handlePrint = () => {
    window.print();
  };

  const handleReceiveStock = async () => {
    setIsReceiving(true);
    setReceiveError(null);
    setReceiveSuccess(null);
    try {
      for (const item of order.items) {
        if (item.inventory_id) {
          await api.restockInventory(item.inventory_id, item.quantity);
        }
      }
      if (onUpdateStatus) {
        await Promise.resolve(onUpdateStatus(order.id, 'Delivered'));
      }
      setReceiveSuccess(`Goods Received Note logged and delivery confirmed for ${order.po_number}.`);
      if (onStockRestocked) onStockRestocked();
    } catch (err: any) {
      setReceiveError(err?.message || 'Unable to connect to AfyaConnect services. Please check your connection and try again.');
    } finally {
      setIsReceiving(false);
    }
  };

  const getStatusBadge = (status: PurchaseOrderStatus) => {
    switch (status) {
      case 'Delivered':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'In Transit':
        return 'bg-blue-100 text-blue-800 border-blue-300';
      case 'PO Approved':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'Credit Pending':
        return 'bg-amber-100 text-amber-800 border-amber-300';
      case 'Pending Approval':
        return 'bg-amber-100 text-amber-800 border-amber-300';
      case 'Draft':
        return 'bg-slate-100 text-slate-800 border-slate-300';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-300';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs print:p-0 print:bg-white items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white shadow-2xl w-full my-auto border border-slate-200 flex flex-col print:max-h-none print:shadow-none print:border-none print:rounded-none rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-3xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Top Control Bar (Hidden when printing) */}
        <div className="p-4 bg-slate-900 text-white flex items-center justify-between shrink-0 print:hidden">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-emerald-400" />
            <span className="font-bold text-sm">Purchase Order Requisition Document</span>
            <span className="font-mono text-xs px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
              {order.po_number}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable PO Document Sheet */}
        <div className="p-6 sm:p-8 overflow-y-auto space-y-6 flex-1 text-slate-800 text-xs bg-white print:p-4">
          {receiveError && (
            <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl flex items-center gap-2 text-rose-900 font-semibold print:hidden">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{receiveError}</span>
            </div>
          )}

          {receiveSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl flex items-center gap-2 text-emerald-900 font-semibold print:hidden">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{receiveSuccess}</span>
            </div>
          )}

          {/* Document Letterhead */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b-2 border-slate-900 pb-5">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-black text-sm">
                  {(activePharmacy?.name || 'A').charAt(0).toUpperCase()}
                </div>
                <h1 className="text-lg font-black text-slate-900 tracking-tight">
                  {activePharmacy?.name || 'Registered Pharmacy'}
                </h1>
              </div>
              <div className="text-[11px] text-slate-600 space-y-0.5 font-medium">
                <div>Licensed Community Dispensary &amp; Chemist</div>
                <div>PPB License: {activePharmacy?.registration_number || 'Not specified'}</div>
                <div>
                  Superintendent: {activePharmacy?.superintendent_name || 'Not specified'}
                </div>
                <div>
                  {activePharmacy?.address || 'Address not specified'}
                </div>
                <div>Tel: {activePharmacy?.phone || 'Not specified'} · {activePharmacy?.email || 'Not specified'}</div>
              </div>
            </div>

            <div className="sm:text-right space-y-1">
              <div className="text-xl font-black text-slate-900 font-mono tracking-tight uppercase">
                Purchase Order
              </div>
              <div className="text-xs font-mono font-bold text-emerald-800">
                PO REF: {order.po_number}
              </div>
              <div className="text-[11px] text-slate-500 font-medium">
                Date: {order.requisition_date || new Date().toISOString().split('T')[0]}
              </div>
              <div className="pt-1 flex sm:justify-end gap-1.5">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getStatusBadge(
                    order.status
                  )}`}
                >
                  {order.status}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                  {order.urgency}
                </span>
              </div>
            </div>
          </div>

          {/* Supplier & Delivery Coordinates */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500 block mb-1">
                Vendor / Wholesaler Details
              </span>
              <div className="font-bold text-sm text-slate-900">{order.supplier_name}</div>
              <div className="text-[11px] text-slate-600 space-y-0.5 mt-1 font-medium">
                <div>Vendor Code: <span className="font-mono">{order.supplier_code}</span></div>
                {order.supplier_phone && <div>Tel: {order.supplier_phone}</div>}
                {order.supplier_email && <div>Email: {order.supplier_email}</div>}
                <div>Payment Terms: <strong>{order.payment_terms}</strong></div>
              </div>
            </div>

            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500 block mb-1">
                Ship / Deliver To
              </span>
              <div className="font-bold text-sm text-slate-900">{order.destination_branch}</div>
              <div className="text-[11px] text-slate-600 space-y-0.5 mt-1 font-medium">
                <div>Pharmacy Depot: {activePharmacy?.name || 'Main Dispensary'}</div>
                <div>Expected By: <strong>{order.expected_delivery_date}</strong></div>
                <div>Lead Time: {order.supplier_lead_time || '24–48 hours'}</div>
                <div>Requested By: {order.requested_by_name} ({order.requested_by_role})</div>
              </div>
            </div>
          </div>

          {/* Line Items Table */}
          <div className="space-y-2">
            <div className="font-bold text-slate-900 text-xs">Pharmaceutical Items Requisitioned</div>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200 text-[11px]">
                    <th className="p-2.5">#</th>
                    <th className="p-2.5">Item Description &amp; Dosage</th>
                    <th className="p-2.5">Packaging</th>
                    <th className="p-2.5 text-center">Qty (Packs)</th>
                    <th className="p-2.5 text-right">Unit Price (KES)</th>
                    <th className="p-2.5 text-right">Subtotal (KES)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono">
                  {order.items.map((it, idx) => (
                    <tr key={it.id || idx}>
                      <td className="p-2.5 text-slate-400 text-center">{idx + 1}</td>
                      <td className="p-2.5 font-sans">
                        <div className="font-bold text-slate-900">{it.item_name}</div>
                        {it.generic_name && (
                          <div className="text-[10px] text-slate-500 font-mono">
                            {it.generic_name} {it.strength ? `(${it.strength})` : ''}
                          </div>
                        )}
                        {it.notes && (
                          <div className="text-[10px] text-slate-400 italic font-sans">{it.notes}</div>
                        )}
                      </td>
                      <td className="p-2.5 text-slate-600 font-sans text-[11px]">{it.pack_size}</td>
                      <td className="p-2.5 text-center font-bold text-slate-800">{it.quantity}</td>
                      <td className="p-2.5 text-right font-medium text-slate-700">
                        {it.unit_cost_kes.toLocaleString()}
                      </td>
                      <td className="p-2.5 text-right font-bold text-slate-900">
                        {it.subtotal_kes.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50 border-t-2 border-slate-200 text-slate-800">
                    <td colSpan={4} className="p-3 text-right font-bold font-sans">
                      Total Order Amount (KES):
                    </td>
                    <td colSpan={2} className="p-3 text-right font-black font-mono text-base text-emerald-950">
                      KES {order.total_amount_kes.toLocaleString()}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Notes & Clinical Justification */}
          {order.requisition_notes && (
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-[11px]">
              <span className="font-bold text-slate-700 block mb-0.5">Requisition Notes &amp; Instructions:</span>
              <p className="text-slate-600">{order.requisition_notes}</p>
            </div>
          )}

          {/* Regulatory & Sign-Off Section */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-200 text-[10px]">
            <div className="space-y-1">
              <span className="font-bold text-slate-500 block uppercase">Requisition Created By</span>
              <div className="font-bold text-slate-800">{order.requested_by_name}</div>
              <div className="text-slate-500">{order.requested_by_role}</div>
              <div className="text-slate-400 text-[9px] font-mono">{order.created_at}</div>
            </div>

            <div className="space-y-1">
              <span className="font-bold text-slate-500 block uppercase">Superintendent Sign-off</span>
              <div className="font-bold text-emerald-900 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>{order.approved_by_name || 'Approved for Procurement'}</span>
              </div>
              <div className="text-slate-500">Authorized PPB Requisition</div>
              <div className="text-slate-400 text-[9px] font-mono">{order.approved_at || 'Verified'}</div>
            </div>

            <div className="space-y-1">
              <span className="font-bold text-slate-500 block uppercase">Goods Receipt &amp; Verification</span>
              {order.status === 'Delivered' ? (
                <div>
                  <div className="font-bold text-emerald-800 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Received &amp; Stocked</span>
                  </div>
                  <div className="text-slate-500 font-mono">{order.grn_number || 'Recorded'}</div>
                  <div className="text-slate-400 text-[9px]">{order.received_at || 'Confirmed'}</div>
                </div>
              ) : (
                <div className="text-slate-400 italic">Pending vendor delivery to store</div>
              )}
            </div>
          </div>
        </div>

        {/* Modal Footer Actions (Hidden when printing) */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0 print:hidden">
          <div className="flex items-center gap-2">
            <span className="text-slate-500 text-xs">Update Status:</span>
            {order.status !== 'Delivered' && (
              <>
                {order.status !== 'In Transit' && (
                  <button
                    type="button"
                    onClick={() => onUpdateStatus && onUpdateStatus(order.id, 'In Transit')}
                    className="px-2.5 py-1 text-xs font-semibold bg-blue-50 text-blue-800 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer"
                  >
                    Mark In Transit
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleReceiveStock}
                  disabled={isReceiving}
                  className="px-3 py-1 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg cursor-pointer flex items-center gap-1 shadow-2xs"
                >
                  <PackageCheck className="w-3.5 h-3.5" />
                  <span>{isReceiving ? 'Updating Stock...' : 'Receive Stock & Close PO'}</span>
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-3 py-1.5 border border-slate-300 text-slate-700 hover:bg-slate-100 font-semibold rounded-lg text-xs cursor-pointer flex items-center gap-1"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
            <button
              onClick={onClose}
              className="px-4 py-1.5 bg-slate-900 text-white hover:bg-slate-800 font-semibold rounded-lg text-xs cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
