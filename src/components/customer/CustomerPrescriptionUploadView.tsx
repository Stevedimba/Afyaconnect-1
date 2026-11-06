import React, { useState, useEffect } from 'react';
import {
  Upload,
  FileText,
  Clock,
  CheckCircle2,
  AlertCircle,
  Building2,
  CreditCard,
  User,
  ShieldCheck,
  ChevronRight,
  Eye,
  ArrowRight,
  Package,
  Truck,
  MessageSquare,
  Send,
  Lock,
  ThumbsUp,
  ThumbsDown,
  HelpCircle,
  Smartphone,
  XCircle,
  Check,
  RotateCcw,
  AlertTriangle,
  Info,
} from 'lucide-react';
import {
  PrescriptionUploadSubmission,
  PrescriptionTicket,
  PrescriptionTicketStatus,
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
  const [tickets, setTickets] = useState<PrescriptionTicket[]>([]);
  const [dependants, setDependants] = useState<CustomerDependant[]>([]);
  const [activeTab, setActiveTab] = useState<'upload' | 'history'>('upload');
  const [selectedTicketForReview, setSelectedTicketForReview] = useState<PrescriptionTicket | null>(null);

  // Upload Form State
  const [patientTarget, setPatientTarget] = useState<'self' | string>('self');
  const [targetPharmacyId, setTargetPharmacyId] = useState<string>(
    selectedPharmacy?.id || customer?.preferred_pharmacy_id || allPharmacies[0]?.id || ''
  );
  const [customerNotes, setCustomerNotes] = useState('');
  const [allowGeneric, setAllowGeneric] = useState(true);
  const [fileData, setFileData] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [deliveryType, setDeliveryType] = useState<'delivery' | 'collection'>('delivery');
  const [deliveryAddress, setDeliveryAddress] = useState(
    customer?.physical_address || `${customer?.town || 'Westlands'}, ${customer?.county || 'Nairobi'}`
  );
  const [isUploading, setIsUploading] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Customer Quotation Actions state (ACCEPT, CLARIFY, DECLINE)
  const [isAcceptingQuote, setIsAcceptingQuote] = useState(false);
  const [showClarificationInput, setShowClarificationInput] = useState(false);
  const [clarificationText, setClarificationText] = useState('');
  const [isSendingClarification, setIsSendingClarification] = useState(false);
  const [showDeclineModal, setShowDeclineModal] = useState(false);
  const [declineReason, setDeclineReason] = useState('');
  const [isDecliningQuote, setIsDecliningQuote] = useState(false);

  // Simulated SMS Notification banner
  const [simulatedSms, setSimulatedSms] = useState<{ phone: string; message: string; timestamp: string } | null>(null);

  // M-Pesa phone for quotation approval
  const [mpesaPhone, setMpesaPhone] = useState(customer?.phone || '+254 7');
  const [isPayingQuote, setIsPayingQuote] = useState(false);

  // Lightbox prescription preview
  const [showPreviewModal, setShowPreviewModal] = useState(false);

  useEffect(() => {
    loadPrescriptionData();
  }, [currentUser.id]);

  const loadPrescriptionData = async () => {
    try {
      const [rxList, tktRes, deps] = await Promise.all([
        api.getCustomerPrescriptions(currentUser.id).catch(() => []),
        api.getPrescriptionTickets(undefined, currentUser.id).catch(() => ({ tickets: [] })),
        api.getCustomerDependants(currentUser.id).catch(() => []),
      ]);
      setPrescriptions(rxList);
      setTickets(tktRes.tickets || []);
      setDependants(deps);

      if (tktRes.tickets && tktRes.tickets.length > 0) {
        const quotedTkt = tktRes.tickets.find((t: PrescriptionTicket) =>
          ['QUOTATION SENT', 'CUSTOMER REVIEW', 'ACCEPTED', 'PAYMENT PENDING'].includes(t.status)
        ) || tktRes.tickets[0];
        setSelectedTicketForReview(quotedTkt);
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

      // 1. Create unique Prescription Ticket
      const ticketRes = await api.createPrescriptionTicket({
        customer_id: currentUser.id,
        customer_name: customer?.name || currentUser.name,
        customer_phone: customer?.phone || currentUser.phone || '+254 700 000 000',
        customer_email: customer?.email || currentUser.email || 'patient@afyaconnect.co.ke',
        dependant_id: patientTarget !== 'self' ? patientTarget : undefined,
        dependant_name: dependantMatch?.full_name,
        pharmacy_id: targetPharmacyId,
        file_url: fileData,
        file_name: fileName || 'prescription-upload.png',
        file_type: fileName?.toLowerCase().endsWith('.pdf') ? 'pdf' : 'image',
        delivery_type: deliveryType,
        delivery_address: deliveryType === 'delivery' ? deliveryAddress : undefined,
        customer_notes: customerNotes,
        allow_generic: allowGeneric,
      });

      const newTicket = ticketRes.ticket;
      setTickets((prev) => [newTicket, ...prev]);
      setSelectedTicketForReview(newTicket);

      setActiveTab('history');
      setUploadNotice(`Prescription Ticket #${newTicket.id} created! The pharmacy dispensary has been notified with a NEW TICKET alert to prepare your itemised quotation.`);

      // Simulate SMS alert to customer
      setSimulatedSms({
        phone: newTicket.customer_phone,
        message: `AfyaConnect: Prescription Ticket #${newTicket.id} submitted to ${newTicket.pharmacy_name}. Status: NEW – AWAITING PHARMACY RESPONSE. We will alert you once the quotation is prepared.`,
        timestamp: new Date().toLocaleTimeString(),
      });

      setFileData(null);
      setFileName(null);
      setCustomerNotes('');
      setTimeout(() => setUploadNotice(null), 8000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to submit prescription');
    } finally {
      setIsUploading(false);
    }
  };

  // 1. Customer Action: ACCEPT QUOTATION
  const handleCustomerAcceptQuote = async (ticketId: string) => {
    setIsAcceptingQuote(true);
    setErrorMessage(null);
    try {
      const res = await api.respondToQuotation(ticketId, {
        action: 'accept',
        customer_id: currentUser.id,
        customer_name: customer?.name || currentUser.name,
      });

      setSelectedTicketForReview(res.ticket);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));

      // Simulate SMS
      setSimulatedSms({
        phone: res.ticket.customer_phone,
        message: `AfyaConnect: Quotation accepted for Ticket #${res.ticket.id}. Grand Total: KES ${res.ticket.quotation?.grand_total_kes.toLocaleString()}. Please complete payment via M-Pesa Paybill 756756, Account 500467.`,
        timestamp: new Date().toLocaleTimeString(),
      });

      setUploadNotice(`Quotation #${res.ticket.quotation?.quotation_number} accepted and locked! Please complete payment below.`);
      setTimeout(() => setUploadNotice(null), 6000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to accept quotation.');
    } finally {
      setIsAcceptingQuote(false);
    }
  };

  // 2. Customer Action: REQUEST CLARIFICATION
  const handleCustomerSendClarification = async (ticketId: string) => {
    if (!clarificationText.trim()) return;
    setIsSendingClarification(true);
    setErrorMessage(null);
    try {
      const res = await api.sendTicketClarification(ticketId, {
        sender_role: 'customer',
        sender_id: currentUser.id,
        sender_name: customer?.name || currentUser.name,
        message: clarificationText.trim(),
      });

      setSelectedTicketForReview(res.ticket);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
      setClarificationText('');
      setShowClarificationInput(false);
      setUploadNotice('Your clarification request was sent to the pharmacist. Ticket status marked as NEEDS CLARIFICATION.');
      setTimeout(() => setUploadNotice(null), 5000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to send clarification.');
    } finally {
      setIsSendingClarification(false);
    }
  };

  // 3. Customer Action: DECLINE QUOTATION
  const handleCustomerDeclineQuote = async (ticketId: string) => {
    setIsDecliningQuote(true);
    setErrorMessage(null);
    try {
      const res = await api.respondToQuotation(ticketId, {
        action: 'decline',
        reason: declineReason.trim() || 'Customer declined quotation',
        customer_id: currentUser.id,
        customer_name: customer?.name || currentUser.name,
      });

      setSelectedTicketForReview(res.ticket);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
      setShowDeclineModal(false);
      setDeclineReason('');
      setUploadNotice('Quotation declined. The pharmacy has been notified.');
      setTimeout(() => setUploadNotice(null), 5000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to decline quotation.');
    } finally {
      setIsDecliningQuote(false);
    }
  };

  // 4. Pay via M-Pesa STK Simulator
  const handleSimulatePayment = async (ticketId: string) => {
    setIsPayingQuote(true);
    try {
      const res = await api.updatePrescriptionTicketStatus(ticketId, {
        status: 'PAID',
        user_name: customer?.name || currentUser.name,
        user_role: 'customer',
        comments: `Customer paid KES ${selectedTicketForReview?.quotation?.grand_total_kes.toLocaleString()} via M-Pesa Paybill 756756 (A/c 500467). Mobile: ${mpesaPhone}`,
      });

      setSelectedTicketForReview(res.ticket);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));

      setSimulatedSms({
        phone: res.ticket.customer_phone,
        message: `AfyaConnect: Payment confirmed for Ticket #${res.ticket.id}. Receipt: MP-${Date.now().toString().slice(-6)}. Pharmacy is dispensing your medication.`,
        timestamp: new Date().toLocaleTimeString(),
      });

      setUploadNotice(`Payment confirmed! The dispensary will now dispense and prepare your order.`);
      setTimeout(() => setUploadNotice(null), 5000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Payment processing failed');
    } finally {
      setIsPayingQuote(false);
    }
  };

  const getStatusBadge = (status: PrescriptionTicketStatus) => {
    switch (status) {
      case 'NEW – AWAITING PHARMACY RESPONSE':
        return <span className="bg-blue-100 text-blue-900 px-2 py-0.5 rounded text-[10px] font-bold uppercase animate-pulse">New Ticket</span>;
      case 'VIEWED':
        return <span className="bg-sky-100 text-sky-900 px-2 py-0.5 rounded text-[10px] font-bold uppercase">Viewed by Pharmacy</span>;
      case 'QUOTATION IN PROGRESS':
        return <span className="bg-amber-100 text-amber-900 px-2 py-0.5 rounded text-[10px] font-bold uppercase">Pricing in Progress</span>;
      case 'QUOTATION SENT':
      case 'CUSTOMER REVIEW':
        return <span className="bg-purple-100 text-purple-900 px-2 py-0.5 rounded text-[10px] font-bold uppercase animate-pulse">Quotation Ready</span>;
      case 'NEEDS CLARIFICATION':
        return <span className="bg-amber-100 text-amber-900 px-2 py-0.5 rounded text-[10px] font-bold uppercase">Clarification Requested</span>;
      case 'ACCEPTED':
        return <span className="bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded text-[10px] font-bold uppercase">Quotation Accepted</span>;
      case 'PAYMENT PENDING':
        return <span className="bg-indigo-100 text-indigo-900 px-2 py-0.5 rounded text-[10px] font-bold uppercase">Payment Pending</span>;
      case 'PAID':
        return <span className="bg-teal-100 text-teal-900 px-2 py-0.5 rounded text-[10px] font-bold uppercase">Paid</span>;
      case 'PROCESSING':
        return <span className="bg-blue-100 text-blue-900 px-2 py-0.5 rounded text-[10px] font-bold uppercase">Dispensing</span>;
      case 'READY FOR COLLECTION':
        return <span className="bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded text-[10px] font-bold uppercase">Ready for Pickup</span>;
      case 'OUT FOR DELIVERY':
        return <span className="bg-blue-100 text-blue-900 px-2 py-0.5 rounded text-[10px] font-bold uppercase">Rider En Route</span>;
      case 'COMPLETED':
        return <span className="bg-emerald-600 text-white px-2 py-0.5 rounded text-[10px] font-bold uppercase">Fulfilled</span>;
      case 'DECLINED':
        return <span className="bg-slate-200 text-slate-800 px-2 py-0.5 rounded text-[10px] font-bold uppercase">Declined</span>;
      case 'REJECTED':
        return <span className="bg-rose-100 text-rose-900 px-2 py-0.5 rounded text-[10px] font-bold uppercase">Rejected</span>;
      default:
        return <span className="bg-slate-100 text-slate-800 px-2 py-0.5 rounded text-[10px] font-bold uppercase">{status}</span>;
    }
  };

  const activeTicketsList = tickets.length > 0 ? tickets : prescriptions.map((p) => ({
    id: p.id,
    ticket_number: p.prescription_number || p.id,
    customer_id: p.customer_id,
    customer_name: p.customer_name,
    customer_phone: p.customer_phone,
    customer_email: p.customer_email,
    pharmacy_id: p.pharmacy_id,
    pharmacy_name: p.pharmacy_name,
    file_url: p.file_url,
    file_name: p.file_name,
    file_type: p.file_type,
    customer_notes: p.customer_notes,
    allow_generic: true,
    delivery_type: p.delivery_type === 'delivery' ? 'delivery' : 'collection',
    delivery_address: p.delivery_address,
    status: (p.status === 'quoted' ? 'QUOTATION SENT' : p.status === 'approved' ? 'PAID' : 'NEW – AWAITING PHARMACY RESPONSE') as PrescriptionTicketStatus,
    opened_by_pharmacy: true,
    clarification_thread: [],
    audit_trail: [],
    created_at: p.created_at,
    updated_at: p.updated_at,
  } as unknown as PrescriptionTicket));

  return (
    <div className="space-y-6">
      {/* Simulated SMS Alert Banner */}
      {simulatedSms && (
        <div className="p-3.5 bg-gradient-to-r from-emerald-950 via-slate-900 to-slate-950 border border-emerald-500/40 rounded-2xl text-white shadow-xl flex items-start justify-between gap-3 animate-in fade-in slide-in-from-top-2 duration-300">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/30">
              <Smartphone className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                  Simulated In-App / SMS Alert
                </span>
                <span className="text-[10px] text-slate-400">To {simulatedSms.phone} • {simulatedSms.timestamp}</span>
              </div>
              <p className="text-xs text-slate-200 mt-0.5 font-mono">{simulatedSms.message}</p>
            </div>
          </div>
          <button
            onClick={() => setSimulatedSms(null)}
            className="text-slate-400 hover:text-white text-xs cursor-pointer px-1.5 py-0.5 rounded hover:bg-slate-800"
          >
            ✕
          </button>
        </div>
      )}

      {/* Top Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] text-emerald-800 font-semibold uppercase tracking-wider mb-2">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>PPB-Compliant Prescription Telehealth</span>
          </div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <FileText className="w-5 h-5 text-emerald-600" />
            Prescription Upload &amp; Itemised Quotation Workflow
          </h2>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl">
            Upload your prescription doctor notes or slip. Your selected pharmacy reviews stock and prepares a verified itemised quotation with transparent medicine costs, delivery routing, and safety review.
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
            + Upload New Prescription
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`py-2 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'history'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            My Prescription Tickets ({activeTicketsList.length})
          </button>
        </div>
      </div>

      {uploadNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{uploadNotice}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* TAB 1: UPLOAD PRESCRIPTION */}
      {activeTab === 'upload' && (
        <form onSubmit={handleSubmitPrescription} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
          <div className="border-b border-slate-100 pb-4">
            <h3 className="text-sm font-bold text-slate-900">1. Submit Prescription to Pharmacy</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Select who the prescription is for, choose a registered pharmacy, and attach your document.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Target Patient */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Patient / Dependant
              </label>
              <select
                value={patientTarget}
                onChange={(e) => setPatientTarget(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:border-emerald-600 focus:outline-none bg-white"
              >
                <option value="self">Self ({customer?.name || currentUser.name})</option>
                {dependants.map((dep) => (
                  <option key={dep.id} value={dep.id}>
                    {dep.full_name} ({dep.relationship})
                  </option>
                ))}
              </select>
            </div>

            {/* Recipient Pharmacy */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Recipient Pharmacy Premise
              </label>
              <select
                value={targetPharmacyId}
                onChange={(e) => setTargetPharmacyId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:border-emerald-600 focus:outline-none bg-white"
                required
              >
                {allPharmacies.map((pharm) => (
                  <option key={pharm.id} value={pharm.id}>
                    {pharm.name} – {pharm.county || 'Nairobi'} ({pharm.pharmacy_code || 'PPB Reg'})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Prescription File Upload */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Prescription Document / Photo (PDF, JPG, PNG)
            </label>
            <div className="border-2 border-dashed border-slate-300 hover:border-emerald-500 rounded-2xl p-6 text-center transition-colors relative bg-slate-50/50">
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

          {/* Customer Clinical Notes */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Instructions for Pharmacist (Allergies, dosage preferences, chronic regimen):
            </label>
            <textarea
              rows={2}
              value={customerNotes}
              onChange={(e) => setCustomerNotes(e.target.value)}
              placeholder="e.g. Please check if generic is available. Patient is allergic to penicillin. 30-day refill."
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
            <span>Allow verified generic equivalents to reduce medicine cost (subject to pharmacist consent)</span>
          </label>

          {/* Fulfillment Mode */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Fulfillment Mode</label>
              <select
                value={deliveryType}
                onChange={(e) => setDeliveryType(e.target.value as any)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:border-emerald-600 focus:outline-none bg-white"
              >
                <option value="delivery">Doorstep Delivery (Auto-calculated distance pricing)</option>
                <option value="collection">Pharmacy Self-Pickup (Free - KES 0)</option>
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
                  required={deliveryType === 'delivery'}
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
          {/* List of Tickets (4 cols) */}
          <div className="lg:col-span-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Prescription Tickets ({activeTicketsList.length})
              </h3>
              <span className="text-[10px] text-slate-400">Click to inspect</span>
            </div>

            {activeTicketsList.length === 0 ? (
              <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center text-xs text-slate-500">
                No prescription tickets submitted yet. Upload a prescription above to begin.
              </div>
            ) : (
              activeTicketsList.map((tkt) => {
                const isSelected = selectedTicketForReview?.id === tkt.id;
                const hasQuote = Boolean(tkt.quotation?.grand_total_kes);

                return (
                  <div
                    key={tkt.id}
                    onClick={() => setSelectedTicketForReview(tkt)}
                    className={`p-4 bg-white rounded-xl border transition-all cursor-pointer shadow-xs space-y-2 ${
                      isSelected
                        ? 'border-emerald-600 ring-2 ring-emerald-500/10'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-slate-900">{tkt.id}</span>
                      {getStatusBadge(tkt.status)}
                    </div>

                    <div className="text-xs text-slate-600 line-clamp-1">
                      <span className="font-semibold text-slate-800">{tkt.pharmacy_name}</span>
                      {tkt.dependant_name ? ` • For: ${tkt.dependant_name}` : ' • Self'}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                      <span>{new Date(tkt.created_at).toLocaleDateString()}</span>
                      {hasQuote ? (
                        <span className="font-bold text-purple-900">
                          KES {tkt.quotation?.grand_total_kes.toLocaleString()}
                        </span>
                      ) : (
                        <span className="text-amber-700 font-medium">Awaiting Quote</span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Quotation & Ticket Review Card (8 cols) */}
          <div className="lg:col-span-8">
            {selectedTicketForReview ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6">
                {/* Header */}
                <div className="pb-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-slate-900 text-base font-mono">
                        Ticket #{selectedTicketForReview.id}
                      </h3>
                      {getStatusBadge(selectedTicketForReview.status)}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Assigned Dispensary: <strong>{selectedTicketForReview.pharmacy_name}</strong> • Submitted:{' '}
                      {new Date(selectedTicketForReview.created_at).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {selectedTicketForReview.file_url && (
                      <button
                        onClick={() => setShowPreviewModal(true)}
                        className="py-1.5 px-3 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Prescription</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Patient & Delivery Context */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-700">
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Patient</span>
                    <span className="font-semibold text-slate-900">
                      {selectedTicketForReview.dependant_name || selectedTicketForReview.customer_name}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Fulfillment</span>
                    <span className="font-semibold text-slate-900">
                      {selectedTicketForReview.delivery_type === 'delivery' ? 'Doorstep Delivery' : 'Self Collection'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Address / Notes</span>
                    <span className="truncate block font-medium">
                      {selectedTicketForReview.delivery_address || selectedTicketForReview.customer_notes || 'None specified'}
                    </span>
                  </div>
                </div>

                {/* SECTION 4: ITEMISED MEDICINE QUOTATION TABLE */}
                {selectedTicketForReview.quotation ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-purple-950 flex items-center gap-1.5">
                          <Package className="w-4 h-4 text-purple-700" />
                          <span>Official Itemised Medicine Quotation</span>
                          <span className="font-mono text-[11px] text-purple-600">
                            ({selectedTicketForReview.quotation.quotation_number})
                          </span>
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          Prepared and verified by licensed clinical dispensary pharmacist.
                        </p>
                      </div>

                      {selectedTicketForReview.quotation.is_locked && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          <Lock className="w-3 h-3" />
                          <span>Prices Locked</span>
                        </span>
                      )}
                    </div>

                    {/* 7-Column Quotation Table */}
                    <div className="overflow-x-auto border border-purple-200 rounded-xl shadow-xs">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-purple-50 text-purple-900 font-bold border-b border-purple-200">
                          <tr>
                            <th className="py-2.5 px-3 w-12 text-center">#</th>
                            <th className="py-2.5 px-3">Medicine Name</th>
                            <th className="py-2.5 px-3">Strength</th>
                            <th className="py-2.5 px-3">Dosage Form</th>
                            <th className="py-2.5 px-3 text-center">Quantity</th>
                            <th className="py-2.5 px-3 text-right">Unit Price (KES)</th>
                            <th className="py-2.5 px-3 text-right">Total (KES)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-purple-100 bg-white">
                          {selectedTicketForReview.quotation.items.map((item, idx) => (
                            <React.Fragment key={item.item_number || idx}>
                              <tr className="hover:bg-purple-50/30">
                                <td className="py-2 px-3 text-center text-slate-400 font-mono text-[11px]">
                                  {idx + 1}
                                </td>
                                <td className="py-2 px-3 font-semibold text-slate-900">
                                  <div>{item.medicine_name}</div>
                                  {item.availability === 'alternative_suggested' && (
                                    <div className="inline-flex items-center gap-1 text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded mt-0.5 border border-amber-200">
                                      <Info className="w-3 h-3" />
                                      <span>Alternative Suggested: {item.alternative_reason || 'Clinically Equivalent'}</span>
                                    </div>
                                  )}
                                  {item.availability === 'out_of_stock' && (
                                    <span className="inline-block text-[10px] text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded mt-0.5">
                                      Out of stock
                                    </span>
                                  )}
                                </td>
                                <td className="py-2 px-3 text-slate-600">{item.strength || 'As prescribed'}</td>
                                <td className="py-2 px-3 text-slate-600">{item.dosage_form || 'Tablet'}</td>
                                <td className="py-2 px-3 text-center font-bold text-slate-800">{item.quantity}</td>
                                <td className="py-2 px-3 text-right text-slate-700 font-mono">
                                  {item.unit_price_kes.toLocaleString()}
                                </td>
                                <td className="py-2 px-3 text-right font-bold text-slate-900 font-mono">
                                  {item.total_kes.toLocaleString()}
                                </td>
                              </tr>
                              {item.alternative_reason && (
                                <tr className="bg-amber-50/50 text-[11px] text-amber-900">
                                  <td colSpan={7} className="px-4 py-1.5">
                                    <span className="font-bold">Pharmacist Clinical Rationale:</span>{' '}
                                    {item.alternative_reason}
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Quotation Summary & Breakdown */}
                    <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2 text-xs">
                      <div className="flex justify-between items-center text-slate-700">
                        <span>Medicine Subtotal</span>
                        <span className="font-semibold text-slate-900 font-mono">
                          KES {selectedTicketForReview.quotation.medicine_subtotal_kes.toLocaleString()}
                        </span>
                      </div>

                      <div className="flex justify-between items-center text-slate-700">
                        <div className="flex items-center gap-1.5">
                          <Truck className="w-3.5 h-3.5 text-slate-500" />
                          <span>
                            Delivery Fee{' '}
                            {selectedTicketForReview.quotation.distance_km
                              ? `(~${selectedTicketForReview.quotation.distance_km.toFixed(1)} km road routing)`
                              : ''}
                          </span>
                        </div>
                        <span className="font-semibold text-slate-900 font-mono">
                          {selectedTicketForReview.delivery_type === 'collection'
                            ? 'KES 0 (Pharmacy Collection)'
                            : `KES ${selectedTicketForReview.quotation.delivery_fee_kes.toLocaleString()}`}
                        </span>
                      </div>

                      <div className="flex justify-between items-center text-emerald-900 bg-emerald-50/60 p-2 rounded-lg border border-emerald-200/60">
                        <div className="flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-emerald-600" />
                          <div>
                            <span className="font-bold text-xs">Service Fee (AfyaConnect Platform)</span>
                            <p className="text-[10px] text-emerald-700">Safety verification, audit &amp; patient care</p>
                          </div>
                        </div>
                        <span className="font-bold text-xs bg-white px-2 py-0.5 rounded border border-emerald-200">
                          KES {selectedTicketForReview.quotation.service_fee_kes}
                        </span>
                      </div>

                      <div className="pt-2 border-t border-slate-200 flex justify-between items-center text-sm font-extrabold text-slate-950">
                        <span>Grand Total Payable</span>
                        <span className="text-base text-purple-950 font-mono">
                          KES {selectedTicketForReview.quotation.grand_total_kes.toLocaleString()}
                        </span>
                      </div>

                      {selectedTicketForReview.quotation.comments && (
                        <div className="p-2.5 bg-white rounded-lg border border-purple-200 text-purple-950 text-xs mt-2">
                          <span className="font-bold">Dispensary Notes:</span>{' '}
                          {selectedTicketForReview.quotation.comments}
                        </div>
                      )}
                    </div>

                    {/* SECTION 6: 3 ACTIONS FOR CUSTOMER */}
                    {['QUOTATION SENT', 'CUSTOMER REVIEW', 'NEEDS CLARIFICATION'].includes(
                      selectedTicketForReview.status
                    ) && (
                      <div className="p-4 bg-purple-50/40 rounded-xl border border-purple-200 space-y-3">
                        <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                          Customer Decision Actions
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          {/* ACTION 1: ACCEPT */}
                          <button
                            onClick={() => handleCustomerAcceptQuote(selectedTicketForReview.id)}
                            disabled={isAcceptingQuote}
                            className="py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer shadow-sm transition-all"
                          >
                            <Check className="w-4 h-4" />
                            <span>{isAcceptingQuote ? 'Accepting...' : 'ACCEPT QUOTATION'}</span>
                          </button>

                          {/* ACTION 2: CLARIFY */}
                          <button
                            onClick={() => setShowClarificationInput(!showClarificationInput)}
                            className="py-2.5 px-3 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer shadow-sm transition-all"
                          >
                            <MessageSquare className="w-4 h-4" />
                            <span>REQUEST CLARIFICATION</span>
                          </button>

                          {/* ACTION 3: DECLINE */}
                          <button
                            onClick={() => setShowDeclineModal(true)}
                            className="py-2.5 px-3 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer shadow-sm transition-all"
                          >
                            <XCircle className="w-4 h-4" />
                            <span>DECLINE QUOTATION</span>
                          </button>
                        </div>

                        {/* Clarification Input Box */}
                        {showClarificationInput && (
                          <div className="p-3 bg-white rounded-xl border border-amber-300 space-y-2 mt-3 animate-in fade-in duration-150">
                            <label className="block text-xs font-bold text-amber-900">
                              Ask Dispensary Pharmacist a Question:
                            </label>
                            <textarea
                              rows={2}
                              value={clarificationText}
                              onChange={(e) => setClarificationText(e.target.value)}
                              placeholder="e.g. Can you provide a smaller pack size? Is there an alternative syrup for children?"
                              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:border-amber-500 focus:outline-none"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                onClick={() => setShowClarificationInput(false)}
                                className="px-3 py-1.5 text-xs text-slate-500 hover:text-slate-800"
                              >
                                Cancel
                              </button>
                              <button
                                onClick={() => handleCustomerSendClarification(selectedTicketForReview.id)}
                                disabled={isSendingClarification || !clarificationText.trim()}
                                className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>{isSendingClarification ? 'Sending...' : 'Send Clarification'}</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* PAYMENT DETAILS: M-PESA & DTB BANK */}
                    {['ACCEPTED', 'PAYMENT PENDING', 'QUOTATION SENT'].includes(selectedTicketForReview.status) && (
                      <div className="p-5 bg-gradient-to-br from-slate-900 to-indigo-950 text-white rounded-2xl shadow-md border border-indigo-900/60 space-y-4">
                        <div className="flex items-center justify-between pb-3 border-b border-indigo-800/60">
                          <div>
                            <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-400">
                              Payment Instructions
                            </span>
                            <h4 className="text-sm font-bold">AfyaConnect Official Settlement Channels</h4>
                          </div>
                          <span className="text-xs font-mono font-bold bg-indigo-900/80 px-2.5 py-1 rounded-lg border border-indigo-700 text-indigo-200">
                            Amount: KES {selectedTicketForReview.quotation.grand_total_kes.toLocaleString()}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                          {/* Channel 1: M-Pesa */}
                          <div className="p-3.5 bg-slate-900/90 rounded-xl border border-emerald-500/30 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-emerald-400 text-xs flex items-center gap-1.5">
                                <CreditCard className="w-4 h-4" />
                                Safaricom M-Pesa Paybill
                              </span>
                              <span className="text-[10px] bg-emerald-950 text-emerald-300 px-2 py-0.5 rounded border border-emerald-800">
                                Instant
                              </span>
                            </div>
                            <div className="space-y-1 font-mono text-[11px] text-slate-200">
                              <div>
                                Business / Paybill No:{' '}
                                <strong className="text-white text-xs bg-emerald-900/60 px-1.5 py-0.5 rounded">
                                  756756
                                </strong>
                              </div>
                              <div>
                                Account No:{' '}
                                <strong className="text-white text-xs bg-emerald-900/60 px-1.5 py-0.5 rounded">
                                  500467
                                </strong>
                              </div>
                            </div>
                          </div>

                          {/* Channel 2: DTB Bank */}
                          <div className="p-3.5 bg-slate-900/90 rounded-xl border border-slate-700 space-y-2">
                            <span className="font-bold text-cyan-300 text-xs flex items-center gap-1.5">
                              <Building2 className="w-4 h-4" />
                              Diamond Trust Bank (DTB)
                            </span>
                            <div className="space-y-1 text-[11px] text-slate-300 font-mono">
                              <div>Branch: <strong>Greenspan</strong></div>
                              <div>Account Name: <strong>Klinik Telehealth Limited</strong></div>
                              <div>A/c No: <strong className="text-white">0982834001</strong></div>
                            </div>
                          </div>
                        </div>

                        {/* STK Push Simulator */}
                        <div className="pt-2 border-t border-indigo-800/60 flex flex-col sm:flex-row items-center gap-3">
                          <input
                            type="tel"
                            value={mpesaPhone}
                            onChange={(e) => setMpesaPhone(e.target.value)}
                            placeholder="+254 712 345 678"
                            className="w-full sm:w-1/2 px-3 py-2 bg-slate-950 border border-indigo-700 rounded-xl text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
                          />
                          <button
                            onClick={() => handleSimulatePayment(selectedTicketForReview.id)}
                            disabled={isPayingQuote}
                            className="w-full sm:w-1/2 py-2 px-4 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-md"
                          >
                            <CreditCard className="w-4 h-4" />
                            <span>
                              {isPayingQuote ? 'Simulating STK Push...' : `Pay KES ${selectedTicketForReview.quotation.grand_total_kes.toLocaleString()} via M-Pesa`}
                            </span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-8 bg-slate-50 rounded-2xl text-center text-xs text-slate-500 space-y-2">
                    <Clock className="w-6 h-6 mx-auto text-amber-500 animate-spin" />
                    <p className="font-bold text-slate-800">Awaiting Dispensary Price Quotation</p>
                    <p className="max-w-md mx-auto text-slate-500 text-[11px]">
                      The clinical pharmacist at <strong>{selectedTicketForReview.pharmacy_name}</strong> is reviewing your prescription items for safety, dosage accuracy, and current inventory availability. You will receive an alert once the itemised quote is ready.
                    </p>
                  </div>
                )}

                {/* Clarification Message Thread */}
                {selectedTicketForReview.clarification_thread && selectedTicketForReview.clarification_thread.length > 0 && (
                  <div className="space-y-3 pt-3 border-t border-slate-100">
                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-slate-500" />
                      <span>Clarification Thread</span>
                    </h4>
                    <div className="space-y-2 max-h-56 overflow-y-auto">
                      {selectedTicketForReview.clarification_thread.map((msg) => (
                        <div
                          key={msg.id}
                          className={`p-3 rounded-xl text-xs ${
                            msg.sender_role === 'customer'
                              ? 'bg-emerald-50 border border-emerald-200 text-emerald-950 ml-6'
                              : 'bg-purple-50 border border-purple-200 text-purple-950 mr-6'
                          }`}
                        >
                          <div className="flex justify-between items-center text-[10px] text-slate-500 pb-1">
                            <span className="font-bold">{msg.sender_name} ({msg.sender_role})</span>
                            <span>{new Date(msg.timestamp).toLocaleTimeString()}</span>
                          </div>
                          <p>{msg.message}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-12 bg-white rounded-2xl border border-slate-200 text-center text-xs text-slate-400">
                Select a prescription ticket from the left column to view quotation details and make decisions.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Decline Quotation Modal */}
      {showDeclineModal && selectedTicketForReview && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-2 text-rose-700 font-bold text-sm">
              <AlertTriangle className="w-5 h-5 text-rose-600" />
              <span>Decline Itemised Quotation</span>
            </div>
            <p className="text-xs text-slate-600">
              Please share the reason for declining this quotation so the pharmacist and dispensary can review alternatives or close the ticket.
            </p>
            <textarea
              rows={3}
              value={declineReason}
              onChange={(e) => setDeclineReason(e.target.value)}
              placeholder="e.g. Medicine price exceeded budget, chose to collect from clinic, or physician changed regimen."
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:border-rose-600 focus:outline-none"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowDeclineModal(false)}
                className="px-3 py-2 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Back
              </button>
              <button
                onClick={() => handleCustomerDeclineQuote(selectedTicketForReview.id)}
                disabled={isDecliningQuote}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <XCircle className="w-4 h-4" />
                <span>{isDecliningQuote ? 'Declining...' : 'Confirm Decline'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Prescription Preview Modal */}
      {showPreviewModal && selectedTicketForReview?.file_url && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-4 space-y-3 shadow-2xl border border-slate-300">
            <div className="flex justify-between items-center pb-2 border-b border-slate-200">
              <span className="text-xs font-bold text-slate-900">
                Prescription Attachment – {selectedTicketForReview.file_name}
              </span>
              <button
                onClick={() => setShowPreviewModal(false)}
                className="text-slate-400 hover:text-slate-800 text-xs px-2 py-1 rounded cursor-pointer"
              >
                ✕ Close
              </button>
            </div>
            <div className="max-h-[75vh] overflow-auto flex items-center justify-center p-2 bg-slate-100 rounded-xl">
              {selectedTicketForReview.file_type === 'pdf' ? (
                <iframe
                  src={selectedTicketForReview.file_url}
                  className="w-full h-96 rounded-lg"
                  title="Prescription PDF"
                />
              ) : (
                <img
                  src={selectedTicketForReview.file_url}
                  alt="Prescription"
                  className="max-h-[70vh] object-contain rounded-lg shadow-sm"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
