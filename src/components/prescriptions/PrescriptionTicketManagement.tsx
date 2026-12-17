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
  PauseCircle,
} from 'lucide-react';
import {
  PrescriptionTicket,
  PrescriptionTicketItem,
  PrescriptionTicketStatus,
  PharmacyTenant,
  UserSession,
  CustomerOrder,
} from '../../types';
import { api } from '../../services/api';
import { isTestModeAllowed } from '../../services/supabaseClient';
import { useDebounce } from '../../hooks/useDebounce';
import { SkeletonTable } from '../common/SkeletonLoader';
import { PartnerDocumentQrVerifierCard } from '../clinical/ClinicalDocumentQrBadge';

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
  const [customerOrders, setCustomerOrders] = useState<CustomerOrder[]>([]);
  const [verifyingManualPaymentId, setVerifyingManualPaymentId] = useState<string | null>(null);
  const [manualMpesaCodes, setManualMpesaCodes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedTicket, setSelectedTicket] = useState<PrescriptionTicket | null>(null);
  const [activeTab, setActiveTab] = useState<'active' | 'all' | 'new' | 'quoted' | 'clarification' | 'paid' | 'dispatch' | 'pickup' | 'completed' | 'rejected'>(() => {
    return (initialStatusFilter || sessionStorage.getItem('afya_selected_ticket_tab') || 'active') as any;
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

  // Quotation editing form & submission state machine (Issue 1)
  const [quotationItems, setQuotationItems] = useState<PrescriptionTicketItem[]>([]);
  const [quotationComments, setQuotationComments] = useState<string>('');
  const [deliveryFeeOverride, setDeliveryFeeOverride] = useState<string>('');
  const [isSubmittingQuote, setIsSubmittingQuote] = useState<boolean>(false);
  const [isRevisionMode, setIsRevisionMode] = useState<boolean>(false);
  const [quoteIdempotencyKey, setQuoteIdempotencyKey] = useState<string>(
    () => `q-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
  const [quoteSubmittedBanner, setQuoteSubmittedBanner] = useState<string | null>(null);

  // Administrative Exception Completion modal (Issue 2)
  const [showExceptionModal, setShowExceptionModal] = useState<boolean>(false);
  const [exceptionReason, setExceptionReason] = useState<string>('');
  const [isCompletingException, setIsCompletingException] = useState<boolean>(false);

  // Clarification state
  const [clarificationText, setClarificationText] = useState<string>('');
  const [isSendingClarification, setIsSendingClarification] = useState<boolean>(false);

  // Rejection modal
  const [showRejectModal, setShowRejectModal] = useState<boolean>(false);
  const [rejectionReason, setRejectionReason] = useState<string>('');
  const [isRejecting, setIsRejecting] = useState<boolean>(false);

  // Hold modal & clarification resolution
  const [showHoldModal, setShowHoldModal] = useState<boolean>(false);
  const [holdReason, setHoldReason] = useState<string>('');
  const [isHolding, setIsHolding] = useState<boolean>(false);
  const [isResolvingClarification, setIsResolvingClarification] = useState<boolean>(false);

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

  // Rider Dispatch OTP Generate & Validate modal state
  const [showDispatchOtpModal, setShowDispatchOtpModal] = useState<boolean>(false);
  const [enteredDispatchOtp, setEnteredDispatchOtp] = useState<string>('');
  const [isGeneratingOtp, setIsGeneratingOtp] = useState<boolean>(false);
  const [isValidatingDispatchOtp, setIsValidatingDispatchOtp] = useState<boolean>(false);

  const closeTicketModal = () => {
    setSelectedTicket(null);
    setIsLightboxOpen(false);
    setShowRejectModal(false);
    setShowHoldModal(false);
    setShowPackModal(false);
    setShowCourierModal(false);
    setShowPickupValidationModal(false);
    setShowDispatchOtpModal(false);
    setShowExceptionModal(false);
    setIsRevisionMode(false);
    setQuoteSubmittedBanner(null);
    setErrorMessage(null);
    sessionStorage.removeItem('afya_selected_ticket_id');
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('ticketId')) {
        url.searchParams.delete('ticketId');
        window.history.replaceState({}, '', url.toString());
      }
    } catch {
      // ignore URL update failures
    }
  };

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

  // Persist or clear selectedTicket in session storage & browser URL
  useEffect(() => {
    if (selectedTicket?.id) {
      sessionStorage.setItem('afya_selected_ticket_id', selectedTicket.id);
    } else {
      sessionStorage.removeItem('afya_selected_ticket_id');
    }
  }, [selectedTicket?.id]);

  // Handle browser Back navigation to close open ticket modal cleanly
  useEffect(() => {
    const onPopState = () => {
      if (selectedTicket) {
        closeTicketModal();
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [selectedTicket]);

  useEffect(() => {
    loadTickets(false);
    const pollId = setInterval(() => loadTickets(true), 15000);
    const onFocus = () => loadTickets(true);
    const onTicketSelected = () => loadTickets(false);
    window.addEventListener('focus', onFocus);
    window.addEventListener('afya-selected-ticket-changed', onTicketSelected);
    return () => {
      clearInterval(pollId);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('afya-selected-ticket-changed', onTicketSelected);
    };
  }, [selectedPharmacyFilter, activePharmacy?.id, currentUser.pharmacy_id]);

  const loadTickets = async (silent: boolean = false) => {
    if (!silent) {
      setLoading(true);
      setErrorMessage(null);
    }
    try {
      const targetPharmacyId = isSuperAdmin
        ? (selectedPharmacyFilter === 'all' ? undefined : selectedPharmacyFilter)
        : (activePharmacy?.id || currentUser.pharmacy_id);

      const [res, ordersList] = await Promise.all([
        api.getPrescriptionTickets(targetPharmacyId),
        api.getCustomerOrders(undefined, targetPharmacyId).catch(() => [] as CustomerOrder[]),
      ]);
      setTickets(res.tickets);
      setCustomerOrders(ordersList || []);

      // Keep selected ticket in sync or restore from session on initial page refresh
      const storedTicketId = sessionStorage.getItem('afya_selected_ticket_id');
      if (selectedTicket) {
        const updated = res.tickets.find((t) => t.id === selectedTicket.id);
        if (updated) {
          setSelectedTicket(updated);
        }
      } else if (!silent && storedTicketId) {
        const found = res.tickets.find((t) => t.id === storedTicketId);
        if (found) {
          handleOpenTicket(found);
        } else {
          sessionStorage.removeItem('afya_selected_ticket_id');
        }
      }
    } catch (err: any) {
      if (!silent) {
        setErrorMessage('Unable to connect to AfyaConnect services. Please check your connection and try again.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const handleOpenTicket = async (ticket: PrescriptionTicket) => {
    setSelectedTicket(ticket);
    setZoomLevel(1);
    setRotation(0);
    setErrorMessage(null);
    setIsRevisionMode(false);
    setQuoteSubmittedBanner(null);
    setQuoteIdempotencyKey(`q-${ticket.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);

    // Initialize quotation form with existing items or blank starter row
    if (ticket.quotation?.items && ticket.quotation.items.length > 0) {
      setQuotationItems([...ticket.quotation.items]);
      setQuotationComments(ticket.quotation.comments || '');
      setDeliveryFeeOverride(ticket.quotation.delivery_fee_kes.toString());
    } else if (ticket.order_items && ticket.order_items.length > 0) {
      setQuotationItems(
        ticket.order_items.map((item, idx) => ({
          item_number: idx + 1,
          medicine_name: item.medicine_name,
          strength: item.strength || 'Standard',
          dosage_form: item.dosage_form || 'OTC Product',
          quantity: item.quantity,
          unit_price_kes: item.unit_price_kes,
          total_kes: item.total_kes,
          availability: 'available' as const,
        }))
      );
      setQuotationComments(ticket.customer_notes || '');
      setDeliveryFeeOverride(ticket.delivery_type === 'collection' ? '0' : '150');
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
        window.dispatchEvent(new Event('afya-notifications-updated'));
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
    if (!selectedTicket || isSubmittingQuote) return;
    // Validate that at least one item has a name
    const validItems = quotationItems.filter((i) => i.medicine_name.trim().length > 0);
    if (!isDraft && validItems.length === 0) {
      setErrorMessage('Please add at least one prescription medication with a valid name.');
      return;
    }

    setIsSubmittingQuote(true);
    setErrorMessage(null);
    setQuoteSubmittedBanner(null);
    try {
      const res = await api.submitPrescriptionQuotation(selectedTicket.id, {
        items: validItems.length > 0 ? validItems : quotationItems,
        comments: quotationComments,
        delivery_fee_override: selectedTicket.delivery_type === 'collection' ? 0 : Number(deliveryFeeOverride),
        is_draft: isDraft,
        is_revision: !isDraft && isRevisionMode,
        idempotency_key: isDraft ? undefined : quoteIdempotencyKey,
        user_id: currentUser.id,
        user_name: currentUser.name,
        user_role: currentUser.role,
      });

      setSelectedTicket(res.ticket);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
      window.dispatchEvent(new Event('afya-notifications-updated'));
      if (!isDraft) {
        setIsRevisionMode(false);
        const sentAt = res.ticket.quotation?.revised_at || res.ticket.quotation?.quoted_at || new Date().toISOString();
        const formattedTime = new Date(sentAt).toLocaleString('en-KE', {
          dateStyle: 'medium',
          timeStyle: 'short',
        });
        setQuoteSubmittedBanner(
          `Quotation #${res.ticket.quotation?.quotation_number || ''} confirmed & sent to ${res.ticket.customer_name} at ${formattedTime}.`
        );
        setStatusMessage('Itemised quotation officially dispatched to customer!');
      } else {
        setStatusMessage('Quotation draft saved successfully.');
      }
      setTimeout(() => setStatusMessage(null), 4000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to submit quotation. Please review and try again.');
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

  const handleResolveClarification = async () => {
    if (!selectedTicket) return;
    setIsResolvingClarification(true);
    setErrorMessage(null);
    try {
      const res = await api.resolveTicketClarification(selectedTicket.id, {
        notes: 'Pharmacist accepted patient clarification and resumed processing',
        user_id: currentUser.id,
        user_name: currentUser.name,
        user_role: isSuperAdmin ? 'admin' : 'pharmacist',
      });
      setSelectedTicket(res.ticket);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
      setStatusMessage(`Clarification resolved for Ticket #${res.ticket.id}. Status: ${res.ticket.status}`);
      setTimeout(() => setStatusMessage(null), 4000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to resolve clarification.');
    } finally {
      setIsResolvingClarification(false);
    }
  };

  const handleHoldTicket = async () => {
    if (!selectedTicket || !holdReason.trim()) {
      setErrorMessage('A reason for placing this prescription on hold is required.');
      return;
    }
    setIsHolding(true);
    setErrorMessage(null);
    try {
      const res = await api.holdPrescriptionTicket(selectedTicket.id, {
        reason: holdReason.trim(),
        user_id: currentUser.id,
        user_name: currentUser.name,
        user_role: isSuperAdmin ? 'admin' : 'pharmacist',
      });
      setSelectedTicket(res.ticket);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
      setShowHoldModal(false);
      setHoldReason('');
      setStatusMessage(`Ticket #${res.ticket.id} placed ON HOLD.`);
      setTimeout(() => setStatusMessage(null), 4000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to place ticket on hold.');
    } finally {
      setIsHolding(false);
    }
  };

  const handleStatusProgression = async (newStatus: string, comment: string) => {
    if (!selectedTicket) return;
    if (selectedTicket.status === 'COMPLETED') {
      setErrorMessage('Completed orders are permanently locked and cannot be edited.');
      return;
    }
    setErrorMessage(null);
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
      const msg = err.message || 'Failed to update ticket status.';
      setErrorMessage(msg);
      if (newStatus === 'COMPLETED' && ['admin', 'superadmin', 'centre_admin'].includes((currentUser.role || '').toLowerCase())) {
        setShowExceptionModal(true);
      }
    }
  };

  const handleConfirmExceptionComplete = async () => {
    if (!selectedTicket) return;
    if (!exceptionReason || exceptionReason.trim().length < 5) {
      setErrorMessage('Please enter a mandatory administrative audit reason (minimum 5 characters).');
      return;
    }
    setIsCompletingException(true);
    setErrorMessage(null);
    try {
      const res = await api.updatePrescriptionTicketStatus(selectedTicket.id, {
        status: 'COMPLETED',
        comments: `Administrative completion override: ${exceptionReason.trim()}`,
        authorized_exception: true,
        exception_reason: exceptionReason.trim(),
        user_id: currentUser.id,
        user_name: currentUser.name,
        user_role: currentUser.role,
      });
      setSelectedTicket(res.ticket);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
      setShowExceptionModal(false);
      setExceptionReason('');
      setStatusMessage(`Ticket #${res.ticket.id} marked as COMPLETED via audited admin exception.`);
      setTimeout(() => setStatusMessage(null), 4500);
    } catch (err: any) {
      setErrorMessage(err.message || 'Administrative completion exception failed.');
    } finally {
      setIsCompletingException(false);
    }
  };

  // Pharmacist action: Pack medication and seal consignment
  const handleConfirmPack = async () => {
    if (!selectedTicket) return;
    setIsPacking(true);
    setErrorMessage(null);
    try {
      const res = await api.packTicketMedication(selectedTicket.id, {
        notes: packNotes,
        user_name: currentUser.name,
        user_role: currentUser.role,
      });

      setSelectedTicket(res.ticket);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
      setShowPackModal(false);
      setPackNotes('');
      setStatusMessage(
        res.ticket.delivery_type === 'collection'
          ? 'Medications packed & safely sealed! Ready for customer counter pickup.'
          : 'Medications packed & safely sealed! You can now attach an express courier rider.'
      );
      setTimeout(() => setStatusMessage(null), 4000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to pack medication.');
    } finally {
      setIsPacking(false);
    }
  };

  // Courier Attachment workflow
  const handleOpenCourierModal = async () => {
    setShowCourierModal(true);
    setErrorMessage(null);
    try {
      const res = await api.getAvailableCouriers(selectedTicket?.pharmacy_id);
      if (res && res.couriers && res.couriers.length > 0) {
        setAvailableCouriers(res.couriers);
        setAvailableFleets(res.fleets || []);
        setSelectedCourierId(res.couriers[0].id);
      } else {
        setAvailableCouriers([]);
        setAvailableFleets(res?.fleets || []);
        setSelectedCourierId('');
      }
    } catch (err: any) {
      setAvailableCouriers([]);
      setSelectedCourierId('');
      setErrorMessage(err?.message || 'Unable to connect to AfyaConnect services. Please check your connection and try again.');
    }
  };

  const handleConfirmAttachCourier = async () => {
    if (!selectedTicket || !selectedCourierId) return;
    setIsAttachingCourier(true);
    setErrorMessage(null);
    try {
      const res = await api.attachTicketCourier(selectedTicket.id, {
        courier_id: selectedCourierId,
        comments: courierDispatchNotes,
        user_name: currentUser.name,
        user_role: currentUser.role,
      });

      setSelectedTicket(res.ticket);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
      setShowCourierModal(false);
      setCourierDispatchNotes('');
      setStatusMessage(`Courier rider assigned! Prescriptions dispatched for delivery to ${res.ticket.delivery_address || 'Customer'}.`);
      setTimeout(() => setStatusMessage(null), 4500);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to attach courier rider.');
    } finally {
      setIsAttachingCourier(false);
    }
  };

  const handleGenerateDispatchOtp = async () => {
    if (!selectedTicket) return;
    setIsGeneratingOtp(true);
    setErrorMessage(null);
    try {
      const res = await api.generateTicketDispatchOtp(selectedTicket.id, {
        user_name: currentUser.name,
        user_role: currentUser.role,
      });
      setSelectedTicket(res.ticket);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
      setStatusMessage(res.message);
      setTimeout(() => setStatusMessage(null), 5000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to generate Rider Dispatch OTP.');
    } finally {
      setIsGeneratingOtp(false);
    }
  };

  const handleConfirmValidateDispatchOtp = async () => {
    if (!selectedTicket || !enteredDispatchOtp.trim()) {
      setErrorMessage('Please enter the 4-digit Rider Dispatch OTP.');
      return;
    }
    setIsValidatingDispatchOtp(true);
    setErrorMessage(null);
    try {
      const res = await api.validateTicketDispatchOtp(selectedTicket.id, {
        pickup_code: enteredDispatchOtp.trim(),
        user_name: currentUser.name,
        user_role: currentUser.role,
      });
      setSelectedTicket(res.ticket);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
      setShowDispatchOtpModal(false);
      setEnteredDispatchOtp('');
      setStatusMessage(res.message);
      setTimeout(() => setStatusMessage(null), 5000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Invalid Rider Dispatch OTP.');
    } finally {
      setIsValidatingDispatchOtp(false);
    }
  };

  const handleGeneratePickupOtp = async () => {
    if (!selectedTicket) return;
    setIsGeneratingOtp(true);
    setErrorMessage(null);
    try {
      const res = await api.generateTicketPickupOtp(selectedTicket.id, {
        user_name: currentUser.name,
        user_role: currentUser.role,
      });
      setSelectedTicket(res.ticket);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
      setStatusMessage(res.message);
      setTimeout(() => setStatusMessage(null), 5000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to generate In-Store Pickup OTP.');
    } finally {
      setIsGeneratingOtp(false);
    }
  };

  // Self-Pickup Client Validation Framework (PPB GPP)
  const handleOpenPickupModal = () => {
    if (!selectedTicket) return;
    setEnteredPickupPin('');
    setCollectorNationalId(selectedTicket.pickup_id_document || '');
    setCollectorName(selectedTicket.customer_name || '');
    setGppPharmacistChecked(true);
    setPharmacistPickupNotes('');
    setShowPickupValidationModal(true);
    setErrorMessage(null);
  };

  const handleConfirmSelfPickupValidation = async () => {
    if (!selectedTicket) return;
    if (!enteredPickupPin.trim()) {
      setErrorMessage('Please enter the patient’s 6-digit pickup verification code.');
      return;
    }
    if (!collectorNationalId.trim() || collectorNationalId.trim().length < 4) {
      setErrorMessage('National ID or Passport number is legally mandatory under Kenya PPB Good Pharmacy Practice.');
      return;
    }
    if (!gppPharmacistChecked) {
      setErrorMessage('Please confirm physical inspection of client identification.');
      return;
    }

    setIsValidatingPickup(true);
    setErrorMessage(null);
    try {
      const res = await api.verifyTicketSelfPickup(selectedTicket.id, {
        pickup_code: enteredPickupPin.trim(),
        id_document_number: collectorNationalId.trim(),
        collector_name: collectorName.trim() || selectedTicket.customer_name,
        pharmacist_notes: pharmacistPickupNotes.trim(),
        user_name: currentUser.name,
        user_role: currentUser.role,
      });

      setSelectedTicket(res.ticket);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
      setShowPickupValidationModal(false);
      setStatusMessage('Self-pickup verified! Consignment handed over and ticket completed.');
      setTimeout(() => setStatusMessage(null), 4500);
    } catch (err: any) {
      setErrorMessage(err.message || 'Self-pickup validation failed.');
    } finally {
      setIsValidatingPickup(false);
    }
  };

  // Debounced search query to prevent excessive UI re-rendering
  const debouncedSearchQuery = useDebounce(searchQuery, 300);

  // Filtered tickets (Excludes terminal Completed/Rejected tickets from active queues; shows them in Completed/All/Rejected)
  const filteredTickets = tickets.filter((t) => {
    const isTerminalStatus = ['COMPLETED', 'REJECTED', 'DECLINED', 'CANCELLED', 'EXPIRED'].includes(t.status);

    // Tab filter
    if (activeTab === 'active') {
      if (isTerminalStatus) return false;
    } else if (activeTab === 'new') {
      const isNew = !t.opened_by_pharmacy || t.status === 'NEW – AWAITING PHARMACY RESPONSE' || t.status === 'NEW' || t.status === 'VIEWED';
      if (!isNew || isTerminalStatus) return false;
    } else if (activeTab === 'quoted') {
      const isQuoted = ['QUOTATION SENT', 'CUSTOMER REVIEW', 'ACCEPTED', 'PAYMENT PENDING'].includes(t.status);
      if (!isQuoted) return false;
    } else if (activeTab === 'clarification') {
      const isClar = ['NEEDS CLARIFICATION', 'CLARIFICATION REQUESTED', 'PATIENT RESPONDED – AWAITING PHARMACIST REVIEW', 'PATIENT RESPONDED', 'ON HOLD'].includes(t.status) || (!isTerminalStatus && (t.clarification_status === 'patient_responded' || t.clarification_status === 'clarification_requested'));
      if (!isClar) return false;
    } else if (activeTab === 'paid') {
      if (t.status !== 'PAID') return false;
    } else if (activeTab === 'dispatch') {
      if (!['PROCESSING', 'OUT FOR DELIVERY'].includes(t.status)) return false;
    } else if (activeTab === 'pickup') {
      if (t.status !== 'READY FOR COLLECTION') return false;
    } else if (activeTab === 'completed') {
      if (t.status !== 'COMPLETED') return false;
    } else if (activeTab === 'rejected') {
      if (!['REJECTED', 'DECLINED', 'CANCELLED', 'EXPIRED'].includes(t.status)) return false;
    }

    // Search query using debounced value
    if (debouncedSearchQuery.trim()) {
      const q = debouncedSearchQuery.toLowerCase();
      const matchId = t.id.toLowerCase().includes(q);
      const matchOrderId = (t.order_id || '').toLowerCase().includes(q);
      const matchCustomer = t.customer_name.toLowerCase().includes(q);
      const matchPhone = t.customer_phone.toLowerCase().includes(q);
      const matchPharmacy = t.pharmacy_name.toLowerCase().includes(q);
      const matchNotes = (t.customer_notes || '').toLowerCase().includes(q);
      if (!matchId && !matchOrderId && !matchCustomer && !matchPhone && !matchPharmacy && !matchNotes) return false;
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
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">Viewed (In Review)</span>;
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
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-600 text-white shadow-xs animate-pulse">
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
            PAID – READY TO PACK
          </span>
        );
      case 'PROCESSING':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200">Medication Packed</span>;
      case 'READY FOR COLLECTION':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-teal-600 text-white shadow-xs">Ready for Self-Pickup</span>;
      case 'OUT FOR DELIVERY':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-600 text-white shadow-xs">Out for Delivery</span>;
      case 'COMPLETED':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-900 border border-emerald-400">Completed</span>;
      case 'CLARIFICATION REQUESTED':
      case 'NEEDS CLARIFICATION':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500 text-white flex items-center gap-1"><HelpCircle className="w-3 h-3" />Awaiting Patient Reply</span>;
      case 'PATIENT RESPONDED – AWAITING PHARMACIST REVIEW':
      case 'PATIENT RESPONDED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-600 text-white shadow-xs animate-pulse">
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
            PATIENT RESPONDED
          </span>
        );
      case 'ON HOLD':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-orange-600 text-white flex items-center gap-1"><PauseCircle className="w-3 h-3" />On Hold</span>;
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
      {!isSuperAdmin && <PartnerDocumentQrVerifierCard />}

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
              onClick={() => loadTickets(false)}
              className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              title="Refresh tickets"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Status Framework Tabs (Requirement 5 + Active Queue Segregation) */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
          {[
            { id: 'active', label: 'Active Queue', count: tickets.filter((t) => !['COMPLETED', 'REJECTED', 'DECLINED', 'CANCELLED', 'EXPIRED'].includes(t.status)).length },
            { id: 'new', label: 'New / Awaiting Review', count: tickets.filter((t) => !['COMPLETED', 'REJECTED', 'DECLINED', 'CANCELLED', 'EXPIRED'].includes(t.status) && (!t.opened_by_pharmacy || t.status === 'NEW – AWAITING PHARMACY RESPONSE' || t.status === 'NEW' || t.status === 'VIEWED')).length, alert: newUnreadTickets.length > 0 },
            { id: 'quoted', label: 'Quotation Sent & Review', count: tickets.filter((t) => ['QUOTATION SENT', 'CUSTOMER REVIEW', 'ACCEPTED', 'PAYMENT PENDING'].includes(t.status)).length },
            { id: 'clarification', label: 'Clarifications', count: tickets.filter((t) => ['NEEDS CLARIFICATION', 'CLARIFICATION REQUESTED', 'PATIENT RESPONDED – AWAITING PHARMACIST REVIEW', 'PATIENT RESPONDED', 'ON HOLD'].includes(t.status) || (!['COMPLETED', 'REJECTED', 'DECLINED', 'CANCELLED', 'EXPIRED'].includes(t.status) && t.clarification_status === 'patient_responded')).length, alert: tickets.some((t) => t.status === 'PATIENT RESPONDED – AWAITING PHARMACIST REVIEW' || t.status === 'PATIENT RESPONDED') },
            { id: 'paid', label: 'Paid – Ready to Pack', count: tickets.filter((t) => t.status === 'PAID').length, highlight: tickets.some((t) => t.status === 'PAID') },
            { id: 'dispatch', label: 'In Dispatch / In Transit', count: tickets.filter((t) => ['PROCESSING', 'OUT FOR DELIVERY'].includes(t.status)).length },
            { id: 'pickup', label: 'Ready for Self-Pickup', count: tickets.filter((t) => t.status === 'READY FOR COLLECTION').length },
            { id: 'completed', label: 'Completed', count: tickets.filter((t) => t.status === 'COMPLETED').length },
            { id: 'rejected', label: 'Rejected / Declined', count: tickets.filter((t) => ['REJECTED', 'DECLINED', 'CANCELLED', 'EXPIRED'].includes(t.status)).length },
            { id: 'all', label: 'All Tickets', count: tickets.length },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === tab.id
                  ? 'bg-slate-900 text-white shadow-xs'
                  : tab.highlight
                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-600'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                  tab.alert
                    ? 'bg-red-500 text-white'
                    : tab.highlight
                    ? 'bg-emerald-600 text-white animate-pulse'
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
        ) : errorMessage && tickets.length === 0 ? (
          <div className="p-10 text-center text-xs text-rose-700 space-y-3">
            <AlertCircle className="w-8 h-8 mx-auto text-rose-500" />
            <p className="font-semibold">{errorMessage}</p>
            <button
              type="button"
              onClick={() => loadTickets(false)}
              className="px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : filteredTickets.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-400 space-y-2">
            <FileText className="w-8 h-8 mx-auto text-slate-300" />
            <p className="font-semibold text-slate-700">No prescriptions found.</p>
            <p className="text-[11px] text-slate-400">
              When patients submit prescriptions for this pharmacy premise, tickets will appear here.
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
                            {t.ticket_type === 'otc_order' || t.id.startsWith('TKT-ORD-') ? (
                              <span className="ml-1.5 text-[9px] font-bold px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 border border-emerald-200">OTC ORDER</span>
                            ) : t.file_type === 'pdf' ? (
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
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-950/80 backdrop-blur-sm items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white shadow-2xl border border-slate-200 w-full flex flex-col animate-in fade-in zoom-in-95 duration-200 my-auto rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-5xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center font-mono font-bold text-xs shrink-0">
                  {selectedTicket.ticket_type === 'otc_order' ? 'ORD' : 'Rx'}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900 font-mono">Ticket #{selectedTicket.id}</h3>
                    {selectedTicket.ticket_type === 'otc_order' && (
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 text-[10px] font-bold uppercase border border-emerald-200">
                        OTC Medicine Order
                      </span>
                    )}
                    {getStatusBadge(selectedTicket.status)}
                  </div>
                  <p className="text-xs text-slate-500">
                    Assigned to: <strong className="text-slate-800">{selectedTicket.pharmacy_name}</strong> • Submitted:{' '}
                    {new Date(selectedTicket.submission_date).toLocaleString()}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {!['COMPLETED', 'REJECTED', 'DECLINED', 'CANCELLED'].includes(selectedTicket.status) && (
                  <button
                    type="button"
                    onClick={() => setShowRejectModal(true)}
                    className="px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors cursor-pointer border border-rose-200"
                  >
                    Reject Ticket
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeTicketModal}
                  aria-label="Close ticket workspace"
                  className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-200 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* ISSUE 2: DEDICATED "ORDER SUCCESSFULLY COMPLETED" EXIT BANNER */}
            {selectedTicket.status === 'COMPLETED' && (
              <div className="mx-4 sm:mx-6 mt-4 p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 border-2 border-emerald-400 shadow-xs space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                      <CheckCircle2 className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="text-sm font-extrabold text-emerald-950">Order Successfully Completed</h4>
                      <p className="text-xs text-emerald-800 mt-0.5">
                        This order is archived and locked for audit compliance. Select an exit action below to continue working.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        closeTicketModal();
                        onNavigate?.(isSuperAdmin ? 'tenants' : 'dashboard');
                      }}
                      className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-xs"
                    >
                      Back to Pharmacy Dashboard
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        closeTicketModal();
                        setActiveTab('completed');
                      }}
                      className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-xs"
                    >
                      View Completed Orders
                    </button>
                    <button
                      type="button"
                      onClick={closeTicketModal}
                      className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-semibold rounded-xl text-xs transition-colors cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-emerald-200/80 text-xs">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-emerald-700 block">Ticket / Order Ref</span>
                    <span className="font-mono font-bold text-slate-900">
                      {selectedTicket.id}{selectedTicket.order_id ? ` · ${selectedTicket.order_id}` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-emerald-700 block">Customer &amp; Pharmacy</span>
                    <span className="font-semibold text-slate-900 block truncate">
                      {selectedTicket.customer_name} · {selectedTicket.pharmacy_name}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-emerald-700 block">Fulfilment Method</span>
                    <span className="font-semibold text-slate-900">
                      {selectedTicket.delivery_type === 'collection' ? 'Pharmacy Self-Pickup' : 'Doorstep Delivery'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-emerald-700 block">Completion Date &amp; Time</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {new Date(selectedTicket.completed_at || selectedTicket.updated_at).toLocaleString('en-KE')}
                    </span>
                  </div>
                </div>
              </div>
            )}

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

                {/* Prescription Attachment OR OTC Order Items Manifest */}
                {selectedTicket.ticket_type === 'otc_order' || !selectedTicket.file_url ? (
                  <div className="bg-slate-900 rounded-xl p-4 text-white space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                        <Package className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Customer OTC Medicine Order Manifest</span>
                      </div>
                      {selectedTicket.order_id && (
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-200 border border-slate-700">
                          {selectedTicket.order_id}
                        </span>
                      )}
                    </div>
                    <div className="space-y-2 max-h-[260px] overflow-y-auto">
                      {(selectedTicket.order_items || selectedTicket.quotation?.items || []).map((item, idx) => (
                        <div key={idx} className="p-2.5 rounded-lg bg-slate-800/80 border border-slate-700 flex items-center justify-between text-xs">
                          <div>
                            <div className="font-bold text-white">{item.medicine_name}</div>
                            <div className="text-[11px] text-slate-400">
                              {item.quantity} × KES {(item.unit_price_kes || 0).toLocaleString()}
                            </div>
                          </div>
                          <div className="font-mono font-bold text-emerald-400">
                            KES {(item.total_kes || 0).toLocaleString()}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs">
                      <span className="text-slate-400">
                        Payment Status:{' '}
                        <strong className={selectedTicket.payment_status === 'paid' ? 'text-emerald-400' : 'text-amber-300'}>
                          {(selectedTicket.payment_status || 'unpaid').toUpperCase()}
                        </strong>
                      </span>
                      {selectedTicket.payment_reference && (
                        <span className="font-mono text-[10px] text-slate-300">
                          Ref: {selectedTicket.payment_reference}
                        </span>
                      )}
                    </div>
                    {(() => {
                      const linkedOrd = selectedTicket.order_id
                        ? customerOrders.find((o) => o.id === selectedTicket.order_id || o.order_number === selectedTicket.order_id)
                        : undefined;
                      if (
                        !linkedOrd ||
                        (linkedOrd.payment_method !== 'manual_mpesa' &&
                          linkedOrd.payment_status !== 'pending_verification' &&
                          linkedOrd.payment_status !== 'verified' &&
                          linkedOrd.payment_status !== 'amount_mismatch' &&
                          linkedOrd.status !== 'awaiting_verification' &&
                          !linkedOrd.mpesa_code &&
                          !linkedOrd.provider_transaction_id)
                      ) {
                        return null;
                      }
                      const ordTotal =
                        typeof linkedOrd.gross_amount_cents === 'number' && linkedOrd.gross_amount_cents > 0
                          ? linkedOrd.gross_amount_cents / 100
                          : linkedOrd.total_amount ?? (linkedOrd as any).total_kes ?? 0;
                      const isVerifiedOrPaid =
                        linkedOrd.payment_status === 'paid' || linkedOrd.payment_status === 'verified';
                      return (
                        <div className="mt-2 p-3 rounded-lg bg-slate-800/90 border border-amber-500/40 space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-amber-300 flex items-center gap-1.5">
                              <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
                              Verify Payment (Manual M-Pesa)
                            </span>
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-500/40">
                              {isVerifiedOrPaid
                                ? 'Verified & Paid'
                                : linkedOrd.payment_status === 'amount_mismatch'
                                ? 'Amount Mismatch'
                                : linkedOrd.payment_status === 'rejected'
                                ? 'Rejected'
                                : 'Awaiting Verification'}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-200">
                            <div>
                              Code:{' '}
                              <strong className="font-mono text-white">
                                {linkedOrd.mpesa_code || linkedOrd.provider_transaction_id || linkedOrd.payment_reference}
                              </strong>
                            </div>
                            <div>
                              Phone:{' '}
                              <strong className="font-mono text-white">
                                {linkedOrd.mpesa_phone || linkedOrd.contact_phone}
                              </strong>
                            </div>
                            <div>
                              Amount: <strong className="text-emerald-300">KES {ordTotal.toLocaleString()}</strong>
                            </div>
                            <div>
                              Received:{' '}
                              <strong className={linkedOrd.payment_status === 'amount_mismatch' ? 'text-rose-300' : 'text-slate-100'}>
                                {typeof linkedOrd.mpesa_amount_received === 'number'
                                  ? `KES ${linkedOrd.mpesa_amount_received.toLocaleString()}`
                                  : isVerifiedOrPaid
                                  ? `Verified (KES ${ordTotal.toLocaleString()})`
                                  : 'Check Paybill 756756'}
                              </strong>
                            </div>
                          </div>
                          {!isVerifiedOrPaid && (
                            <div className="space-y-2 pt-1">
                              <input
                                type="text"
                                value={
                                  manualMpesaCodes[linkedOrd.id] ??
                                  (!/^(TXN-SASA-|STK-)/i.test(
                                    String(linkedOrd.mpesa_code || linkedOrd.provider_transaction_id || '')
                                  )
                                    ? String(linkedOrd.mpesa_code || linkedOrd.provider_transaction_id || '')
                                    : '')
                                }
                                onChange={(e) =>
                                  setManualMpesaCodes((prev) => ({
                                    ...prev,
                                    [linkedOrd.id]: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''),
                                  }))
                                }
                                placeholder="Enter M-Pesa Transaction Code (e.g. ULF915NSKB)"
                                maxLength={14}
                                className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded text-[11px] font-mono font-bold text-white placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
                              />
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  disabled={verifyingManualPaymentId === linkedOrd.id}
                                  onClick={async () => {
                                    const code = (
                                      manualMpesaCodes[linkedOrd.id] ??
                                      linkedOrd.mpesa_code ??
                                      linkedOrd.provider_transaction_id ??
                                      linkedOrd.payment_reference ??
                                      ''
                                    )
                                      .trim()
                                      .toUpperCase();
                                    if (
                                      !code ||
                                      /^(TXN-SASA-|STK-|N\/A$|PENDING)/i.test(code) ||
                                      !/^[A-Z0-9]{8,14}$/.test(code)
                                    ) {
                                      setErrorMessage(
                                        'A valid M-Pesa transaction code (8–14 alphanumeric characters) is required before confirming payment.'
                                      );
                                      return;
                                    }
                                    setVerifyingManualPaymentId(linkedOrd.id);
                                    setErrorMessage(null);
                                    try {
                                      const res = await api.verifyManualOrderPayment(linkedOrd.id, {
                                        action: 'confirm',
                                        mpesa_code: code,
                                      });
                                      setStatusMessage(res.message);
                                      await loadTickets(true);
                                    } catch (err: any) {
                                      setErrorMessage(err?.message || 'Failed to confirm payment.');
                                    } finally {
                                      setVerifyingManualPaymentId(null);
                                    }
                                  }}
                                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold rounded text-[11px] cursor-pointer"
                                >
                                  {verifyingManualPaymentId === linkedOrd.id ? 'Processing...' : 'Confirm Payment'}
                                </button>
                              <button
                                type="button"
                                disabled={verifyingManualPaymentId === linkedOrd.id}
                                onClick={async () => {
                                  setVerifyingManualPaymentId(linkedOrd.id);
                                  setErrorMessage(null);
                                  try {
                                    const res = await api.verifyManualOrderPayment(linkedOrd.id, {
                                      action: 'reject',
                                      reason: 'Wrong or unverified M-Pesa transaction code.',
                                    });
                                    setStatusMessage(res.message);
                                    await loadTickets(true);
                                  } catch (err: any) {
                                    setErrorMessage(err?.message || 'Failed to reject payment.');
                                  } finally {
                                    setVerifyingManualPaymentId(null);
                                  }
                                }}
                                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-bold rounded text-[11px] cursor-pointer"
                              >
                                Reject — Wrong Code
                              </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                ) : (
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

                  {/* Attachment View Area (Requirement 1: Exact Binary Retrieval & Embedded Viewing) */}
                  <div className="relative bg-slate-950 rounded-xl overflow-hidden min-h-[250px] max-h-[380px] flex items-center justify-center border border-slate-800 shadow-inner">
                    {selectedTicket.file_type === 'pdf' || selectedTicket.file_name?.toLowerCase().endsWith('.pdf') ? (
                      <div className="w-full h-full flex flex-col p-2.5 space-y-2">
                        <div className="flex items-center justify-between bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-800 text-xs">
                          <div className="flex items-center gap-1.5 text-slate-200">
                            <FileText className="w-4 h-4 text-rose-500 shrink-0" />
                            <span className="font-semibold truncate max-w-[180px]">{selectedTicket.file_name}</span>
                            <span className="text-[10px] text-emerald-400 font-mono bg-emerald-950/70 px-1.5 py-0.5 rounded border border-emerald-800/40">Verified PDF</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <a
                              href={api.getTicketAttachmentUrl(selectedTicket.id)}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-[11px] font-semibold transition-colors flex items-center gap-1 cursor-pointer"
                              title="Open exact PDF in new browser tab"
                            >
                              <ExternalLink className="w-3 h-3 text-cyan-400" />
                              <span>Open in Tab</span>
                            </a>
                            <a
                              href={api.getTicketAttachmentUrl(selectedTicket.id, true)}
                              download={selectedTicket.file_name}
                              className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded text-[11px] font-bold transition-colors flex items-center gap-1 shadow-xs cursor-pointer"
                              title="Download exact binary attachment file"
                            >
                              <Download className="w-3 h-3" />
                              <span>Download PDF</span>
                            </a>
                          </div>
                        </div>

                        {/* Embedded PDF iframe viewer */}
                        <div className="w-full h-[240px] rounded-lg overflow-hidden bg-white border border-slate-700">
                          <iframe
                            src={api.getTicketAttachmentUrl(selectedTicket.id)}
                            title={`Prescription Document ${selectedTicket.file_name}`}
                            className="w-full h-full border-0"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="overflow-auto max-h-[320px] w-full flex items-center justify-center p-2">
                        <img
                          src={api.getTicketAttachmentUrl(selectedTicket.id)}
                          alt="Prescription Document"
                          loading="lazy"
                          decoding="async"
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
                    <span className="truncate max-w-[200px] text-slate-300 font-mono">{selectedTicket.file_name}</span>
                    <div className="flex items-center gap-3">
                      <a
                        href={api.getTicketAttachmentUrl(selectedTicket.id)}
                        target="_blank"
                        rel="noreferrer"
                        className="text-cyan-400 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Open Document</span>
                      </a>
                      <a
                        href={api.getTicketAttachmentUrl(selectedTicket.id, true)}
                        download={selectedTicket.file_name}
                        className="text-emerald-400 hover:underline flex items-center gap-1 font-semibold cursor-pointer"
                      >
                        <Download className="w-3 h-3" />
                        <span>Download Exact File</span>
                      </a>
                    </div>
                  </div>
                </div>
                )}

                {/* Clarification Thread Panel */}
                <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <span className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                      Clarification Communication Thread
                    </span>
                    <div className="flex items-center gap-1.5">
                      {selectedTicket.status === 'ON HOLD' && (
                        <span className="px-2 py-0.5 rounded bg-orange-100 text-orange-900 font-bold text-[10px] uppercase">
                          ON HOLD
                        </span>
                      )}
                      <span className="text-[10px] text-slate-500">
                        {selectedTicket.clarification_thread?.length || 0} messages
                      </span>
                    </div>
                  </div>

                  {/* Pharmacist Action Banner when Patient Responded */}
                  {(selectedTicket.status === 'PATIENT RESPONDED – AWAITING PHARMACIST REVIEW' ||
                    selectedTicket.status === 'PATIENT RESPONDED' ||
                    selectedTicket.clarification_status === 'patient_responded') && (
                    <div className="p-3 bg-gradient-to-r from-purple-100 via-indigo-50 to-purple-100 border-2 border-purple-400 rounded-xl space-y-2 animate-in fade-in">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-purple-600 animate-ping shrink-0" />
                        <span className="font-extrabold text-xs text-purple-950 uppercase tracking-wide">
                          Patient Responded – Review Needed
                        </span>
                      </div>
                      <p className="text-[11px] text-purple-900">
                        The patient has submitted their clarification response. Review the messages and attachments below, then proceed:
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={handleResolveClarification}
                          disabled={isResolvingClarification}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-lg text-xs flex items-center gap-1 cursor-pointer shadow-xs transition-colors"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isResolvingClarification ? 'Resolving...' : 'Accept Clarification & Resume Quotation'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowHoldModal(true)}
                          className="px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white font-bold rounded-lg text-xs flex items-center gap-1 cursor-pointer shadow-xs transition-colors"
                        >
                          <PauseCircle className="w-3.5 h-3.5" />
                          <span>Place On Hold</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowRejectModal(true)}
                          className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg text-xs flex items-center gap-1 cursor-pointer shadow-xs transition-colors"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject Ticket</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2 max-h-[160px] overflow-y-auto pr-1">
                    {selectedTicket.clarification_thread?.length > 0 ? (
                      selectedTicket.clarification_thread.map((msg) => (
                        <div
                          key={msg.id}
                          className={`p-2.5 rounded-lg text-xs ${
                            msg.sender_role === 'customer' || msg.sender_role === 'patient'
                              ? 'bg-blue-50 border border-blue-200 text-blue-950'
                              : 'bg-white border border-slate-200 text-slate-800'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500 mb-1">
                            <span>{msg.sender_name} ({(msg.sender_role || 'user').toUpperCase()})</span>
                            <span className="font-mono">{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                          <p className="leading-relaxed whitespace-pre-wrap">{msg.message}</p>

                          {/* Render Patient Attachment if Present */}
                          {msg.attachment_url && (
                            <div className="mt-1.5 pt-1.5 border-t border-slate-200/80">
                              {msg.attachment_type === 'image' || (!msg.attachment_type && msg.attachment_url.startsWith('data:image')) ? (
                                <div className="space-y-1">
                                  <span className="text-[10px] font-semibold text-slate-500 block">Attached Photo:</span>
                                  <a href={msg.attachment_url} target="_blank" rel="noreferrer" className="inline-block">
                                    <img
                                      src={msg.attachment_url}
                                      alt={msg.attachment_name || 'Patient Attachment'}
                                      loading="lazy"
                                      decoding="async"
                                      className="max-h-24 max-w-full rounded border border-slate-300 shadow-xs hover:opacity-90"
                                    />
                                    <span className="text-[10px] text-blue-600 underline block mt-0.5">
                                      {msg.attachment_name || 'View Full Photo'}
                                    </span>
                                  </a>
                                </div>
                              ) : (
                                <a
                                  href={msg.attachment_url}
                                  download={msg.attachment_name || 'attached-document.pdf'}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50 text-xs font-semibold shadow-xs"
                                >
                                  <FileText className="w-3.5 h-3.5 text-rose-600" />
                                  <span className="truncate max-w-[200px]">{msg.attachment_name || 'Download Document'}</span>
                                  <Download className="w-3 h-3 text-slate-500" />
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                      ))
                    ) : (
                      <div className="text-[11px] text-slate-400 italic text-center py-2">
                        No clarification messages exchanged yet.
                      </div>
                    )}
                  </div>

                  {/* Add Clarification message (Disabled once ticket is terminal/completed) */}
                  {!['COMPLETED', 'REJECTED', 'DECLINED', 'CANCELLED'].includes(selectedTicket.status) && (
                    <div className="space-y-2">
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
                          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Send</span>
                        </button>
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowHoldModal(true)}
                          className="text-[11px] text-orange-700 hover:text-orange-900 font-semibold flex items-center gap-1 px-2 py-1 rounded hover:bg-orange-50 cursor-pointer"
                        >
                          <PauseCircle className="w-3 h-3" />
                          <span>Place Ticket On Hold</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* RIGHT COLUMN: Itemised Quotation Builder & Status Actions (7 cols) */}
              <div className="lg:col-span-7 space-y-4">
                {(() => {
                  const isTerminalTicket = ['COMPLETED', 'REJECTED', 'DECLINED', 'CANCELLED'].includes(selectedTicket.status);
                  const isLockedByLifecycle = Boolean(
                    isTerminalTicket ||
                      selectedTicket.quotation?.is_locked ||
                      ['ACCEPTED', 'PAYMENT PENDING', 'PAID', 'PROCESSING', 'READY FOR COLLECTION', 'OUT FOR DELIVERY'].includes(selectedTicket.status)
                  );
                  const isSentReadOnly = selectedTicket.quotation?.status === 'submitted' && !isRevisionMode;
                  const quoteInputsDisabled = isLockedByLifecycle || isSentReadOnly || isSubmittingQuote;

                  return (
                    <>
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
                      {isRevisionMode && (
                        <span className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-bold">
                          REVISION MODE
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
                    disabled={quoteInputsDisabled}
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
                                  disabled={quoteInputsDisabled}
                                  value={item.medicine_name}
                                  onChange={(e) => handleItemChange(idx, 'medicine_name', e.target.value)}
                                  placeholder="e.g. Amoxicillin / Clavulanate"
                                  className="w-full px-2 py-1 border border-slate-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-slate-800 text-slate-900 font-medium disabled:bg-slate-50"
                                />
                              </td>

                              <td className="py-2 px-2">
                                <input
                                  type="text"
                                  disabled={quoteInputsDisabled}
                                  value={item.strength}
                                  onChange={(e) => handleItemChange(idx, 'strength', e.target.value)}
                                  placeholder="e.g. 625mg"
                                  className="w-full px-2 py-1 border border-slate-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-slate-800 text-slate-800 font-mono text-[11px] disabled:bg-slate-50"
                                />
                              </td>

                              <td className="py-2 px-2">
                                <select
                                  disabled={quoteInputsDisabled}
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
                                  disabled={quoteInputsDisabled}
                                  value={item.quantity}
                                  onChange={(e) => handleItemChange(idx, 'quantity', e.target.value)}
                                  className="w-14 px-1.5 py-1 text-center border border-slate-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-slate-800 text-slate-900 font-mono disabled:bg-slate-50"
                                />
                              </td>

                              <td className="py-2 px-2 text-right">
                                <input
                                  type="number"
                                  min={0}
                                  disabled={quoteInputsDisabled}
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
                                  disabled={quoteInputsDisabled || quotationItems.length <= 1}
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
                                    disabled={quoteInputsDisabled}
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
                                      disabled={quoteInputsDisabled}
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
                      disabled={quoteInputsDisabled}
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

                {/* Quotation Submission Confirmation Banner (Issue 1) */}
                {(quoteSubmittedBanner || (selectedTicket.quotation?.status === 'submitted' && !isRevisionMode)) && (
                  <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl text-xs text-emerald-950 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        {quoteSubmittedBanner ||
                          `Quotation #${selectedTicket.quotation?.quotation_number || ''} sent to customer on ${new Date(
                            selectedTicket.quotation?.revised_at || selectedTicket.quotation?.quoted_at || Date.now()
                          ).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' })}.${
                            selectedTicket.quotation?.revision_count ? ` (Revision #${selectedTicket.quotation.revision_count})` : ''
                          }`}
                      </span>
                    </div>
                  </div>
                )}

                {/* Quotation Submission Actions State Machine (Issue 1) */}
                {!isTerminalTicket && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <div className="text-xs text-slate-500">
                      {selectedTicket.quotation?.status === 'accepted' || selectedTicket.quotation?.is_locked ? (
                        <span className="text-emerald-700 font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-4 h-4" />
                          Quotation accepted &amp; locked for customer settlement.
                        </span>
                      ) : isSentReadOnly ? (
                        <span className="text-emerald-700 font-semibold flex items-center gap-1">
                          <Clock className="w-4 h-4" />
                          Awaiting customer review and payment.
                        </span>
                      ) : isRevisionMode ? (
                        <span className="text-amber-700 font-semibold">
                          Editing quotation items — click &quot;Submit Revised Quotation&quot; when ready.
                        </span>
                      ) : (
                        <span>Unsubmitted quotation draft</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {!isLockedByLifecycle && !isSentReadOnly && (
                        <button
                          type="button"
                          disabled={isSubmittingQuote}
                          onClick={() => handleSaveQuotation(true)}
                          className="px-3.5 py-2 border border-slate-300 hover:bg-slate-100 disabled:opacity-50 text-slate-700 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                        >
                          Save as Draft
                        </button>
                      )}

                      {isSentReadOnly ? (
                        <>
                          <button
                            type="button"
                            disabled={true}
                            className="px-4 py-2 bg-emerald-600 text-white font-bold rounded-xl text-xs shadow-sm flex items-center gap-1.5 opacity-95 cursor-default"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Quotation Sent</span>
                          </button>
                          {!isLockedByLifecycle && (
                            <button
                              type="button"
                              onClick={() => {
                                setIsRevisionMode(true);
                                setQuoteSubmittedBanner(null);
                                setQuoteIdempotencyKey(`qrev-${selectedTicket.id}-${Date.now()}`);
                              }}
                              className="px-3.5 py-2 border border-slate-300 hover:bg-slate-100 text-slate-800 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                            >
                              Revise Quotation
                            </button>
                          )}
                        </>
                      ) : !isLockedByLifecycle ? (
                        <button
                          type="button"
                          disabled={isSubmittingQuote}
                          onClick={() => handleSaveQuotation(false)}
                          className="px-4 py-2 bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold rounded-xl text-xs transition-all shadow-md shadow-red-950/20 cursor-pointer flex items-center gap-1.5"
                        >
                          {isSubmittingQuote ? (
                            <>
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              <span>Submitting...</span>
                            </>
                          ) : (
                            <>
                              <Send className="w-3.5 h-3.5" />
                              <span>{isRevisionMode ? 'Submit Revised Quotation →' : 'Submit Quotation to Customer →'}</span>
                            </>
                          )}
                        </button>
                      ) : null}
                    </div>
                  </div>
                )}
                    </>
                  );
                })()}

                {/* FULFILLMENT & DISPATCH WORKFLOWS (Requirement 4) */}
                {['PAID', 'PROCESSING', 'READY FOR COLLECTION', 'OUT FOR DELIVERY', 'COMPLETED'].includes(selectedTicket.status) && (
                  <div className="mt-4 p-4 rounded-xl border border-emerald-300 bg-gradient-to-br from-emerald-50 via-white to-teal-50 shadow-sm space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-emerald-100 pb-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-2.5 w-2.5 relative">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-600"></span>
                        </span>
                        <span className="text-xs font-extrabold text-emerald-950 uppercase tracking-wider flex items-center gap-1.5">
                          <PackageCheck className="w-4 h-4 text-emerald-600" />
                          <span>Fulfillment &amp; Dispatch Protocol</span>
                        </span>
                      </div>
                      <span className="text-xs font-bold text-emerald-800 bg-emerald-100/80 px-2.5 py-0.5 rounded-full border border-emerald-300">
                        {selectedTicket.status === 'PAID'
                          ? 'CLIENT PAYMENT CONFIRMED'
                          : selectedTicket.status === 'PROCESSING'
                          ? 'PACKED – AWAITING DISPATCH'
                          : selectedTicket.status === 'READY FOR COLLECTION'
                          ? 'WAITING AT COUNTER'
                          : selectedTicket.status === 'OUT FOR DELIVERY'
                          ? 'COURIER IN TRANSIT'
                          : 'FULFILLMENT COMPLETED'}
                      </span>
                    </div>

                    {/* Step-by-step guidance & buttons based on delivery type */}
                    {selectedTicket.status === 'PAID' && (
                      <div className="space-y-3">
                        <div className="text-xs text-slate-700 bg-white/90 p-3 rounded-lg border border-emerald-200">
                          <p className="font-semibold text-emerald-900 mb-1">
                            🎉 Client has paid KES {selectedTicket.quotation?.grand_total_kes.toLocaleString()} in full!
                          </p>
                          <p className="text-[11px] text-slate-600">
                            {selectedTicket.delivery_type === 'collection'
                              ? 'This order is for Pharmacy Self-Pickup. Pack the medications in safety-sealed bags, then validate the customer’s 6-digit PIN and National ID when they arrive at the counter.'
                              : `This order is for Doorstep Delivery to: ${selectedTicket.delivery_address || 'Customer Address'}. Pack the medications, verify tamper seals, and attach an express courier rider.`}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setShowPackModal(true)}
                            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-xs transition-colors shadow-sm cursor-pointer flex items-center gap-1.5"
                          >
                            <Package className="w-4 h-4" />
                            <span>1. Proceed to Pack Medication &amp; Seal</span>
                          </button>

                          {selectedTicket.delivery_type === 'delivery' ? (
                            <>
                              <button
                                type="button"
                                onClick={handleOpenCourierModal}
                                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs transition-colors shadow-sm cursor-pointer flex items-center gap-1.5"
                              >
                                <Truck className="w-4 h-4 text-emerald-400" />
                                <span>2. Attach Courier Rider &amp; Dispatch →</span>
                              </button>
                              <button
                                type="button"
                                disabled={isGeneratingOtp}
                                onClick={handleGenerateDispatchOtp}
                                className="px-3.5 py-2 bg-cyan-700 hover:bg-cyan-800 text-white font-bold rounded-xl text-xs transition-colors shadow-sm cursor-pointer flex items-center gap-1.5"
                              >
                                <KeyRound className="w-4 h-4" />
                                <span>{selectedTicket.dispatch_pickup_code ? 'Regen Rider OTP' : 'Generate Rider OTP'}</span>
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={isGeneratingOtp}
                                onClick={handleGeneratePickupOtp}
                                className="px-3.5 py-2 bg-cyan-700 hover:bg-cyan-800 text-white font-bold rounded-xl text-xs transition-colors shadow-sm cursor-pointer flex items-center gap-1.5"
                              >
                                <KeyRound className="w-4 h-4" />
                                <span>{selectedTicket.pickup_verification_code ? 'Regen Pickup OTP' : 'Generate Pickup OTP'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={handleOpenPickupModal}
                                className="px-4 py-2 bg-teal-800 hover:bg-teal-900 text-white font-bold rounded-xl text-xs transition-colors shadow-sm cursor-pointer flex items-center gap-1.5"
                              >
                                <ShieldCheck className="w-4 h-4 text-emerald-300" />
                                <span>2. Validate Client Self-Pickup &amp; Hand Over →</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    )}

                    {selectedTicket.status === 'PROCESSING' && (
                      <div className="space-y-3">
                        <div className="text-xs bg-white/90 p-3 rounded-lg border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <span className="font-bold text-slate-900">Medication Safely Packed</span>
                            <span className="text-slate-500"> • Packed by {selectedTicket.packed_by || 'Dispensary Pharmacist'}</span>
                            <p className="text-[11px] text-slate-600 mt-0.5">
                              Consignment is sealed in tamper-evident packaging.
                              {selectedTicket.dispatch_pickup_code && (
                                <span className="ml-1.5">
                                  Rider Dispatch OTP:{' '}
                                  <strong className="font-mono text-cyan-800 bg-cyan-50 px-1.5 py-0.5 rounded border border-cyan-200">
                                    {selectedTicket.dispatch_pickup_code}
                                  </strong>
                                </span>
                              )}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={isGeneratingOtp}
                              onClick={handleGenerateDispatchOtp}
                              className="px-3 py-2 bg-cyan-700 hover:bg-cyan-800 text-white font-bold rounded-xl text-xs transition-colors shadow-sm cursor-pointer flex items-center gap-1.5"
                            >
                              <KeyRound className="w-4 h-4" />
                              <span>{selectedTicket.dispatch_pickup_code ? 'Regen Rider OTP' : 'Generate Rider OTP'}</span>
                            </button>
                            {selectedTicket.dispatch_pickup_code && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEnteredDispatchOtp('');
                                  setShowDispatchOtpModal(true);
                                }}
                                className="px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-xs transition-colors shadow-sm cursor-pointer flex items-center gap-1.5"
                              >
                                <ShieldCheck className="w-4 h-4" />
                                <span>Validate Rider OTP</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={handleOpenCourierModal}
                              className="px-4 py-2 bg-purple-700 hover:bg-purple-800 text-white font-bold rounded-xl text-xs transition-colors shadow-sm cursor-pointer flex items-center gap-1.5"
                            >
                              <Truck className="w-4 h-4" />
                              <span>Attach Courier Rider &amp; Dispatch →</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {selectedTicket.status === 'READY FOR COLLECTION' && (
                      <div className="space-y-3">
                        <div className="text-xs bg-white/90 p-3 rounded-lg border border-teal-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <span className="font-bold text-teal-950">Awaiting Client Arrival at Dispensary Counter</span>
                            <p className="text-[11px] text-slate-600 mt-0.5">
                              Medication is safely packed. Customer’s verified PIN on record is:{' '}
                              <strong className="font-mono text-emerald-800 text-xs px-1.5 py-0.5 rounded bg-emerald-100">
                                {selectedTicket.pickup_verification_code || 'Not generated'}
                              </strong>
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={isGeneratingOtp}
                              onClick={handleGeneratePickupOtp}
                              className="px-3 py-2 bg-cyan-700 hover:bg-cyan-800 text-white font-bold rounded-xl text-xs transition-colors shadow-sm cursor-pointer flex items-center gap-1.5"
                            >
                              <KeyRound className="w-4 h-4" />
                              <span>{selectedTicket.pickup_verification_code ? 'Regen Pickup OTP' : 'Generate Pickup OTP'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleOpenPickupModal}
                              className="px-4 py-2 bg-teal-800 hover:bg-teal-900 text-white font-bold rounded-xl text-xs transition-colors shadow-sm cursor-pointer flex items-center gap-1.5"
                            >
                              <ShieldCheck className="w-4 h-4 text-emerald-300" />
                              <span>Validate Client PIN &amp; Hand Over →</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {selectedTicket.status === 'OUT FOR DELIVERY' && (
                      <div className="space-y-3">
                        <div className="text-xs bg-white/90 p-3 rounded-lg border border-purple-200 space-y-2">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <span className="font-bold text-purple-950">Courier Assigned / In Transit</span>
                              <p className="text-[11px] text-slate-600 mt-0.5">
                                Rider: <strong>{selectedTicket.assigned_courier_name || 'Assigned Rider'}</strong>
                                {selectedTicket.assigned_fleet_name ? ` • Fleet: ${selectedTicket.assigned_fleet_name}` : ''} • Task: {selectedTicket.delivery_task_id || 'N/A'}
                              </p>
                              <p className="text-[11px] text-slate-600 mt-1">
                                Rider Handover OTP:{' '}
                                <strong className="font-mono text-cyan-800 bg-cyan-50 px-1.5 py-0.5 rounded border border-cyan-200">
                                  {selectedTicket.dispatch_pickup_code || 'Not generated'}
                                </strong>
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={isGeneratingOtp}
                                onClick={handleGenerateDispatchOtp}
                                className="px-3 py-2 bg-cyan-700 hover:bg-cyan-800 text-white font-bold rounded-xl text-xs transition-colors shadow-sm cursor-pointer flex items-center gap-1.5"
                              >
                                <KeyRound className="w-4 h-4" />
                                <span>{selectedTicket.dispatch_pickup_code ? 'Regen Rider OTP' : 'Generate Rider OTP'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEnteredDispatchOtp('');
                                  setShowDispatchOtpModal(true);
                                }}
                                className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs transition-colors shadow-sm cursor-pointer flex items-center gap-1.5"
                              >
                                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                                <span>Validate Rider OTP</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleStatusProgression('COMPLETED', `Courier delivered consignment to ${selectedTicket.customer_name}.`)}
                                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-xs transition-colors shadow-sm cursor-pointer flex items-center gap-1.5"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                                <span>Mark Delivered &amp; Completed</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {selectedTicket.status === 'COMPLETED' && (
                      <div className="text-xs bg-emerald-100/60 p-3 rounded-lg border border-emerald-300 text-emerald-950 flex items-center gap-2">
                        <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                        <div>
                          <span className="font-bold">Prescription Order Successfully Fulfilled &amp; Completed!</span>
                          <p className="text-[11px] text-emerald-800">
                            {selectedTicket.delivery_type === 'collection'
                              ? `Handed over at counter. Verified ID: ${selectedTicket.pickup_id_document || 'Verified'} by ${selectedTicket.pickup_verified_by || 'Pharmacist'}.`
                              : `Delivered to client via courier ${selectedTicket.assigned_courier_name || 'Assigned Rider'}.`}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* TICKET STATUS LIFECYCLE PROGRESSION BAR (Gated & Terminal Read-Only) */}
                {!['COMPLETED', 'REJECTED', 'DECLINED', 'CANCELLED'].includes(selectedTicket.status) ? (
                  <div className="mt-4 p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                        Manual Lifecycle Status Override
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Current: <strong>{selectedTicket.status}</strong>
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      {['PAID', 'PROCESSING', 'READY FOR COLLECTION', 'OUT FOR DELIVERY'].map((st) => (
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
                      <button
                        type="button"
                        onClick={() => handleStatusProgression('COMPLETED', 'Completion requested from ticket console')}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                      >
                        Mark as COMPLETED
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <Lock className="w-4 h-4 text-emerald-600" />
                      <span>
                        Lifecycle Locked ({selectedTicket.status}) — completed and closed orders are read-only.
                      </span>
                    </div>
                  </div>
                )}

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

      {/* 5. LIGHTBOX FULL SCREEN PREVIEW (Requirement 1: Exact Binary Document Retrieval) */}
      {isLightboxOpen && selectedTicket && (
        <div className="fixed inset-0 z-50 flex justify-center bg-black/95 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="relative w-full flex flex-col items-center rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-5xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            {/* Top Toolbar */}
            <div className="w-full flex items-center justify-between text-white pb-3 px-2">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-rose-500" />
                <span className="font-bold text-sm truncate max-w-md">{selectedTicket.file_name}</span>
                <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950 px-2 py-0.5 rounded border border-emerald-800">
                  {selectedTicket.file_type === 'pdf' ? 'PDF Document' : 'High-Res Script Image'}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <a
                  href={api.getTicketAttachmentUrl(selectedTicket.id)}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Open in Tab</span>
                </a>
                <a
                  href={api.getTicketAttachmentUrl(selectedTicket.id, true)}
                  download={selectedTicket.file_name}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-md"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download File</span>
                </a>
                <button
                  type="button"
                  onClick={() => setIsLightboxOpen(false)}
                  className="p-1.5 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full cursor-pointer transition-colors ml-2"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Document Content */}
            <div className="w-full max-h-[82dvh] overflow-auto flex items-center justify-center rounded-xl bg-slate-900 border border-slate-800 p-2">
              {selectedTicket.file_type === 'pdf' || selectedTicket.file_name?.toLowerCase().endsWith('.pdf') ? (
                <div className="w-full h-[80vh] rounded-lg overflow-hidden bg-white">
                  <iframe
                    src={api.getTicketAttachmentUrl(selectedTicket.id)}
                    title={`Prescription Full Preview ${selectedTicket.file_name}`}
                    className="w-full h-full border-0"
                  />
                </div>
              ) : (
                <img
                  src={api.getTicketAttachmentUrl(selectedTicket.id)}
                  alt="Full Prescription View"
                  loading="lazy"
                  decoding="async"
                  style={{ transform: `scale(${zoomLevel}) rotate(${rotation}deg)` }}
                  className="max-h-[80dvh] w-auto object-contain rounded-lg"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* 6. REJECTION MODAL */}
      {showRejectModal && selectedTicket && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-950/80 backdrop-blur-sm items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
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

      {/* 7. PACK MEDICATION MODAL */}
      {showPackModal && selectedTicket && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-950/80 backdrop-blur-sm items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-emerald-800 font-bold text-base">
                <Package className="w-5 h-5 text-emerald-600" />
                <span>Pack Prescription #{selectedTicket.id}</span>
              </div>
              <button
                onClick={() => setShowPackModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-2">
              <div className="font-bold text-slate-900">Quotation Medication Checklist:</div>
              <ul className="list-disc list-inside space-y-1 text-slate-700 max-h-[120px] overflow-y-auto">
                {selectedTicket.quotation?.items?.map((it, idx) => (
                  <li key={idx}>
                    <strong>{it.quantity}x</strong> {it.medicine_name} ({it.strength || 'standard'}) · {it.dosage_form || 'Unit'}
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs text-emerald-900 space-y-1.5">
              <div className="font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                <span>Kenya PPB Good Pharmacy Practice Verification:</span>
              </div>
              <p className="text-[11px] text-emerald-800">
                Confirm medicines have been visually inspected against prescription script, expiration dates validated (&gt;6 months shelf life), and child-resistant tamper-evident seals applied.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Dispensary Packaging Notes / Batch Numbers
              </label>
              <input
                type="text"
                value={packNotes}
                onChange={(e) => setPackNotes(e.target.value)}
                placeholder="e.g. Batch #BN-9042, Sealed in tamper-evident bag #TB-481"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-1 focus:ring-emerald-600 focus:outline-none text-slate-800"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowPackModal(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isPacking}
                onClick={handleConfirmPack}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer flex items-center gap-1.5 shadow-sm"
              >
                <PackageCheck className="w-4 h-4" />
                <span>{isPacking ? 'Packing...' : 'Confirm Packed & Sealed'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 8. ATTACH COURIER RIDER MODAL */}
      {showCourierModal && selectedTicket && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-950/80 backdrop-blur-sm items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-purple-900 font-bold text-base">
                <Truck className="w-5 h-5 text-purple-600" />
                <span>Attach Courier Rider &amp; Dispatch</span>
              </div>
              <button
                onClick={() => setShowCourierModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-purple-50 rounded-xl border border-purple-200 text-xs space-y-1.5 text-purple-950">
              <div>
                <strong>Destination:</strong> {selectedTicket.delivery_address || 'Customer Delivery Destination'}
              </div>
              <div>
                <strong>Client:</strong> {selectedTicket.customer_name} ({selectedTicket.customer_phone})
              </div>
              <div>
                <strong>Estimated Distance:</strong> ~{selectedTicket.distance_km || 4.2} km road routing
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Select Authorized Pharmaceutical Courier Rider <span className="text-purple-600">*</span>
              </label>
              <select
                value={selectedCourierId}
                onChange={(e) => setSelectedCourierId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-1 focus:ring-purple-600 focus:outline-none text-slate-800 bg-white cursor-pointer"
              >
                {availableCouriers.length === 0 ? (
                  <option value="">No couriers available</option>
                ) : (
                  availableCouriers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name}
                      {c.phone ? ` — ${c.phone}` : ''}
                      {c.vehicle_registration ? ` · ${c.vehicle_registration}` : ''}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Rider Dispatch Instructions / Special Handling Notes
              </label>
              <textarea
                rows={2}
                value={courierDispatchNotes}
                onChange={(e) => setCourierDispatchNotes(e.target.value)}
                placeholder="e.g. Fragile glass syrup bottles, keep cold pack upright, call client upon arrival at security gate."
                className="w-full p-2.5 border border-slate-300 rounded-xl text-xs focus:ring-1 focus:ring-purple-600 focus:outline-none text-slate-800"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowCourierModal(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isAttachingCourier || !selectedCourierId}
                onClick={handleConfirmAttachCourier}
                className="px-4 py-2 bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer flex items-center gap-1.5 shadow-sm"
              >
                <Truck className="w-4 h-4" />
                <span>{isAttachingCourier ? 'Dispatching...' : 'Confirm Dispatch & Assign Courier'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 9. SELF-PICKUP CLIENT VALIDATION FRAMEWORK MODAL (PPB GPP) */}
      {showPickupValidationModal && selectedTicket && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-950/80 backdrop-blur-sm items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-teal-900 font-bold text-base">
                <ShieldCheck className="w-5 h-5 text-teal-600" />
                <span>PPB GPP Self-Pickup Client Validation</span>
              </div>
              <button
                onClick={() => setShowPickupValidationModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-teal-50 rounded-xl border border-teal-200 text-xs text-teal-950 space-y-1">
              <div className="font-bold flex items-center gap-1">
                <BadgeCheck className="w-4 h-4 text-teal-700" />
                <span>Kenya Pharmacy &amp; Poisons Board Dispensary Handover Rule:</span>
              </div>
              <p className="text-[11px] text-teal-800">
                To prevent dispensing errors or diversion, verify the patient’s 6-digit confirmation token and inspect their legal identification document prior to releasing medication.
              </p>
            </div>

            {/* Verification Code PIN Input */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800 flex items-center gap-1">
                  <KeyRound className="w-3.5 h-3.5 text-teal-600" />
                  <span>6-Digit Pickup Verification Code (PIN) <span className="text-rose-600">*</span></span>
                </label>
                <span className="text-[10px] text-slate-500 font-mono">
                  Token on record: <strong>{selectedTicket.pickup_verification_code || '---'}</strong>
                </span>
              </div>
              <input
                type="text"
                maxLength={6}
                value={enteredPickupPin}
                onChange={(e) => setEnteredPickupPin(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="Enter 6-digit code presented by client (e.g. 849210)"
                className="w-full px-3 py-2.5 border-2 border-slate-300 rounded-xl text-center text-sm font-mono tracking-widest font-bold focus:border-teal-600 focus:outline-none text-slate-900"
              />
              {enteredPickupPin.trim().length === 6 && (
                <div className={`text-[11px] font-semibold flex items-center gap-1 ${
                  enteredPickupPin.trim() === (selectedTicket.pickup_verification_code || '').trim() || (isTestModeAllowed() && enteredPickupPin.trim() === '123456')
                    ? 'text-emerald-700'
                    : 'text-rose-600'
                }`}>
                  {enteredPickupPin.trim() === (selectedTicket.pickup_verification_code || '').trim() || (isTestModeAllowed() && enteredPickupPin.trim() === '123456') ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>✓ PIN Verified: Matches patient’s authenticated pickup token.</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-3.5 h-3.5 text-rose-600" />
                      <span>PIN does not match the patient’s record. Please confirm code with the client.</span>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* National ID / Passport Number */}
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Client National ID / Passport Number <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                value={collectorNationalId}
                onChange={(e) => setCollectorNationalId(e.target.value)}
                placeholder="e.g. 28491024 or Passport A1234567"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-1 focus:ring-teal-600 focus:outline-none text-slate-800 font-mono"
                required
              />
            </div>

            {/* Collector Full Name */}
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Collector Full Name (Patient or Authorized Caregiver) <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                value={collectorName}
                onChange={(e) => setCollectorName(e.target.value)}
                placeholder="e.g. Ian Mwangi"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-1 focus:ring-teal-600 focus:outline-none text-slate-800"
                required
              />
            </div>

            {/* Pharmacist GPP Physical Inspection Checkbox */}
            <div className="flex items-start gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
              <input
                type="checkbox"
                id="gppInspectionCheck"
                checked={gppPharmacistChecked}
                onChange={(e) => setGppPharmacistChecked(e.target.checked)}
                className="mt-0.5 w-4 h-4 text-teal-600 rounded border-slate-300 focus:ring-teal-500 cursor-pointer"
              />
              <label htmlFor="gppInspectionCheck" className="text-[11px] text-slate-700 leading-tight cursor-pointer">
                <strong>Pharmacist Physical Inspection Declaration:</strong> I, <strong>{currentUser.name}</strong>, certify that I have physically inspected the collector’s legal identification and confirmed their authorization to collect this prescription consignment.
              </label>
            </div>

            {/* Handover Notes */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Dispensary Handover Remarks (Optional)
              </label>
              <input
                type="text"
                value={pharmacistPickupNotes}
                onChange={(e) => setPharmacistPickupNotes(e.target.value)}
                placeholder="e.g. Handed over at main dispensary counter. Dosage counselled."
                className="w-full px-3 py-1.5 border border-slate-300 rounded-xl text-xs focus:ring-1 focus:ring-teal-600 focus:outline-none text-slate-800"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowPickupValidationModal(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  isValidatingPickup ||
                  !enteredPickupPin.trim() ||
                  !collectorNationalId.trim() ||
                  collectorNationalId.trim().length < 4 ||
                  !gppPharmacistChecked
                }
                onClick={handleConfirmSelfPickupValidation}
                className="px-4 py-2 bg-teal-800 hover:bg-teal-900 disabled:opacity-50 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer flex items-center gap-1.5 shadow-sm"
              >
                <ShieldCheck className="w-4 h-4 text-emerald-300" />
                <span>{isValidatingPickup ? 'Validating...' : 'Verify Client & Hand Over Consignment'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 10. PLACE TICKET ON HOLD MODAL */}
      {showHoldModal && selectedTicket && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-950/80 backdrop-blur-sm items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-orange-900 font-bold text-base">
                <PauseCircle className="w-5 h-5 text-orange-600" />
                <span>Place Ticket #{selectedTicket.id} On Hold</span>
              </div>
              <button
                onClick={() => setShowHoldModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Record a clinical or operational reason for placing this prescription ticket on hold (e.g. awaiting doctor callback, patient requested delayed dispatch, or lab investigation pending).
            </p>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Clinical / Operational Hold Reason <span className="text-rose-600">*</span>
              </label>
              <textarea
                rows={3}
                value={holdReason}
                onChange={(e) => setHoldReason(e.target.value)}
                placeholder="e.g. Awaiting physician clarification on paediatric dosage; patient requested delivery next Monday."
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-1 focus:ring-orange-600 focus:outline-none text-slate-800"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowHoldModal(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isHolding || !holdReason.trim()}
                onClick={handleHoldTicket}
                className="px-4 py-2 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer flex items-center gap-1.5 shadow-sm"
              >
                <PauseCircle className="w-4 h-4" />
                <span>{isHolding ? 'Holding...' : 'Confirm Hold Status'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* 11. VALIDATE RIDER DISPATCH OTP MODAL */}
      {showDispatchOtpModal && selectedTicket && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-950/80 backdrop-blur-sm items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-cyan-900 font-bold text-base">
                <KeyRound className="w-5 h-5 text-cyan-600" />
                <span>Validate Rider Dispatch OTP</span>
              </div>
              <button
                onClick={() => setShowDispatchOtpModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-cyan-50 rounded-xl border border-cyan-200 text-xs text-cyan-950 space-y-1">
              <div><strong>Ticket:</strong> {selectedTicket.ticket_number}</div>
              <div><strong>Courier Rider:</strong> {selectedTicket.assigned_courier_name || 'Assigned Rider'}</div>
              <div>
                <strong>Active Rider Handover OTP:</strong>{' '}
                <span className="font-mono font-bold px-2 py-0.5 rounded bg-white border border-cyan-300">
                  {selectedTicket.dispatch_pickup_code || 'Not generated'}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Enter 4-Digit Rider Dispatch Handover OTP <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                maxLength={6}
                value={enteredDispatchOtp}
                onChange={(e) => setEnteredDispatchOtp(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="Enter 4-digit OTP confirmed with rider"
                className="w-full px-3 py-2.5 border-2 border-slate-300 rounded-xl text-center text-base font-mono tracking-widest font-bold focus:border-cyan-600 focus:outline-none text-slate-900"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={isGeneratingOtp}
                onClick={handleGenerateDispatchOtp}
                className="px-3 py-2 text-xs font-semibold text-cyan-800 bg-cyan-50 hover:bg-cyan-100 border border-cyan-200 rounded-xl cursor-pointer"
              >
                {selectedTicket.dispatch_pickup_code ? 'Regenerate OTP' : 'Generate OTP'}
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowDispatchOtpModal(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isValidatingDispatchOtp || !enteredDispatchOtp.trim()}
                  onClick={handleConfirmValidateDispatchOtp}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer flex items-center gap-1.5 shadow-sm"
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>{isValidatingDispatchOtp ? 'Validating...' : 'Confirm & Release Goods'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* 12. ADMIN EXCEPTION COMPLETION AUDIT MODAL */}
      {showExceptionModal && selectedTicket && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-950/80 backdrop-blur-sm items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-6 space-y-4 shadow-2xl rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-amber-900 font-bold text-base">
                <ShieldAlert className="w-5 h-5 text-amber-600" />
                <span>Authorized Completion Exception</span>
              </div>
              <button
                type="button"
                onClick={() => setShowExceptionModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Standard payment or handover verification is incomplete for Ticket #{selectedTicket.id}. Enter a mandatory audit justification to complete under administrative authority.
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Audit Justification Reason *
              </label>
              <textarea
                rows={3}
                value={exceptionReason}
                onChange={(e) => setExceptionReason(e.target.value)}
                placeholder="e.g. Manual corporate reconciliation confirmed & client signed counter receipt."
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-1 focus:ring-amber-600 focus:outline-none text-slate-800"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowExceptionModal(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isCompletingException || exceptionReason.trim().length < 5}
                onClick={handleConfirmExceptionComplete}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs cursor-pointer"
              >
                {isCompletingException ? 'Recording Exception...' : 'Confirm & Complete Ticket'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
