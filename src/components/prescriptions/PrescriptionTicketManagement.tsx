import React, { useState, useEffect } from 'react';
import {
  FileText,
  AlertCircle,
  Clock,
  CheckCircle2,
  XCircle,
  Search,
  Filter,
  Eye,
  Download,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Plus,
  Trash2,
  Truck,
  Building2,
  User,
  Phone,
  Mail,
  MapPin,
  Calendar,
  DollarSign,
  Send,
  MessageSquare,
  Lock,
  Unlock,
  CheckSquare,
  Sparkles,
  ChevronRight,
  ArrowRight,
  RefreshCw,
  Printer,
  FileSpreadsheet,
  HelpCircle,
  Maximize2,
  X,
  ShieldCheck,
  Package,
  PackageCheck,
  Store,
  ShieldAlert,
  KeyRound,
  ExternalLink,
  BadgeCheck,
} from 'lucide-react';
import {
  PrescriptionTicket,
  PrescriptionTicketItem,
  PrescriptionTicketStatus,
  PharmacyTenant,
  UserSession,
} from '../../types';
import { api } from '../../services/api';
import { useDebounce } from '../../hooks/useDebounce';
import { SkeletonTable } from '../common/SkeletonLoader';

interface PrescriptionTicketManagementProps {
  currentUser: UserSession;
  activePharmacy?: PharmacyTenant | null;
  allPharmacies?: PharmacyTenant[];
  isSuperAdmin?: boolean;
  onNavigateToSettings?: () => void;
  onNavigate?: (tab: string) => void;
  initialStatusFilter?: 'all' | 'new' | 'quoted' | 'clarification' | 'paid' | 'dispatch' | 'pickup' | 'completed' | 'rejected';
}

export const PrescriptionTicketManagement: React.FC<PrescriptionTicketManagementProps> = ({
  currentUser,
  activePharmacy,
  allPharmacies = [],
  isSuperAdmin = false,
  onNavigateToSettings,
  onNavigate,
  initialStatusFilter,
}) => {
  const [tickets, setTickets] = useState<PrescriptionTicket[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedTicket, setSelectedTicket] = useState<PrescriptionTicket | null>(null);
  const [activeTab, setActiveTab] = useState<'all' | 'new' | 'quoted' | 'clarification' | 'paid' | 'dispatch' | 'pickup' | 'completed' | 'rejected'>(() => {
    return (initialStatusFilter || sessionStorage.getItem('afya_selected_ticket_tab') || 'all') as any;
  });
  const [selectedPharmacyFilter, setSelectedPharmacyFilter] = useState<string>(
    isSuperAdmin ? 'all' : activePharmacy?.id || currentUser.pharmacy_id || 'all'
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Attachment zoom & view state
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0);
  const [isLightboxOpen, setIsLightboxOpen] = useState<boolean>(false);

  // Quotation editing form state
  const [quotationItems, setQuotationItems] = useState<PrescriptionTicketItem[]>([]);
  const [quotationComments, setQuotationComments] = useState<string>('');
  const [deliveryFeeOverride, setDeliveryFeeOverride] = useState<string>('');
  const [isSubmittingQuote, setIsSubmittingQuote] = useState<boolean>(false);

  // Clarification state
  const [clarificationText, setClarificationText] = useState<string>('');
  const [isSendingClarification, setIsSendingClarification] = useState<boolean>(false);

  // Rejection modal
  const [showRejectModal, setShowRejectModal] = useState<boolean>(false);
  const [rejectionReason, setRejectionReason] = useState<string>('');
  const [isRejecting, setIsRejecting] = useState<boolean>(false);

  // Pack medication modal state
  const [showPackModal, setShowPackModal] = useState<boolean>(false);
  const [packNotes, setPackNotes] = useState<string>('');
  const [isPacking, setIsPacking] = useState<boolean>(false);

  // Courier rider attachment modal state
  const [showCourierModal, setShowCourierModal] = useState<boolean>(false);
  const [availableCouriers, setAvailableCouriers] = useState<any[]>([]);
  const [availableFleets, setAvailableFleets] = useState<any[]>([]);
  const [selectedCourierId, setSelectedCourierId] = useState<string>('');
  const [courierDispatchNotes, setCourierDispatchNotes] = useState<string>('');
  const [isAttachingCourier, setIsAttachingCourier] = useState<boolean>(false);

  // Self-Pickup Client Validation Framework modal state (PPB GPP Compliance)
  const [showPickupValidationModal, setShowPickupValidationModal] = useState<boolean>(false);
  const [enteredPickupPin, setEnteredPickupPin] = useState<string>('');
  const [collectorNationalId, setCollectorNationalId] = useState<string>('');
  const [collectorName, setCollectorName] = useState<string>('');
  const [gppPharmacistChecked, setGppPharmacistChecked] = useState<boolean>(true);
  const [pharmacistPickupNotes, setPharmacistPickupNotes] = useState<string>('');
  const [isValidatingPickup, setIsValidatingPickup] = useState<boolean>(false);

  // Synchronize initialStatusFilter prop
  useEffect(() => {
    if (initialStatusFilter) {
      setActiveTab(initialStatusFilter);
    }
  }, [initialStatusFilter]);

  // Persist activeTab to session storage
  useEffect(() => {
    sessionStorage.setItem('afya_selected_ticket_tab', activeTab);
  }, [activeTab]);

  // Persist selectedTicket to session storage
  useEffect(() => {
    if (selectedTicket?.id) {
      sessionStorage.setItem('afya_selected_ticket_id', selectedTicket.id);
    }
  }, [selectedTicket?.id]);

  useEffect(() => {
    loadTickets();
  }, [selectedPharmacyFilter, activePharmacy?.id, currentUser.pharmacy_id]);

  const loadTickets = async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const targetPharmacyId = isSuperAdmin
        ? (selectedPharmacyFilter === 'all' ? undefined : selectedPharmacyFilter)
        : (activePharmacy?.id || currentUser.pharmacy_id);

      const res = await api.getPrescriptionTickets(targetPharmacyId);
      setTickets(res.tickets);

      // Keep selected ticket in sync or restore from session on page refresh
      const storedTicketId = sessionStorage.getItem('afya_selected_ticket_id');
      if (selectedTicket) {
        const updated = res.tickets.find((t) => t.id === selectedTicket.id);
        if (updated) {
          setSelectedTicket(updated);
        }
      } else if (storedTicketId) {
        const found = res.tickets.find((t) => t.id === storedTicketId);
        if (found) {
          handleOpenTicket(found);
        }
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to load prescription tickets.');
    } finally {
      setLoading(false);
    }
  };
    }
  };

  const handleOpenTicket = async (ticket: PrescriptionTicket) => {
    setSelectedTicket(ticket);
    setZoomLevel(1);
    setRotation(0);
    setErrorMessage(null);

    // Initialize quotation form with existing items or blank starter row
    if (ticket.quotation?.items && ticket.quotation.items.length > 0) {
      setQuotationItems([...ticket.quotation.items]);
      setQuotationComments(ticket.quotation.comments || '');
      setDeliveryFeeOverride(ticket.quotation.delivery_fee_kes.toString());
    } else {
      setQuotationItems([
        {
          item_number: 1,
          medicine_name: '',
          strength: 'As scripted',
          dosage_form: 'Tablet',
          quantity: 10,
          unit_price_kes: 0,
          total_kes: 0,
          availability: 'available',
        },
      ]);
      setQuotationComments('');
      setDeliveryFeeOverride(ticket.delivery_type === 'collection' ? '0' : '150');
    }

    // If unopened by pharmacy, mark as opened
    if (!ticket.opened_by_pharmacy || ticket.status === 'NEW – AWAITING PHARMACY RESPONSE' || ticket.status === 'NEW') {
      try {
        const updated = await api.openPrescriptionTicket(
          ticket.id,
          currentUser.id,
          currentUser.name,
          currentUser.role
        );
        setSelectedTicket(updated);
        setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      } catch (e) {
        console.warn('Failed to record ticket open status:', e);
      }
    }
  };

  // Quotation calculations
  const calculateSubtotal = () => {
    return quotationItems.reduce((acc, it) => acc + (Number(it.quantity) || 0) * (Number(it.unit_price_kes) || 0), 0);
  };

  const getCalculatedDeliveryFee = () => {
    if (selectedTicket?.delivery_type === 'collection') return 0;
    if (deliveryFeeOverride !== '') return Number(deliveryFeeOverride) || 0;
    return 150; // default estimated
  };

  const medicineSubtotal = calculateSubtotal();
  const deliveryFee = getCalculatedDeliveryFee();
  const serviceFee = 30; // AfyaConnect platform fee
  const grandTotal = medicineSubtotal + deliveryFee + serviceFee;

  const handleItemChange = (index: number, field: keyof PrescriptionTicketItem, value: any) => {
    setQuotationItems((prev) => {
      const copy = [...prev];
      const item = { ...copy[index], [field]: value };
      if (field === 'quantity' || field === 'unit_price_kes') {
        const q = field === 'quantity' ? Number(value) || 0 : Number(item.quantity) || 0;
        const p = field === 'unit_price_kes' ? Number(value) || 0 : Number(item.unit_price_kes) || 0;
        item.total_kes = q * p;
      }
      copy[index] = item;
      return copy;
    });
  };

  const handleAddItem = () => {
    setQuotationItems((prev) => [
      ...prev,
      {
        item_number: prev.length + 1,
        medicine_name: '',
        strength: 'As scripted',
        dosage_form: 'Tablet',
        quantity: 10,
        unit_price_kes: 0,
        total_kes: 0,
        availability: 'available',
      },
    ]);
  };

  const handleRemoveItem = (index: number) => {
    if (quotationItems.length <= 1) return;
    setQuotationItems((prev) => {
      const filtered = prev.filter((_, i) => i !== index);
      return filtered.map((it, idx) => ({ ...it, item_number: idx + 1 }));
    });
  };

  const handleSaveQuotation = async (isDraft: boolean) => {
    if (!selectedTicket) return;
    // Validate that at least one item has a name
    const validItems = quotationItems.filter((i) => i.medicine_name.trim().length > 0);
    if (!isDraft && validItems.length === 0) {
      setErrorMessage('Please add at least one prescription medication with a valid name.');
      return;
    }

    setIsSubmittingQuote(true);
    setErrorMessage(null);
    try {
      const res = await api.submitPrescriptionQuotation(selectedTicket.id, {
        items: validItems.length > 0 ? validItems : quotationItems,
        comments: quotationComments,
        delivery_fee_override: selectedTicket.delivery_type === 'collection' ? 0 : Number(deliveryFeeOverride),
        is_draft: isDraft,
        user_id: currentUser.id,
        user_name: currentUser.name,
        user_role: currentUser.role,
      });

      setSelectedTicket(res.ticket);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
      setStatusMessage(isDraft ? 'Quotation draft saved successfully.' : 'Itemised quotation officially dispatched to customer!');
      setTimeout(() => setStatusMessage(null), 4000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to submit quotation.');
    } finally {
      setIsSubmittingQuote(false);
    }
  };

  const handleSendClarification = async () => {
    if (!selectedTicket || !clarificationText.trim()) return;
    setIsSendingClarification(true);
    setErrorMessage(null);
    try {
      const res = await api.sendTicketClarification(selectedTicket.id, {
        sender_role: isSuperAdmin ? 'admin' : 'pharmacy',
        sender_id: currentUser.id,
        sender_name: currentUser.name,
        message: clarificationText.trim(),
      });

      setSelectedTicket(res.ticket);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
      setClarificationText('');
      setStatusMessage('Clarification message recorded and alerted to customer.');
      setTimeout(() => setStatusMessage(null), 3500);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to record clarification message.');
    } finally {
      setIsSendingClarification(false);
    }
  };

  const handleRejectTicket = async () => {
    if (!selectedTicket || !rejectionReason.trim()) {
      setErrorMessage('A mandatory rejection reason is required.');
      return;
    }
    setIsRejecting(true);
    setErrorMessage(null);
    try {
      const res = await api.rejectPrescriptionTicket(selectedTicket.id, {
        reason: rejectionReason.trim(),
        user_id: currentUser.id,
        user_name: currentUser.name,
        user_role: currentUser.role,
      });

      setSelectedTicket(res.ticket);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
      setShowRejectModal(false);
      setRejectionReason('');
      setStatusMessage(`Ticket #${res.ticket.id} marked as rejected.`);
      setTimeout(() => setStatusMessage(null), 4000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to reject ticket.');
    } finally {
      setIsRejecting(false);
    }
  };

  const handleStatusProgression = async (newStatus: string, comment: string) => {
    if (!selectedTicket) return;
    try {
      const res = await api.updatePrescriptionTicketStatus(selectedTicket.id, {
        status: newStatus,
        comments: comment,
        user_id: currentUser.id,
        user_name: currentUser.name,
        user_role: currentUser.role,
      });

      setSelectedTicket(res.ticket);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
      setStatusMessage(`Ticket status updated to ${newStatus}.`);
      setTimeout(() => setStatusMessage(null), 3500);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to update ticket status.');
    }
  };

  // Debounced search query to prevent excessive UI re-rendering
  const debouncedSearchQuery = useDebounce(searchQuery, 300);

  // Filtered tickets
  const filteredTickets = tickets.filter((t) => {
    // Tab filter
    if (activeTab === 'new' && t.status !== 'NEW – AWAITING PHARMACY RESPONSE' && t.status !== 'NEW') return false;
    if (activeTab === 'quoted' && t.status !== 'QUOTATION SENT' && t.status !== 'CUSTOMER REVIEW') return false;
    if (activeTab === 'accepted' && t.status !== 'ACCEPTED' && t.status !== 'PAYMENT PENDING') return false;
    if (activeTab === 'processing' && t.status !== 'PAID' && t.status !== 'PROCESSING' && t.status !== 'READY FOR COLLECTION' && t.status !== 'OUT FOR DELIVERY') return false;
    if (activeTab === 'completed' && t.status !== 'COMPLETED') return false;
    if (activeTab === 'clarification' && t.status !== 'NEEDS CLARIFICATION') return false;
    if (activeTab === 'rejected' && t.status !== 'REJECTED' && t.status !== 'DECLINED' && t.status !== 'CANCELLED') return false;

    // Search query using debounced value
    if (debouncedSearchQuery.trim()) {
      const q = debouncedSearchQuery.toLowerCase();
      const matchId = t.id.toLowerCase().includes(q);
      const matchCustomer = t.customer_name.toLowerCase().includes(q);
      const matchPhone = t.customer_phone.toLowerCase().includes(q);
      const matchPharmacy = t.pharmacy_name.toLowerCase().includes(q);
      const matchNotes = (t.customer_notes || '').toLowerCase().includes(q);
      if (!matchId && !matchCustomer && !matchPhone && !matchPharmacy && !matchNotes) return false;
    }

    return true;
  });

  const newUnreadTickets = tickets.filter((t) => !t.opened_by_pharmacy || t.status === 'NEW – AWAITING PHARMACY RESPONSE' || t.status === 'NEW');

  const getStatusBadge = (status: PrescriptionTicketStatus) => {
    switch (status) {
      case 'NEW – AWAITING PHARMACY RESPONSE':
      case 'NEW':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-500 text-white animate-pulse shadow-xs">
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
            NEW TICKET
          </span>
        );
      case 'VIEWED':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">Viewed</span>;
      case 'QUOTATION IN PROGRESS':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-800 border border-blue-200">Quote Draft</span>;
      case 'QUOTATION SENT':
      case 'CUSTOMER REVIEW':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-50 text-sky-800 border border-sky-300">Quotation Sent</span>;
      case 'ACCEPTED':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-300 font-bold">Quote Accepted</span>;
      case 'PAYMENT PENDING':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-900 border border-amber-300">Payment Pending</span>;
      case 'PAID':
      case 'PROCESSING':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200">Processing Rx</span>;
      case 'READY FOR COLLECTION':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-teal-50 text-teal-800 border border-teal-300">Ready for Collection</span>;
      case 'OUT FOR DELIVERY':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-50 text-purple-800 border border-purple-300">Out for Delivery</span>;
      case 'COMPLETED':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-900 border border-emerald-400">Completed</span>;
      case 'NEEDS CLARIFICATION':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500 text-white">Needs Clarification</span>;
      case 'REJECTED':
      case 'DECLINED':
      case 'CANCELLED':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200">{status}</span>;
      default:
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">{status}</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. TOP PROMINENT "NEW TICKET" ALERT BANNER */}
      {newUnreadTickets.length > 0 && (
        <div className="bg-gradient-to-r from-red-600 via-rose-600 to-red-700 rounded-2xl p-4 sm:p-5 text-white shadow-xl shadow-red-950/20 border border-red-500 animate-in fade-in slide-in-from-top-2 duration-300 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              <AlertCircle className="w-6 h-6 text-white animate-bounce" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-white text-red-700 font-extrabold text-[11px] uppercase tracking-wider shadow-xs">
                  NEW TICKET ALERT
                </span>
                <span className="text-xs text-red-100">
                  {newUnreadTickets.length} Outstanding Prescription {newUnreadTickets.length === 1 ? 'Ticket' : 'Tickets'} Awaiting Action
                </span>
              </div>
              <p className="text-xs text-red-50 mt-1">
                Patients have submitted digital prescriptions requiring pharmacist verification and itemised quotations.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveTab('new');
              if (newUnreadTickets[0]) {
                handleOpenTicket(newUnreadTickets[0]);
              }
            }}
            className="px-4 py-2 bg-white hover:bg-red-50 text-red-700 font-bold rounded-xl text-xs transition-colors shadow-md cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
          >
            <span>Review Newest Ticket ({newUnreadTickets[0]?.id})</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Status & Feedback messages */}
      {statusMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-xs flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}
      {errorMessage && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-900 rounded-xl text-xs flex items-center gap-2 animate-in fade-in">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* 2. HEADER & TOOLBAR */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <FileText className="w-5 h-5 text-emerald-600" />
                <span>Prescription Tickets &amp; Quotation Management</span>
              </h2>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                {tickets.length} Total
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Verify uploaded scripts, prepare structured itemised quotations, calculate dynamic delivery fees &amp; process patient orders.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Super Admin Pharmacy Filter */}
            {isSuperAdmin && allPharmacies.length > 0 && (
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs">
                <Building2 className="w-3.5 h-3.5 text-slate-400" />
                <select
                  value={selectedPharmacyFilter}
                  onChange={(e) => setSelectedPharmacyFilter(e.target.value)}
                  className="bg-transparent text-slate-800 text-xs font-medium focus:outline-none cursor-pointer"
                >
                  <option value="all">All Registered Pharmacies ({allPharmacies.length})</option>
                  {allPharmacies.map((ph) => (
                    <option key={ph.id} value={ph.id}>
                      {ph.name} ({ph.county || 'Nairobi'})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {onNavigateToSettings && (
              <button
                type="button"
                onClick={onNavigateToSettings}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Truck className="w-3.5 h-3.5 text-slate-500" />
                <span>Delivery Pricing Settings</span>
              </button>
            )}

            <button
              type="button"
              onClick={loadTickets}
              className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              title="Refresh tickets"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Tab Filters */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
          {[
            { id: 'all', label: 'All Tickets', count: tickets.length },
            { id: 'new', label: 'New / Awaiting Response', count: newUnreadTickets.length, alert: newUnreadTickets.length > 0 },
            { id: 'quoted', label: 'Quotation Sent', count: tickets.filter((t) => t.status === 'QUOTATION SENT' || t.status === 'CUSTOMER REVIEW').length },
            { id: 'accepted', label: 'Accepted / Pending Pay', count: tickets.filter((t) => t.status === 'ACCEPTED' || t.status === 'PAYMENT PENDING').length },
            { id: 'processing', label: 'Processing & In Transit', count: tickets.filter((t) => ['PAID', 'PROCESSING', 'READY FOR COLLECTION', 'OUT FOR DELIVERY'].includes(t.status)).length },
            { id: 'completed', label: 'Completed', count: tickets.filter((t) => t.status === 'COMPLETED').length },
            { id: 'clarification', label: 'Clarifications', count: tickets.filter((t) => t.status === 'NEEDS CLARIFICATION').length },
            { id: 'rejected', label: 'Rejected / Declined', count: tickets.filter((t) => ['REJECTED', 'DECLINED', 'CANCELLED'].includes(t.status)).length },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === tab.id
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-600'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                  tab.alert
                    ? 'bg-red-500 text-white'
                    : activeTab === tab.id
                    ? 'bg-slate-800 text-slate-200'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by ticket ID, patient name, contact number, or medication notes..."
            className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-slate-900 text-slate-800"
          />
        </div>
      </div>

      {/* 3. TICKETS LIST / TABLE */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {loading && tickets.length === 0 ? (
          <div className="p-4">
            <SkeletonTable rows={5} columns={8} />
          </div>
        ) : filteredTickets.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-400 space-y-2">
            <FileText className="w-8 h-8 mx-auto text-slate-300" />
            <p className="font-semibold text-slate-700">No prescription tickets found in this view</p>
            <p className="text-[11px] text-slate-400">
              When patients upload scripts and select this pharmacy premise, new tickets will appear here instantly.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Ticket Reference</th>
                  <th className="py-3 px-4">Customer Details</th>
                  <th className="py-3 px-4">Fulfilment Type</th>
                  <th className="py-3 px-4">Selected Pharmacy</th>
                  <th className="py-3 px-4">Submission Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Quotation (KES)</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTickets.map((t) => {
                  const isNewUnread = !t.opened_by_pharmacy || t.status === 'NEW – AWAITING PHARMACY RESPONSE' || t.status === 'NEW';
                  return (
                    <tr
                      key={t.id}
                      onClick={() => handleOpenTicket(t)}
                      className={`hover:bg-slate-50/80 transition-colors cursor-pointer ${
                        isNewUnread ? 'bg-red-50/30 font-medium' : ''
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          {isNewUnread && <span className="w-2 h-2 rounded-full bg-red-600 shrink-0" />}
                          <div>
                            <span className="font-mono font-bold text-slate-900">{t.id}</span>
                            {t.file_type === 'pdf' ? (
                              <span className="ml-1.5 text-[9px] font-bold px-1.5 py-0.2 rounded bg-rose-100 text-rose-800">PDF</span>
                            ) : (
                              <span className="ml-1.5 text-[9px] font-bold px-1.5 py-0.2 rounded bg-sky-100 text-sky-800">IMG</span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div>
                          <div className="font-bold text-slate-900">{t.customer_name}</div>
                          <div className="text-[11px] text-slate-500 font-mono">{t.customer_phone}</div>
                          {t.dependant_name && (
                            <div className="text-[10px] text-purple-700 font-semibold">For: {t.dependant_name}</div>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          {t.delivery_type === 'collection' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[11px]">
                              <Building2 className="w-3 h-3 text-slate-500" />
                              Pharmacy Pickup
                            </span>
                          ) : (
                            <div>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 text-blue-800 font-semibold text-[11px]">
                                <Truck className="w-3 h-3 text-blue-600" />
                                Courier Delivery
                              </span>
                              {t.distance_km && (
                                <div className="text-[10px] text-slate-400 font-mono mt-0.5">~{t.distance_km} km away</div>
                              )}
                            </div>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <span className="font-medium text-slate-800">{t.pharmacy_name}</span>
                      </td>

                      <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">
                        {new Date(t.submission_date).toLocaleString('en-KE', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>

                      <td className="py-3 px-4">{getStatusBadge(t.status)}</td>

                      <td className="py-3 px-4 font-mono">
                        {t.quotation ? (
                          <span className="font-bold text-emerald-700">
                            KES {t.quotation.grand_total_kes.toLocaleString()}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">Not Quoted</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenTicket(t);
                          }}
                          className="px-3 py-1 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg text-xs transition-colors cursor-pointer"
                        >
                          {t.quotation ? 'View / Manage' : 'Review & Quote'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 4. TICKET DETAIL & WORKSPACE MODAL */}
      {selectedTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200 my-auto">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center font-mono font-bold text-sm shrink-0">
                  Rx
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900 font-mono">Ticket #{selectedTicket.id}</h3>
                    {getStatusBadge(selectedTicket.status)}
                  </div>
                  <p className="text-xs text-slate-500">
                    Assigned to: <strong className="text-slate-800">{selectedTicket.pharmacy_name}</strong> • Submitted:{' '}
                    {new Date(selectedTicket.submission_date).toLocaleString()}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowRejectModal(true)}
                  className="px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors cursor-pointer border border-rose-200"
                >
                  Reject Ticket
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedTicket(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Content - Two Columns */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* LEFT COLUMN: Customer Info & Prescription Attachment (5 cols) */}
              <div className="lg:col-span-5 space-y-4">
                {/* Customer Info Card */}
                <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <span className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-emerald-600" />
                      Patient Information
                    </span>
                    <span className="text-[10px] font-mono bg-slate-200 px-2 py-0.5 rounded text-slate-700">
                      ID: {selectedTicket.customer_id}
                    </span>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Full Name:</span>
                      <span className="font-bold text-slate-900">{selectedTicket.customer_name}</span>
                    </div>
                    {selectedTicket.dependant_name && (
                      <div className="flex justify-between">
                        <span className="text-slate-500">Beneficiary:</span>
                        <span className="font-semibold text-purple-700">{selectedTicket.dependant_name}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-slate-500">Phone Contact:</span>
                      <span className="font-mono text-slate-800">{selectedTicket.customer_phone}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Email:</span>
                      <span className="text-slate-800">{selectedTicket.customer_email}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Fulfilment Preference:</span>
                      <span className="font-bold text-blue-700">
                        {selectedTicket.delivery_type === 'collection' ? 'Pharmacy Collection (Pickup)' : 'Doorstep Delivery'}
                      </span>
                    </div>
                    {selectedTicket.delivery_type === 'delivery' && (
                      <div className="pt-1.5 border-t border-slate-200/80">
                        <div className="text-slate-500 mb-0.5 flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-red-500" />
                          <span>Delivery Address:</span>
                        </div>
                        <div className="font-medium text-slate-800 bg-white p-2 rounded-lg border border-slate-200 text-[11px]">
                          {selectedTicket.delivery_address || 'Customer Registered Location'}
                          {selectedTicket.distance_km && (
                            <div className="text-[10px] text-blue-700 font-mono mt-0.5">
                              Estimated road distance: ~{selectedTicket.distance_km} km
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                    {selectedTicket.customer_notes && (
                      <div className="pt-1.5 border-t border-slate-200/80">
                        <div className="text-slate-500 mb-0.5">Customer Instructions:</div>
                        <div className="p-2 bg-amber-50/70 border border-amber-200 rounded-lg text-slate-800 text-[11px]">
                          {selectedTicket.customer_notes}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Prescription Attachment Previewer */}
                <div className="bg-slate-900 rounded-xl p-4 text-white space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                      <FileText className="w-3.5 h-3.5 text-red-400" />
                      <span>Prescription Attachment</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setZoomLevel((z) => Math.min(2.5, z + 0.25))}
                        className="p-1 hover:bg-slate-800 rounded text-slate-300 cursor-pointer"
                        title="Zoom In"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setZoomLevel((z) => Math.max(0.75, z - 0.25))}
                        className="p-1 hover:bg-slate-800 rounded text-slate-300 cursor-pointer"
                        title="Zoom Out"
                      >
                        <ZoomOut className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRotation((r) => (r + 90) % 360)}
                        className="p-1 hover:bg-slate-800 rounded text-slate-300 cursor-pointer"
                        title="Rotate"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsLightboxOpen(true)}
                        className="p-1 hover:bg-slate-800 rounded text-slate-300 cursor-pointer"
                        title="Full Screen View"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Attachment View Area */}
                  <div className="relative bg-black rounded-lg overflow-hidden min-h-[220px] max-h-[340px] flex items-center justify-center border border-slate-800">
                    {selectedTicket.file_type === 'pdf' ? (
                      <div className="p-6 text-center space-y-2">
                        <FileText className="w-12 h-12 text-rose-500 mx-auto" />
                        <div className="text-xs font-semibold text-slate-200">{selectedTicket.file_name}</div>
                        <p className="text-[10px] text-slate-400">PDF Document Upload</p>
                        <a
                          href={selectedTicket.file_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download / Open PDF</span>
                        </a>
                      </div>
                    ) : (
                      <div className="overflow-auto max-h-[320px] w-full flex items-center justify-center p-2">
                        <img
                          src={selectedTicket.file_url}
                          alt="Prescription Document"
                          style={{
                            transform: `scale(${zoomLevel}) rotate(${rotation}deg)`,
                            transition: 'transform 0.2s ease',
                          }}
                          className="max-h-[300px] w-auto object-contain rounded cursor-pointer"
                          onClick={() => setIsLightboxOpen(true)}
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                    <span>{selectedTicket.file_name}</span>
                    <a
                      href={selectedTicket.file_url}
                      download={selectedTicket.file_name}
                      className="text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>Download File</span>
                    </a>
                  </div>
                </div>

                {/* Clarification Thread Panel */}
                <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <span className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                      Clarification Communication Thread
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {selectedTicket.clarification_thread?.length || 0} messages
                    </span>
                  </div>

                  <div className="space-y-2 max-h-[140px] overflow-y-auto pr-1">
                    {selectedTicket.clarification_thread?.length > 0 ? (
                      selectedTicket.clarification_thread.map((msg) => (
                        <div
                          key={msg.id}
                          className={`p-2.5 rounded-lg text-xs ${
                            msg.sender_role === 'customer'
                              ? 'bg-blue-50 border border-blue-200 text-blue-950'
                              : 'bg-white border border-slate-200 text-slate-800'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500 mb-1">
                            <span>{msg.sender_name} ({msg.sender_role.toUpperCase()})</span>
                            <span className="font-mono">{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                          <p className="leading-relaxed">{msg.message}</p>
                        </div>
                      ))
                    ) : (
                      <div className="text-[11px] text-slate-400 italic text-center py-2">
                        No clarification messages exchanged yet.
                      </div>
                    )}
                  </div>

                  {/* Add Clarification message */}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={clarificationText}
                      onChange={(e) => setClarificationText(e.target.value)}
                      placeholder="Ask patient clarification (e.g. tablet strength preference)..."
                      className="flex-1 px-3 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-slate-900 text-slate-800"
                    />
                    <button
                      type="button"
                      disabled={isSendingClarification || !clarificationText.trim()}
                      onClick={handleSendClarification}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN: Itemised Quotation Builder & Status Actions (7 cols) */}
              <div className="lg:col-span-7 space-y-4">
                {/* Quotation Header & Status Notice */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900 text-white p-4 rounded-xl">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-bold text-sm">Itemised Medicine Quotation</h4>
                      {selectedTicket.quotation?.is_locked && (
                        <span className="px-2 py-0.5 rounded bg-emerald-500 text-white text-[10px] font-bold flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5" />
                          LOCKED
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      Enter each scripted medicine, strength, dosage form and unit price. Calculations are automatic.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddItem}
                    disabled={selectedTicket.quotation?.is_locked}
                    className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white font-bold rounded-lg text-xs transition-colors cursor-pointer flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>

                {/* 7-COLUMN ITEMISED QUOTATION TABLE */}
                <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-100 text-slate-700 font-bold text-[10px] uppercase tracking-wider border-b border-slate-200">
                          <th className="py-2.5 px-2.5 text-center w-8">#</th>
                          <th className="py-2.5 px-3 min-w-[160px]">Medicine Name</th>
                          <th className="py-2.5 px-2 w-24">Strength</th>
                          <th className="py-2.5 px-2 w-24">Dosage Form</th>
                          <th className="py-2.5 px-2 w-16 text-center">Qty</th>
                          <th className="py-2.5 px-2 w-20 text-right">Unit Price</th>
                          <th className="py-2.5 px-3 w-24 text-right">Total (KES)</th>
                          <th className="py-2.5 px-2 w-8 text-center"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {quotationItems.map((item, idx) => (
                          <React.Fragment key={idx}>
                            <tr>
                              <td className="py-2 px-2 text-center text-slate-400 font-mono text-[11px]">
                                {idx + 1}
                              </td>

                              <td className="py-2 px-3">
                                <input
                                  type="text"
                                  disabled={selectedTicket.quotation?.is_locked}
                                  value={item.medicine_name}
                                  onChange={(e) => handleItemChange(idx, 'medicine_name', e.target.value)}
                                  placeholder="e.g. Amoxicillin / Clavulanate"
                                  className="w-full px-2 py-1 border border-slate-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-slate-800 text-slate-900 font-medium disabled:bg-slate-50"
                                />
                              </td>

                              <td className="py-2 px-2">
                                <input
                                  type="text"
                                  disabled={selectedTicket.quotation?.is_locked}
                                  value={item.strength}
                                  onChange={(e) => handleItemChange(idx, 'strength', e.target.value)}
                                  placeholder="e.g. 625mg"
                                  className="w-full px-2 py-1 border border-slate-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-slate-800 text-slate-800 font-mono text-[11px] disabled:bg-slate-50"
                                />
                              </td>

                              <td className="py-2 px-2">
                                <select
                                  disabled={selectedTicket.quotation?.is_locked}
                                  value={item.dosage_form}
                                  onChange={(e) => handleItemChange(idx, 'dosage_form', e.target.value)}
                                  className="w-full px-1.5 py-1 border border-slate-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-slate-800 text-slate-800 bg-white disabled:bg-slate-50"
                                >
                                  <option value="Tablet">Tablet</option>
                                  <option value="Capsule">Capsule</option>
                                  <option value="Syrup">Syrup</option>
                                  <option value="Suspension">Suspension</option>
                                  <option value="Injection">Injection</option>
                                  <option value="Inhaler">Inhaler</option>
                                  <option value="Drops">Drops</option>
                                  <option value="Cream">Cream / Ointment</option>
                                  <option value="Sachet">Sachet</option>
                                </select>
                              </td>

                              <td className="py-2 px-2 text-center">
                                <input
                                  type="number"
                                  min={1}
                                  disabled={selectedTicket.quotation?.is_locked}
                                  value={item.quantity}
                                  onChange={(e) => handleItemChange(idx, 'quantity', e.target.value)}
                                  className="w-14 px-1.5 py-1 text-center border border-slate-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-slate-800 text-slate-900 font-mono disabled:bg-slate-50"
                                />
                              </td>

                              <td className="py-2 px-2 text-right">
                                <input
                                  type="number"
                                  min={0}
                                  disabled={selectedTicket.quotation?.is_locked}
                                  value={item.unit_price_kes}
                                  onChange={(e) => handleItemChange(idx, 'unit_price_kes', e.target.value)}
                                  className="w-20 px-1.5 py-1 text-right border border-slate-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-slate-800 text-slate-900 font-mono disabled:bg-slate-50"
                                />
                              </td>

                              <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                                {item.total_kes.toLocaleString()}
                              </td>

                              <td className="py-2 px-2 text-center">
                                <button
                                  type="button"
                                  disabled={selectedTicket.quotation?.is_locked || quotationItems.length <= 1}
                                  onClick={() => handleRemoveItem(idx)}
                                  className="text-slate-300 hover:text-rose-600 disabled:opacity-30 cursor-pointer p-0.5"
                                  title="Remove Item"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>

                            {/* Secondary Row: Availability & Alternative notes */}
                            <tr className="bg-slate-50/50 text-[11px] border-b border-slate-100">
                              <td colSpan={2} className="py-1 px-3">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[10px] text-slate-500">Availability:</span>
                                  <select
                                    disabled={selectedTicket.quotation?.is_locked}
                                    value={item.availability}
                                    onChange={(e) => handleItemChange(idx, 'availability', e.target.value)}
                                    className="bg-transparent font-semibold text-[10px] text-slate-700 focus:outline-none"
                                  >
                                    <option value="available">✓ In Stock</option>
                                    <option value="partially_available">⚠️ Partially Available</option>
                                    <option value="out_of_stock">✕ Out of Stock</option>
                                    <option value="alternative_suggested">🔄 Clinically Alternative</option>
                                  </select>
                                </div>
                              </td>

                              <td colSpan={6} className="py-1 px-3">
                                {item.availability === 'alternative_suggested' && (
                                  <div className="flex items-center gap-2">
                                    <span className="text-purple-700 font-bold text-[10px]">Alternative Rationale:</span>
                                    <input
                                      type="text"
                                      disabled={selectedTicket.quotation?.is_locked}
                                      value={item.alternative_reason || ''}
                                      onChange={(e) => handleItemChange(idx, 'alternative_reason', e.target.value)}
                                      placeholder="Explain bioequivalent substitute &amp; reason for substitution..."
                                      className="flex-1 px-2 py-0.5 bg-white border border-purple-200 rounded text-[10px] text-purple-900"
                                    />
                                  </div>
                                )}
                              </td>
                            </tr>
                          </React.Fragment>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Comments Box */}
                  <div className="p-3 bg-slate-50 border-t border-slate-200">
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Pharmacist Clinical Comments &amp; Patient Instructions:
                    </label>
                    <textarea
                      rows={2}
                      disabled={selectedTicket.quotation?.is_locked}
                      value={quotationComments}
                      onChange={(e) => setQuotationComments(e.target.value)}
                      placeholder="e.g. Take with food. Dosage verified by Clinical Pharmacist. Valid for 7 days."
                      className="w-full p-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-slate-800 text-slate-800 bg-white disabled:bg-slate-100"
                    />
                  </div>

                  {/* QUOTATION SUMMARY TOTALS (Requirement 4 Table) */}
                  <div className="p-4 bg-slate-900 text-white space-y-2 border-t border-slate-800">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                      Quotation Financial Summary
                    </div>

                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-300">Medicine Subtotal:</span>
                      <span className="font-mono font-bold text-slate-100">
                        KES {medicineSubtotal.toLocaleString()}
                      </span>
                    </div>

                    <div className="flex justify-between items-center text-xs">
                      <div className="flex items-center gap-2">
                        <span className="text-slate-300">Delivery Fee:</span>
                        {selectedTicket.delivery_type === 'collection' ? (
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-800 text-emerald-400 font-bold">
                            Pharmacy Pickup (0 KES)
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400 font-mono">
                            (~{selectedTicket.distance_km || 4.2} km distance)
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-slate-100">
                          KES {deliveryFee.toLocaleString()}
                        </span>
                      </div>
                    </div>

                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-400">AfyaConnect Service Fee:</span>
                      <span className="font-mono text-slate-400">KES {serviceFee}</span>
                    </div>

                    <div className="pt-2 border-t border-slate-800 flex justify-between items-center text-sm font-extrabold">
                      <span className="text-emerald-400">Grand Total Payable:</span>
                      <span className="text-lg font-mono text-emerald-400">
                        KES {grandTotal.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Quotation Submission Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <div className="text-xs text-slate-500">
                    {selectedTicket.quotation?.status === 'accepted' ? (
                      <span className="text-emerald-700 font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-4 h-4" />
                        Quotation accepted by customer. Ready for payment/fulfillment.
                      </span>
                    ) : selectedTicket.quotation?.status === 'submitted' ? (
                      <span className="text-sky-700 font-semibold flex items-center gap-1">
                        <Clock className="w-4 h-4" />
                        Quotation sent on {new Date(selectedTicket.quotation.quoted_at).toLocaleTimeString()}. Awaiting customer review.
                      </span>
                    ) : (
                      <span>Unsubmitted draft</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isSubmittingQuote || selectedTicket.quotation?.is_locked}
                      onClick={() => handleSaveQuotation(true)}
                      className="px-3.5 py-2 border border-slate-300 hover:bg-slate-100 disabled:opacity-50 text-slate-700 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                    >
                      Save as Draft
                    </button>
                    <button
                      type="button"
                      disabled={isSubmittingQuote || selectedTicket.quotation?.is_locked}
                      onClick={() => handleSaveQuotation(false)}
                      className="px-4 py-2 bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 disabled:opacity-50 text-white font-bold rounded-xl text-xs transition-all shadow-md shadow-red-950/20 cursor-pointer flex items-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Submit Quotation to Customer →</span>
                    </button>
                  </div>
                </div>

                {/* TICKET STATUS LIFECYCLE PROGRESSION BAR (Section 7) */}
                <div className="mt-4 p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      Ticket Lifecycle Progression
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Current: <strong>{selectedTicket.status}</strong>
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {['PAID', 'PROCESSING', 'READY FOR COLLECTION', 'OUT FOR DELIVERY', 'COMPLETED'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => handleStatusProgression(st, `Progressed to ${st} via Pharmacist Action Bar`)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          selectedTicket.status === st
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        Mark as {st.replace('_', ' ')}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Audit Trail Timeline */}
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                  <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3 text-slate-400" />
                    <span>Audit Trail Log ({selectedTicket.audit_trail?.length || 0} transitions)</span>
                  </div>
                  <div className="space-y-1.5 max-h-[110px] overflow-y-auto pr-1 text-[11px]">
                    {selectedTicket.audit_trail?.map((entry, idx) => (
                      <div key={idx} className="flex items-start justify-between gap-2 text-slate-600 border-b border-slate-200/50 pb-1">
                        <div>
                          <span className="font-semibold text-slate-900">{entry.new_status}</span>
                          <span className="text-slate-400"> • </span>
                          <span className="text-slate-700">{entry.comments || 'Status update'}</span>
                          <span className="text-[10px] text-slate-400"> (by {entry.user_name})</span>
                        </div>
                        <span className="font-mono text-[10px] text-slate-400 shrink-0">
                          {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. LIGHTBOX FULL SCREEN PREVIEW */}
      {isLightboxOpen && selectedTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 p-4">
          <button
            type="button"
            onClick={() => setIsLightboxOpen(false)}
            className="absolute top-4 right-4 p-2 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full cursor-pointer"
          >
            <X className="w-6 h-6" />
          </button>
          <div className="max-w-4xl max-h-[85vh] overflow-auto flex items-center justify-center">
            {selectedTicket.file_type === 'pdf' ? (
              <div className="text-white text-center p-8">
                <FileText className="w-16 h-16 text-rose-500 mx-auto mb-3" />
                <p className="text-sm font-semibold">{selectedTicket.file_name}</p>
                <a
                  href={selectedTicket.file_url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-rose-600 text-white rounded-xl text-xs font-bold"
                >
                  <Download className="w-4 h-4" />
                  <span>Download PDF Document</span>
                </a>
              </div>
            ) : (
              <img
                src={selectedTicket.file_url}
                alt="Full Prescription View"
                style={{ transform: `scale(${zoomLevel}) rotate(${rotation}deg)` }}
                className="max-h-[80vh] w-auto object-contain rounded-lg"
              />
            )}
          </div>
        </div>
      )}

      {/* 6. REJECTION MODAL */}
      {showRejectModal && selectedTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95">
            <div className="flex items-center gap-2.5 text-rose-600 font-bold text-base">
              <XCircle className="w-5 h-5 shrink-0" />
              <span>Reject Prescription Ticket #{selectedTicket.id}</span>
            </div>
            <p className="text-xs text-slate-600">
              In compliance with Kenya Pharmacy &amp; Poisons Board rules, a mandatory justification must be documented when declining a prescription ticket.
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Mandatory Rejection Reason <span className="text-rose-600">*</span>
              </label>
              <textarea
                rows={3}
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="e.g. Unreadable handwriting, expired script, controlled substance requiring physical triaged appointment, or item completely discontinued."
                className="w-full p-2.5 border border-slate-300 rounded-xl text-xs focus:ring-1 focus:ring-rose-500 focus:outline-none text-slate-800"
                required
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowRejectModal(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isRejecting || !rejectionReason.trim()}
                onClick={handleRejectTicket}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <span>{isRejecting ? 'Rejecting...' : 'Confirm Rejection'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
