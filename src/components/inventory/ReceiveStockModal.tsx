import React, { useState } from 'react';
import {
  PackageCheck,
  X,
  CheckCircle2,
  AlertCircle,
  Truck,
  Plus,
} from 'lucide-react';
import { InventoryItem } from '../../types';
import { api } from '../../services/api';

interface ReceiveStockModalProps {
  isOpen: boolean;
  onClose: () => void;
  inventory: InventoryItem[];
  onSuccess: () => void;
}

export const ReceiveStockModal: React.FC<ReceiveStockModalProps> = ({
  isOpen,
  onClose,
  inventory = [],
  onSuccess,
}) => {
  const [selectedItemId, setSelectedItemId] = useState<string>(inventory[0]?.id || '');
  const [quantityReceived, setQuantityReceived] = useState<number>(50);
  const [purchaseCostKes, setPurchaseCostKes] = useState<string>('');
  const [deliveryNoteRef, setDeliveryNoteRef] = useState<string>('');
  const [supplierName, setSupplierName] = useState<string>('Standard Medical Wholesalers Ltd');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const currentItem = inventory.find((i) => i.id === selectedItemId) || inventory[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItemId) {
      setError('Please select a medicine to restock.');
      return;
    }
    if (quantityReceived <= 0) {
      setError('Quantity received must be at least 1 unit.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await api.restockInventory(selectedItemId, quantityReceived, {
        purchase_cost_kes: purchaseCostKes.trim() !== '' ? Number(purchaseCostKes) : undefined,
        supplier_name: supplierName.trim() || undefined,
        delivery_note_ref: deliveryNoteRef.trim() || undefined,
      });
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to update stock');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-800 flex items-center justify-center shrink-0">
              <PackageCheck className="w-5 h-5 text-blue-700" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Receive Stock &amp; Delivery</h2>
              <p className="text-xs text-slate-500">Record incoming supplier batch into dispensary inventory</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200/50 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs flex-1">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-slate-700 font-semibold mb-1">
              Select Medicine / Product <span className="text-rose-500">*</span>
            </label>
            <select
              value={selectedItemId || currentItem?.id}
              onChange={(e) => setSelectedItemId(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              required
            >
              {inventory.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.brand_name} ({item.generic_name}) • {item.strength} [Current Stock: {item.current_stock}]
                </option>
              ))}
            </select>
          </div>

          {currentItem && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
              <div className="flex justify-between text-slate-600">
                <span>Current Stock on Hand:</span>
                <span className="font-mono font-bold text-slate-900">{currentItem.current_stock} units</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>New Expected Total:</span>
                <span className="font-mono font-bold text-emerald-700">
                  {currentItem.current_stock + (Number(quantityReceived) || 0)} units
                </span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">
                Units Received <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min="1"
                value={quantityReceived}
                onChange={(e) => setQuantityReceived(Math.max(1, parseInt(e.target.value) || 1))}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-900"
                required
              />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Delivery Note / Invoice No.</label>
              <input
                type="text"
                placeholder="e.g. INV-88219"
                value={deliveryNoteRef}
                onChange={(e) => setDeliveryNoteRef(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">
                Purchase Cost / Unit (KES)
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                placeholder="e.g. 25"
                value={purchaseCostKes}
                onChange={(e) => setPurchaseCostKes(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono text-slate-900"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Supplier / Wholesaler Name</label>
              <input
                type="text"
                placeholder="e.g. Phillips Pharmaceuticals, Crown Healthcare"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-lg font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold shadow-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
            >
              {isSubmitting ? (
                <span>Updating Stock...</span>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Confirm Received Stock</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
