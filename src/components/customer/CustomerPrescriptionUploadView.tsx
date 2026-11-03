import React, { useState, useEffect } from 'react';
import {
  Upload,
  FileText,
  Clock,
  CheckCircle2,
  AlertCircle,
  Camera,
  Building2,
  CreditCard,
  User,
  ShieldCheck,
  ChevronRight,
  Eye,
  FileCheck,
  ArrowRight,
  Trash2,
  Package,
  Truck,
} from 'lucide-react';
import {
  PrescriptionUploadSubmission,
  PharmacyTenant,
  CustomerProfile,
  CustomerDependant,
  UserSession,
} from '../../types';
import { api } from '../../services/api';

interface CustomerPrescriptionUploadViewProps {
  customer: CustomerProfile | null;
  currentUser: UserSession;
  allPharmacies: PharmacyTenant[];
  selectedPharmacy: PharmacyTenant | null;
  onNavigate: (tabId: string) => void;
}

export const CustomerPrescriptionUploadView: React.FC<CustomerPrescriptionUploadViewProps> = ({
  customer,
  currentUser,
  allPharmacies,
  selectedPharmacy,
  onNavigate,
}) => {
  const [prescriptions, setPrescriptions] = useState<PrescriptionUploadSubmission[]>([]);
  const [dependants, setDependants] = useState<CustomerDependant[]>([]);
  const [activeTab, setActiveTab] = useState<'upload' | 'history'>('upload');
  const [selectedRxForReview, setSelectedRxForReview] = useState<PrescriptionUploadSubmission | null>(null);

  // Upload Form State
  const [patientTarget, setPatientTarget] = useState<'self' | string>('self');
  const [targetPharmacyId, setTargetPharmacyId] = useState<string>(
    selectedPharmacy?.id || customer?.preferred_pharmacy_id || allPharmacies[0]?.id || ''
  );
  const [customerNotes, setCustomerNotes] = useState('');
  const [allowGeneric, setAllowGeneric] = useState(true);
  const [fileData, setFileData] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [deliveryType, setDeliveryType] = useState<'delivery' | 'pickup'>('delivery');
  const [deliveryAddress, setDeliveryAddress] = useState(
    customer?.physical_address || `${customer?.town || 'Westlands'}, ${customer?.county || 'Nairobi'}`
  );
  const [isUploading, setIsUploading] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // M-Pesa phone for quotation approval
  const [mpesaPhone, setMpesaPhone] = useState(customer?.phone || '+254 7');
  const [isPayingQuote, setIsPayingQuote] = useState(false);

  useEffect(() => {
    loadPrescriptionData();
  }, [currentUser.id]);

  const loadPrescriptionData = async () => {
    try {
      const [rxList, deps] = await Promise.all([
        api.getCustomerPrescriptions(currentUser.id).catch(() => []),
        api.getCustomerDependants(currentUser.id).catch(() => []),
      ]);
      setPrescriptions(rxList);
      setDependants(deps);
      if (rxList.length > 0 && !selectedRxForReview) {
        // Select first quoted or under_review prescription
        const quoted = rxList.find((r) => r.status === 'quoted') || rxList[0];
        setSelectedRxForReview(quoted);
      }
    } catch (err) {
      console.error('Failed to load prescriptions:', err);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setFileData(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitPrescription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fileData) {
      setErrorMessage('Please select or capture a prescription image/PDF first');
      return;
    }
    if (!targetPharmacyId) {
      setErrorMessage('Please choose a recipient pharmacy');
      return;
    }

    setIsUploading(true);
    setErrorMessage(null);
    try {
      const dependantMatch = dependants.find((d) => d.id === patientTarget);
      const newRx = await api.uploadCustomerPrescription({
        customer_id: currentUser.id,
        pharmacy_id: targetPharmacyId,
        dependant_id: patientTarget !== 'self' ? patientTarget : undefined,
        dependant_name: dependantMatch?.full_name,
        file_url: fileData,
        file_name: fileName || 'prescription-upload.png',
        customer_notes: `${customerNotes} ${allowGeneric ? '[Generic Substitution Allowed]' : '[Brand Only]'}`,
        delivery_type: deliveryType,
        delivery_address: deliveryType === 'delivery' ? deliveryAddress : undefined,
      });

      setPrescriptions((prev) => [newRx, ...prev]);
      setSelectedRxForReview(newRx);
      setActiveTab('history');
      setUploadNotice(`Prescription #${newRx.prescription_number} submitted! The pharmacist has been alerted to provide quotation.`);
      setFileData(null);
      setFileName(null);
      setCustomerNotes('');
      setTimeout(() => setUploadNotice(null), 6000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to submit prescription');
    } finally {
      setIsUploading(false);
    }
  };

  const handleApproveQuote = async (rxId: string) => {
    setIsPayingQuote(true);
    try {
      // 1. Create customer order for this quoted prescription
      const rx = prescriptions.find((p) => p.id === rxId);
      if (!rx || !rx.quoted_price) return;

      const orderProductFees = rx.quotation?.subtotal_kes ?? (rx.quoted_items || []).reduce((acc, it) => acc + (it.price * it.quantity), 0);
      const orderDeliveryFee = rx.quotation?.delivery_fee_kes ?? (rx.delivery_type === 'delivery' ? 150 : 0);
      const orderServiceFee = rx.quotation?.service_fee_kes ?? 30;
      const orderTotalBill = rx.quotation?.total_kes ?? rx.quoted_price ?? (orderProductFees + orderDeliveryFee + orderServiceFee);

      const order = await api.createCustomerOrder({
        customer_id: currentUser.id,
        pharmacy_id: rx.pharmacy_id,
        order_type: 'prescription',
        prescription_id: rx.id,
        items: (rx.quoted_items || []).map((it) => ({
          medicine_name: it.name,
          quantity: it.quantity,
          unit_price: it.price,
          unit_price_kes: it.price,
          total_price: it.price * it.quantity,
          total_kes: it.price * it.quantity,
          requires_prescription: true,
        })),
        delivery_type: rx.delivery_type,
        delivery_address: rx.delivery_address,
        product_fees_kes: orderProductFees,
        subtotal_kes: orderProductFees,
        delivery_fee: orderDeliveryFee,
        delivery_fee_kes: orderDeliveryFee,
        service_fee_kes: orderServiceFee,
        total_kes: orderTotalBill,
        total_amount: orderTotalBill,
        notes: `Prescription #${rx.prescription_number || rx.id} approved by customer.`,
      });

      // 2. Pay order with M-Pesa
      await api.payCustomerOrder(order.id, mpesaPhone);

      // 3. Mark quotation approved
      setPrescriptions((prev) =>
        prev.map((p) => (p.id === rxId ? { ...p, status: 'approved' } : p))
      );
      if (selectedRxForReview?.id === rxId) {
        setSelectedRxForReview((prev) => (prev ? { ...prev, status: 'approved' } : null));
      }

      setUploadNotice(`Prescription payment confirmed! Pharmacy dispensary will now assemble medication.`);
      setTimeout(() => setUploadNotice(null), 5000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Payment approval failed');
    } finally {
      setIsPayingQuote(false);
    }
  };

  const getStatusBadge = (status: PrescriptionUploadSubmission['status']) => {
    switch (status) {
      case 'submitted':
        return <span className="bg-blue-100 text-blue-900 px-2 py-0.5 rounded text-[10px] font-bold uppercase">Submitted</span>;
      case 'under_review':
        return <span className="bg-amber-100 text-amber-900 px-2 py-0.5 rounded text-[10px] font-bold uppercase">Under Pharmacist Review</span>;
      case 'quoted':
        return <span className="bg-purple-100 text-purple-900 px-2 py-0.5 rounded text-[10px] font-bold uppercase animate-pulse">Quotation Ready</span>;
      case 'approved':
        return <span className="bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded text-[10px] font-bold uppercase">Approved &amp; Paid</span>;
      case 'dispensed':
        return <span className="bg-teal-100 text-teal-900 px-2 py-0.5 rounded text-[10px] font-bold uppercase">Dispensed</span>;
      case 'delivered':
        return <span className="bg-slate-100 text-slate-800 px-2 py-0.5 rounded text-[10px] font-bold uppercase">Delivered</span>;
      case 'rejected':
        return <span className="bg-rose-100 text-rose-900 px-2 py-0.5 rounded text-[10px] font-bold uppercase">Requires Clarification</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <FileText className="w-5 h-5 text-emerald-600" />
            Prescription Upload &amp; Quotation Tracking
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Upload doctor notes or paper slips. Licensed clinical pharmacists review items, provide exact prices, and dispense directly.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => setActiveTab('upload')}
            className={`py-2 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'upload'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            + Upload New Rx
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`py-2 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'history'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            My Prescriptions ({prescriptions.length})
          </button>
        </div>
      </div>

      {uploadNotice && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{uploadNotice}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-900 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* TAB 1: UPLOAD FORM */}
      {activeTab === 'upload' && (
        <form onSubmit={handleSubmitPrescription} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs max-w-2xl mx-auto space-y-5">
          <h3 className="font-bold text-slate-900 text-sm pb-2 border-b border-slate-100">
            Submit Prescription to Pharmacy
          </h3>

          {/* Dependant or Self Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Prescription is For:
            </label>
            <div className="flex flex-wrap gap-2 text-xs">
              <button
                type="button"
                onClick={() => setPatientTarget('self')}
                className={`py-2 px-3 rounded-xl border font-semibold flex items-center gap-1.5 cursor-pointer ${
                  patientTarget === 'self'
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>Myself ({customer?.full_name || currentUser.name})</span>
              </button>

              {dependants.map((dep) => (
                <button
                  key={dep.id}
                  type="button"
                  onClick={() => setPatientTarget(dep.id)}
                  className={`py-2 px-3 rounded-xl border font-semibold cursor-pointer ${
                    patientTarget === dep.id
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                      : 'border-slate-200 text-slate-600'
                  }`}
                >
                  <span>{dep.full_name} ({dep.relationship})</span>
                </button>
              ))}
            </div>
          </div>

          {/* Target Pharmacy Picker */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Choose Dispensing Pharmacy:
            </label>
            <div className="relative">
              <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <select
                value={targetPharmacyId}
                onChange={(e) => setTargetPharmacyId(e.target.value)}
                className="w-full pl-10 pr-3.5 py-2.5 border border-slate-300 rounded-xl text-xs font-medium focus:border-emerald-600 focus:outline-none bg-white"
                required
              >
                {allPharmacies.map((ph) => (
                  <option key={ph.id} value={ph.id}>
                    {ph.name} — {ph.county || 'Nairobi'} ({ph.operating_hours || 'Open'})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* File Upload Drag-and-Drop Area */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Prescription Document or Camera Photo:
            </label>
            <div className="border-2 border-dashed border-slate-300 hover:border-emerald-500 rounded-2xl p-6 text-center cursor-pointer transition-colors bg-slate-50/50 relative">
              <input
                type="file"
                accept="image/*,application/pdf"
                capture="environment"
                onChange={handleFileUpload}
                className="absolute inset-0 opacity-0 cursor-pointer"
              />
              <div className="space-y-2">
                <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center">
                  <Upload className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-xs font-bold text-slate-900">
                    {fileName ? fileName : 'Click to take a photo or upload PDF/Image'}
                  </span>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Supports JPG, PNG, PDF up to 10MB
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Notes & Generic Preference */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Instructions for Pharmacist (Allergies, dosage notes, preferred brands):
            </label>
            <textarea
              rows={2}
              value={customerNotes}
              onChange={(e) => setCustomerNotes(e.target.value)}
              placeholder="e.g. Please check if generic is available. Patient has penicillin sensitivity."
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={allowGeneric}
              onChange={(e) => setAllowGeneric(e.target.checked)}
              className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
            />
            <span>Allow verified generic equivalents to reduce medicine cost</span>
          </label>

          {/* Delivery Choice */}
          <div className="grid grid-cols-2 gap-3 pt-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Fulfillment Mode</label>
              <select
                value={deliveryType}
                onChange={(e) => setDeliveryType(e.target.value as any)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:border-emerald-600 focus:outline-none bg-white"
              >
                <option value="delivery">Doorstep Delivery</option>
                <option value="pickup">Pharmacy Self-Pickup</option>
              </select>
            </div>
            {deliveryType === 'delivery' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Delivery Address</label>
                <input
                  type="text"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="Street, Estate, House number"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:border-emerald-600 focus:outline-none"
                />
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={isUploading}
            className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold rounded-xl text-xs transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>{isUploading ? 'Submitting to Dispensary...' : 'Submit Prescription for Pharmacist Review'}</span>
          </button>
        </form>
      )}

      {/* TAB 2: PRESCRIPTION HISTORY & QUOTATION REVIEW */}
      {activeTab === 'history' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* List of Prescriptions (5 cols) */}
          <div className="lg:col-span-5 space-y-3">
            <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Submitted Prescriptions
            </h3>

            {prescriptions.length === 0 ? (
              <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center text-xs text-slate-500">
                No prescriptions found. Upload your first prescription above.
              </div>
            ) : (
              prescriptions.map((rx) => {
                const isSelected = selectedRxForReview?.id === rx.id;

                return (
                  <div
                    key={rx.id}
                    onClick={() => setSelectedRxForReview(rx)}
                    className={`p-4 bg-white rounded-xl border transition-all cursor-pointer shadow-xs space-y-2 ${
                      isSelected
                        ? 'border-emerald-600 ring-2 ring-emerald-500/10'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-slate-900">{rx.prescription_number}</span>
                      {getStatusBadge(rx.status)}
                    </div>

                    <div className="text-xs text-slate-600 line-clamp-1">
                      {rx.dependant_name ? `For: ${rx.dependant_name}` : 'For: Self'} • {rx.customer_notes || 'Prescription notes'}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                      <span>{new Date(rx.created_at).toLocaleDateString()}</span>
                      {rx.quoted_price ? (
                        <span className="font-bold text-slate-900">KES {rx.quoted_price.toLocaleString()}</span>
                      ) : (
                        <span>Pending quote</span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Quotation & Stepper Review Card (7 cols) */}
          <div className="lg:col-span-7">
            {selectedRxForReview ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6">
                {/* Header & Status Stepper */}
                <div>
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <div>
                      <h3 className="font-bold text-slate-900 text-sm">
                        Prescription #{selectedRxForReview.prescription_number}
                      </h3>
                      <p className="text-xs text-slate-500">
                        Submitted: {new Date(selectedRxForReview.created_at).toLocaleString()}
                      </p>
                    </div>
                    {getStatusBadge(selectedRxForReview.status)}
                  </div>

                  {/* Progress Stepper */}
                  <div className="pt-4 grid grid-cols-4 gap-2 text-center text-[10px] font-semibold">
                    <div className={`p-2 rounded-lg ${
                      ['submitted', 'under_review', 'quoted', 'approved', 'dispensed', 'delivered'].includes(selectedRxForReview.status)
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-slate-50 text-slate-400'
                    }`}>
                      1. Uploaded
                    </div>
                    <div className={`p-2 rounded-lg ${
                      ['under_review', 'quoted', 'approved', 'dispensed', 'delivered'].includes(selectedRxForReview.status)
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-slate-50 text-slate-400'
                    }`}>
                      2. Under Review
                    </div>
                    <div className={`p-2 rounded-lg ${
                      ['quoted', 'approved', 'dispensed', 'delivered'].includes(selectedRxForReview.status)
                        ? 'bg-purple-50 text-purple-800 border border-purple-200'
                        : 'bg-slate-50 text-slate-400'
                    }`}>
                      3. Quoted
                    </div>
                    <div className={`p-2 rounded-lg ${
                      ['approved', 'dispensed', 'delivered'].includes(selectedRxForReview.status)
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-slate-50 text-slate-400'
                    }`}>
                      4. Dispensed
                    </div>
                  </div>
                </div>

                {/* Quoted Price Breakdown (If status quoted or approved) */}
                {selectedRxForReview.quoted_price ? (
                  (() => {
                    const productFees = selectedRxForReview.quotation?.subtotal_kes ?? (selectedRxForReview.quoted_items || []).reduce((acc, it) => acc + (it.price * it.quantity), 0);
                    const deliveryFee = selectedRxForReview.quotation?.delivery_fee_kes ?? (selectedRxForReview.delivery_type === 'delivery' ? 150 : 0);
                    const serviceFee = selectedRxForReview.quotation?.service_fee_kes ?? 30;
                    const totalBill = selectedRxForReview.quotation?.total_kes ?? selectedRxForReview.quoted_price;

                    return (
                      <div className="p-4 bg-purple-50/50 rounded-xl border border-purple-200/80 space-y-3">
                        <div className="flex items-center justify-between pb-2 border-b border-purple-100">
                          <div>
                            <span className="text-xs font-bold text-purple-950 block">Official Dispensary Quotation</span>
                            <span className="text-[10px] text-purple-700">Verified by licensed clinical pharmacist</span>
                          </div>
                          <span className="text-sm font-extrabold text-purple-900 bg-white px-2.5 py-1 rounded-lg border border-purple-200 shadow-2xs">
                            Total Bill: KES {totalBill.toLocaleString()}
                          </span>
                        </div>

                        {/* Prescribed Items */}
                        <div className="space-y-1.5 text-xs">
                          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                            Prescribed Medicines
                          </div>
                          {(selectedRxForReview.quoted_items || []).map((item, idx) => (
                            <div key={idx} className="flex justify-between items-center text-slate-700 py-1 border-b border-purple-100/60">
                              <span>{item.name} ({item.quantity} units)</span>
                              <span className="font-semibold text-slate-900">KES {(item.price * item.quantity).toLocaleString()}</span>
                            </div>
                          ))}
                        </div>

                        {/* 4-Line Customer Billing Breakdown */}
                        <div className="pt-2 border-t border-purple-200/80 space-y-2 text-xs">
                          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                            Billing Breakdown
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
                              {selectedRxForReview.delivery_type === 'delivery'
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
                                  Prescription verification, safety review &amp; platform audit
                                </div>
                              </div>
                            </div>
                            <span className="font-extrabold text-xs text-emerald-800 bg-white px-2 py-0.5 rounded border border-emerald-200 shadow-2xs">
                              KES 30
                            </span>
                          </div>

                          {/* 4. Total bill */}
                          <div className="flex justify-between items-center text-slate-900 font-extrabold text-sm pt-2 border-t-2 border-purple-200">
                            <div>
                              <span>Total Bill</span>
                              <p className="text-[10px] text-slate-500 font-normal">All fees inclusive</p>
                            </div>
                            <span className="text-purple-900 text-base font-extrabold">KES {totalBill.toLocaleString()}</span>
                          </div>
                        </div>

                        {selectedRxForReview.pharmacist_notes && (
                          <div className="p-2.5 bg-white rounded-lg border border-purple-200 text-xs text-purple-900">
                            <span className="font-bold">Pharmacist Remarks:</span> {selectedRxForReview.pharmacist_notes}
                          </div>
                        )}

                    {selectedRxForReview.status === 'quoted' && (
                      <div className="pt-2 space-y-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            M-Pesa Mobile Number for Payment
                          </label>
                          <input
                            type="tel"
                            value={mpesaPhone}
                            onChange={(e) => setMpesaPhone(e.target.value)}
                            placeholder="+254 712 345 678"
                            className="w-full px-3 py-1.5 border border-purple-300 rounded-lg text-xs font-mono bg-white"
                          />
                        </div>

                        <button
                          onClick={() => handleApproveQuote(selectedRxForReview.id)}
                          disabled={isPayingQuote}
                          className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold rounded-xl text-xs transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <CreditCard className="w-4 h-4" />
                          <span>{isPayingQuote ? 'Processing M-Pesa...' : `Approve & Pay KES ${selectedRxForReview.quoted_price.toLocaleString()} via M-Pesa`}</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()
            ) : (
                  <div className="p-6 bg-slate-50 rounded-xl text-center text-xs text-slate-500">
                    <Clock className="w-5 h-5 mx-auto mb-2 text-slate-400" />
                    <p className="font-semibold text-slate-700">Awaiting Dispensary Price Quotation</p>
                    <p className="text-[11px] mt-1">
                      A clinical pharmacist will review medicine availability and calculate exact costs shortly. You will receive an alert once ready.
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-10 bg-white rounded-2xl border border-slate-200 text-center text-xs text-slate-400">
                Select a prescription from the left to view status and quotation details.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
