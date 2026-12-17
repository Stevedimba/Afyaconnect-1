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
  Paperclip,
  CornerDownLeft,
  File,
  Download,
  Image as ImageIcon,
  Trash2,
  Key,
  RefreshCw,
} from 'lucide-react';
import {
  PrescriptionUploadSubmission,
  PrescriptionTicket,
  PrescriptionTicketStatus,
  PharmacyTenant,
  CustomerProfile,
  CustomerDependant,
  CustomerOrder,
  DeliveryTask,
  UserSession,
  ConsultationPrescriptionPdfRecord,
  PrescriptionFulfilmentRequest,
} from '../../types';
import { api } from '../../services/api';
import { KlinikPaymentDetailsCard } from './KlinikPaymentDetailsCard';
import {
  deriveAuthoritativeLifecycleState,
  getCustomerLifecycleBadgeClass,
} from '../../utils/orderLifecycle';
import { ContextualPrivacyNoticeCard } from './ContextualPrivacyNoticeCard';
import {
  useCreateForm,
  sanitizeFriendlyErrorMessage,
  emitAppToast,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface CustomerPrescriptionUploadViewProps {
  customer: CustomerProfile | null;
  currentUser: UserSession;
  allPharmacies: PharmacyTenant[];
  selectedPharmacy: PharmacyTenant | null;
  initialMode?: 'upload' | 'history';
  targetTicketId?: string;
  onNavigate: (tabId: string, options?: any) => void;
}

export const CustomerPrescriptionUploadView: React.FC<CustomerPrescriptionUploadViewProps> = ({
  customer,
  currentUser,
  allPharmacies,
  selectedPharmacy,
  initialMode,
  targetTicketId,
  onNavigate,
}) => {
  const [prescriptions, setPrescriptions] = useState<PrescriptionUploadSubmission[]>([]);
  const [tickets, setTickets] = useState<PrescriptionTicket[]>([]);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [deliveryTasks, setDeliveryTasks] = useState<DeliveryTask[]>([]);
  const [dependants, setDependants] = useState<CustomerDependant[]>([]);
  const [digitalPrescriptions, setDigitalPrescriptions] = useState<ConsultationPrescriptionPdfRecord[]>([]);
  const [fulfilmentRequests, setFulfilmentRequests] = useState<PrescriptionFulfilmentRequest[]>([]);
  const [activeTab, setActiveTab] = useState<'upload' | 'history' | 'digital'>(
    targetTicketId ? 'history' : initialMode || 'upload'
  );
  const [selectedTicketForReview, setSelectedTicketForReview] = useState<PrescriptionTicket | null>(null);
  const [remotePharmacies, setRemotePharmacies] = useState<PharmacyTenant[]>([]);
  const [pharmaciesLoading, setPharmaciesLoading] = useState(false);

  const isActiveApprovedPharmacy = (p: PharmacyTenant) => {
    const st = String(p.status || '').trim().toLowerCase();
    const appSt = String(p.approval_status || '').trim().toLowerCase();
    return (
      Boolean(p.id) &&
      (p.facility_type || 'pharmacy') !== 'professional_centre' &&
      st === 'active' &&
      (!appSt || appSt === 'approved')
    );
  };

  const availablePharmacies = React.useMemo(() => {
    const byId = new Map<string, PharmacyTenant>();
    for (const p of remotePharmacies) {
      if (isActiveApprovedPharmacy(p)) byId.set(p.id, p);
    }
    for (const p of allPharmacies) {
      if (isActiveApprovedPharmacy(p) && !byId.has(p.id)) {
        byId.set(p.id, p);
      }
    }
    return Array.from(byId.values());
  }, [remotePharmacies, allPharmacies]);

  const [shareRxTarget, setShareRxTarget] = useState<ConsultationPrescriptionPdfRecord | null>(null);
  const [sharePharmacyId, setSharePharmacyId] = useState<string>(
    allPharmacies.find((p) => isActiveApprovedPharmacy(p))?.id || ''
  );
  const [sharePharmacySearch, setSharePharmacySearch] = useState('');
  const [shareMode, setShareMode] = useState<'delivery' | 'collection'>('delivery');
  const [shareAddress, setShareAddress] = useState(customer?.physical_address || `${customer?.town || 'Westlands'}, ${customer?.county || 'Nairobi'}`);
  const [shareConsent, setShareConsent] = useState(false);
  const [sharingRx, setSharingRx] = useState(false);

  // Upload Form State
  const [patientTarget, setPatientTarget] = useState<'self' | string>('self');
  const [targetPharmacyId, setTargetPharmacyId] = useState<string>(
    selectedPharmacy?.id || customer?.preferred_pharmacy_id || availablePharmacies[0]?.id || ''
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

  // Patient Clarification Reply State
  const [showReplyComposer, setShowReplyComposer] = useState(false);
  const [patientReplyText, setPatientReplyText] = useState('');
  const [patientReplyAttachment, setPatientReplyAttachment] = useState<string | null>(null);
  const [patientReplyAttachmentName, setPatientReplyAttachmentName] = useState<string | null>(null);
  const [patientReplyAttachmentType, setPatientReplyAttachmentType] = useState<string | null>(null);
  const [isReviewingReply, setIsReviewingReply] = useState(false);
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);
  const [replyConfirmation, setReplyConfirmation] = useState<{
    timestamp: string;
    message: string;
    ticketId: string;
    pharmacyName: string;
  } | null>(null);

  // Simulated SMS Notification banner
  const [simulatedSms, setSimulatedSms] = useState<{ phone: string; message: string; timestamp: string } | null>(null);

  // M-Pesa phone for quotation approval
  const [mpesaPhone, setMpesaPhone] = useState(customer?.phone || '+254 7');
  const [isPayingQuote, setIsPayingQuote] = useState(false);

  // Lightbox prescription preview
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [isGeneratingTicketOtp, setIsGeneratingTicketOtp] = useState(false);

  const uploadFormHook = useCreateForm<'targetPharmacyId' | 'fileData' | 'deliveryAddress'>();
  const shareFormHook = useCreateForm<'sharePharmacyId' | 'shareAddress' | 'shareConsent'>();

  useEffect(() => {
    if (targetTicketId) {
      setActiveTab('history');
    } else if (initialMode) {
      setActiveTab(initialMode);
    }
  }, [initialMode, targetTicketId]);

  useEffect(() => {
    loadPrescriptionData();
  }, [currentUser.id]);

  useEffect(() => {
    let mounted = true;
    setPharmaciesLoading(true);
    api
      .getCustomerPharmacies()
      .then((list) => {
        if (mounted && Array.isArray(list)) {
          setRemotePharmacies(list);
        }
      })
      .catch((err) => {
        console.error('[CustomerPrescriptionUploadView] Failed to fetch active approved pharmacies:', err);
      })
      .finally(() => {
        if (mounted) setPharmaciesLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (selectedPharmacy?.id) {
      setTargetPharmacyId(selectedPharmacy.id);
    }
  }, [selectedPharmacy?.id]);

  useEffect(() => {
    if (availablePharmacies.length === 0) return;
    setTargetPharmacyId((prev) => {
      if (prev && availablePharmacies.some((p) => p.id === prev)) return prev;
      return (
        (selectedPharmacy?.id && availablePharmacies.some((p) => p.id === selectedPharmacy.id)
          ? selectedPharmacy.id
          : undefined) ||
        (customer?.preferred_pharmacy_id && availablePharmacies.some((p) => p.id === customer.preferred_pharmacy_id)
          ? customer.preferred_pharmacy_id
          : undefined) ||
        availablePharmacies[0].id
      );
    });
    setSharePharmacyId((prev) =>
      prev && availablePharmacies.some((p) => p.id === prev) ? prev : availablePharmacies[0].id
    );
  }, [availablePharmacies, selectedPharmacy?.id, customer?.preferred_pharmacy_id]);

  useEffect(() => {
    if (targetTicketId && tickets.length > 0) {
      const matched = tickets.find(
        (t) =>
          t.id === targetTicketId ||
          t.ticket_number === targetTicketId ||
          t.order_id === targetTicketId
      );
      if (matched) {
        setSelectedTicketForReview(matched);
        setActiveTab('history');
      }
    }
  }, [targetTicketId, tickets]);

  const loadPrescriptionData = async () => {
    setErrorMessage(null);
    try {
      const [rxList, tktRes, deps, ordList, taskList, digitalRes] = await Promise.all([
        api.getCustomerPrescriptions(currentUser.id),
        api.getPrescriptionTickets(undefined, currentUser.id),
        api.getCustomerDependants(currentUser.id),
        api.getCustomerOrders(currentUser.id),
        api.getDeliveryTasks(),
        api.getCustomerConsultationPrescriptions(currentUser.id),
      ]);
      setPrescriptions(rxList);
      const tktList: PrescriptionTicket[] = tktRes.tickets || [];
      setTickets(tktList);
      setDependants(deps);
      setOrders(Array.isArray(ordList) ? ordList : []);
      setDeliveryTasks(Array.isArray(taskList) ? taskList : []);
      setDigitalPrescriptions(digitalRes.prescriptions || []);
      setFulfilmentRequests(digitalRes.fulfilment_requests || []);

      if (tktList.length > 0) {
        const deepLinked = targetTicketId
          ? tktList.find((t) => t.id === targetTicketId || t.ticket_number === targetTicketId || t.order_id === targetTicketId)
          : undefined;
        const quotedTkt =
          deepLinked ||
          tktList.find((t) => ['QUOTATION SENT', 'CUSTOMER REVIEW', 'ACCEPTED', 'PAYMENT PENDING'].includes(t.status)) ||
          tktList[0];
        setSelectedTicketForReview(quotedTkt);
      }
    } catch (err) {
      console.error('Failed to load prescriptions:', err);
      setErrorMessage('Unable to connect to AfyaConnect services. Please check your connection and try again.');
    }
  };

  const handleDownloadDigitalRxPdf = async (rx: ConsultationPrescriptionPdfRecord) => {
    try {
      await api.downloadPrescriptionPdf(rx.id, rx.pdf_file_name || `${rx.prescription_reference}.pdf`);
      emitAppToast(`Successfully downloaded prescription ${rx.prescription_reference}`, 'success');
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message) || 'Authentication required / download failed.';
      setErrorMessage(msg);
      emitAppToast(msg, 'error');
    }
  };

  const handleShareRxWithPharmacy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shareRxTarget) return;
    const ok = shareFormHook.validateFields([
      {
        field: 'sharePharmacyId',
        value: sharePharmacyId,
        required: true,
        requiredMessage: 'Please choose a pharmacy to fulfil this prescription.',
      },
      ...(shareMode === 'delivery'
        ? [{ field: 'shareAddress' as const, value: shareAddress, required: true }]
        : []),
      {
        field: 'shareConsent',
        value: shareConsent,
        custom: (val) =>
          !val ? 'Please confirm consent to share this prescription document with the selected pharmacy.' : null,
      },
    ]);
    if (!ok) return;

    setSharingRx(true);
    setErrorMessage(null);
    try {
      await shareFormHook.runSubmit(async () => {
        const res = await api.sharePrescriptionWithPharmacy(
          shareRxTarget.id,
          {
            pharmacy_id: sharePharmacyId,
            consent_granted: true,
            fulfilment_mode: shareMode,
            delivery_address: shareMode === 'delivery' ? shareAddress.trim() : undefined,
          },
          currentUser.id
        );
        setUploadNotice(res.message);
        emitAppToast(res.message || 'Prescription shared with pharmacy.', 'success');
        setShareRxTarget(null);
        setShareConsent(false);
        shareFormHook.resetFormState();
        await loadPrescriptionData();
      });
    } finally {
      setSharingRx(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    uploadFormHook.clearFieldError('fileData');
    const reader = new FileReader();
    reader.onload = () => {
      setFileData(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitPrescription = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = uploadFormHook.validateFields([
      {
        field: 'targetPharmacyId',
        value: targetPharmacyId,
        required: true,
        requiredMessage: 'Please choose a recipient pharmacy.',
      },
      {
        field: 'fileData',
        value: fileData,
        required: true,
        requiredMessage: 'Please select or capture a prescription image or PDF first.',
      },
      ...(deliveryType === 'delivery'
        ? [{ field: 'deliveryAddress' as const, value: deliveryAddress, required: true }]
        : []),
    ]);
    if (!ok) return;

    setIsUploading(true);
    setErrorMessage(null);
    try {
      await uploadFormHook.runSubmit(async () => {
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
          file_url: fileData!,
          file_name: fileName || 'prescription-upload.png',
          file_type: fileName?.toLowerCase().endsWith('.pdf') ? 'pdf' : 'image',
          delivery_type: deliveryType,
          delivery_address: deliveryType === 'delivery' ? deliveryAddress.trim() : undefined,
          customer_notes: customerNotes,
          allow_generic: allowGeneric,
        });

        const newTicket = ticketRes.ticket;
        setTickets((prev) => [newTicket, ...prev]);
        setSelectedTicketForReview(newTicket);

        setActiveTab('history');
        const msg = `Prescription Ticket #${newTicket.id} created! The pharmacy dispensary has been notified with a NEW TICKET alert to prepare your itemised quotation.`;
        setUploadNotice(msg);
        emitAppToast(`Prescription Ticket #${newTicket.id} submitted successfully.`, 'success');

        // Simulate SMS alert to customer
        setSimulatedSms({
          phone: newTicket.customer_phone,
          message: `AfyaConnect: Prescription Ticket #${newTicket.id} submitted to ${newTicket.pharmacy_name}. Status: NEW – AWAITING PHARMACY RESPONSE. We will alert you once the quotation is prepared.`,
          timestamp: new Date().toLocaleTimeString(),
        });

        setFileData(null);
        setFileName(null);
        setCustomerNotes('');
        uploadFormHook.resetFormState();
        setTimeout(() => setUploadNotice(null), 8000);
      });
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
      const msg = sanitizeFriendlyErrorMessage(err?.message) || 'Failed to accept quotation.';
      setErrorMessage(msg);
      emitAppToast(msg, 'error');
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
      const msg = sanitizeFriendlyErrorMessage(err?.message) || 'Failed to send clarification.';
      setErrorMessage(msg);
      emitAppToast(msg, 'error');
    } finally {
      setIsSendingClarification(false);
    }
  };

  // Patient Reply: Attachment Handler
  const handleReplyFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setErrorMessage('Attachment exceeds 10MB limit. Please upload a smaller image or PDF document.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPatientReplyAttachment(reader.result as string);
      setPatientReplyAttachmentName(file.name);
      setPatientReplyAttachmentType(file.type.includes('pdf') ? 'pdf' : 'image');
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveReplyAttachment = () => {
    setPatientReplyAttachment(null);
    setPatientReplyAttachmentName(null);
    setPatientReplyAttachmentType(null);
  };

  // Patient Reply: Submit Clarification Response to Pharmacist
  const handlePatientSubmitReply = async (ticketId: string) => {
    if (!patientReplyText.trim()) {
      setErrorMessage('Please type a response message for the pharmacist before submitting.');
      return;
    }
    setIsSubmittingReply(true);
    setErrorMessage(null);
    try {
      const res = await api.sendTicketClarification(ticketId, {
        sender_role: 'patient',
        sender_id: currentUser.id,
        sender_name: customer?.name || currentUser.name,
        message: patientReplyText.trim(),
        attachment_url: patientReplyAttachment || undefined,
        attachment_name: patientReplyAttachmentName || undefined,
        attachment_type: patientReplyAttachmentType || undefined,
      });

      setSelectedTicketForReview(res.ticket);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));

      const submissionDate = new Date().toLocaleString('en-KE', {
        dateStyle: 'medium',
        timeStyle: 'short',
      });

      setReplyConfirmation({
        timestamp: submissionDate,
        message: patientReplyText.trim(),
        ticketId: res.ticket.id,
        pharmacyName: res.ticket.pharmacy_name,
      });

      setPatientReplyText('');
      setPatientReplyAttachment(null);
      setPatientReplyAttachmentName(null);
      setPatientReplyAttachmentType(null);
      setShowReplyComposer(false);
      setIsReviewingReply(false);

      setUploadNotice(`Response successfully delivered to ${res.ticket.pharmacy_name}. Status updated to "PATIENT RESPONDED – AWAITING PHARMACIST REVIEW".`);
      setTimeout(() => setUploadNotice(null), 6000);
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message) || 'Failed to submit response to the pharmacist. Please retry.';
      setErrorMessage(msg);
      emitAppToast(msg, 'error');
    } finally {
      setIsSubmittingReply(false);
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
      const msg = sanitizeFriendlyErrorMessage(err?.message) || 'Failed to decline quotation.';
      setErrorMessage(msg);
      emitAppToast(msg, 'error');
    } finally {
      setIsDecliningQuote(false);
    }
  };

  // 4. Pay via M-Pesa STK Simulator
  const handleSimulatePayment = async (ticketId: string) => {
    setIsPayingQuote(true);
    try {
      const paymentRef = `MPESA-${Date.now()}`;
      const res = await api.updatePrescriptionTicketStatus(ticketId, {
        status: 'PAID',
        payment_reference: paymentRef,
        payment_method: 'mpesa',
        user_name: customer?.name || currentUser.name,
        user_role: 'customer',
        comments: `Customer paid KES ${selectedTicketForReview?.quotation?.grand_total_kes.toLocaleString()} via M-Pesa Paybill 756756 (A/c 500467). Mobile: ${mpesaPhone}`,
      });

      setSelectedTicketForReview(res.ticket);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));

      setSimulatedSms({
        phone: res.ticket.customer_phone,
        message: `AfyaConnect: Payment confirmed for Ticket #${res.ticket.id}. Receipt: ${paymentRef}. Pharmacy is dispensing your medication.`,
        timestamp: new Date().toLocaleTimeString(),
      });

      setUploadNotice(`Payment confirmed! The dispensary will now dispense and prepare your order.`);
      setTimeout(() => setUploadNotice(null), 5000);
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message) || 'Payment processing failed.';
      setErrorMessage(msg);
      emitAppToast(msg, 'error');
    } finally {
      setIsPayingQuote(false);
    }
  };

  // 5. Pay via Diamond Trust Bank (DTB) confirmation
  const handleBankPaymentConfirmation = async (ticketId: string, bankReference: string) => {
    setIsPayingQuote(true);
    try {
      const res = await api.updatePrescriptionTicketStatus(ticketId, {
        status: 'PAID',
        payment_reference: `DTB-${bankReference}`,
        payment_method: 'bank',
        user_name: customer?.name || currentUser.name,
        user_role: 'customer',
        comments: `Customer paid KES ${selectedTicketForReview?.quotation?.grand_total_kes.toLocaleString()} via Diamond Trust Bank (DTB Greenspan A/c 0982834001). Deposit/EFT Ref: ${bankReference}`,
      });

      setSelectedTicketForReview(res.ticket);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));

      setSimulatedSms({
        phone: res.ticket.customer_phone,
        message: `AfyaConnect: Bank transfer payment received for Ticket #${res.ticket.id} (Ref: ${bankReference}). Pharmacy dispensary will prepare your order.`,
        timestamp: new Date().toLocaleTimeString(),
      });

      setUploadNotice(`Bank payment confirmed! The dispensary will now dispense and fulfill your prescription.`);
      setTimeout(() => setUploadNotice(null), 5000);
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message) || 'Bank payment processing failed.';
      setErrorMessage(msg);
      emitAppToast(msg, 'error');
    } finally {
      setIsPayingQuote(false);
    }
  };

  // 6. Customer generates Delivery Confirmation OTP to give to rider
  const handleGenerateTicketDeliveryOtp = async (ticketId: string) => {
    setIsGeneratingTicketOtp(true);
    setErrorMessage(null);
    try {
      const res = await api.generateTicketDeliveryOtp(ticketId, {
        user_name: customer?.name || currentUser.name,
        user_role: 'customer',
      });
      setSelectedTicketForReview(res.ticket);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
      setUploadNotice(
        `Delivery Confirmation OTP (${res.delivery_otp}) generated! Share this 6-digit code with your rider only when confirming successful delivery.`
      );
      setTimeout(() => setUploadNotice(null), 7000);
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message) || 'Failed to generate Delivery Confirmation OTP.';
      setErrorMessage(msg);
      emitAppToast(msg, 'error');
    } finally {
      setIsGeneratingTicketOtp(false);
    }
  };

  // 7. Customer generates or refreshes In-Store Pickup PIN
  const handleGenerateTicketPickupOtp = async (ticketId: string) => {
    setIsGeneratingTicketOtp(true);
    setErrorMessage(null);
    try {
      const res = await api.generateTicketPickupOtp(ticketId, {
        user_name: customer?.name || currentUser.name,
        user_role: 'customer',
      });
      setSelectedTicketForReview(res.ticket);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
      setUploadNotice(
        `In-Store Pickup PIN (${res.pickup_verification_code}) ready. Present this 6-digit code at ${res.ticket.pharmacy_name} counter.`
      );
      setTimeout(() => setUploadNotice(null), 7000);
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message) || 'Failed to generate In-Store Pickup PIN.';
      setErrorMessage(msg);
      emitAppToast(msg, 'error');
    } finally {
      setIsGeneratingTicketOtp(false);
    }
  };

  const getTicketLifecycle = (tkt: PrescriptionTicket) => {
    const rxMatch = prescriptions.find((p) => p.id === tkt.id || p.prescription_number === tkt.ticket_number);
    const ordMatch = orders.find((o) => o.id === tkt.order_id || o.ticket_id === tkt.id || o.prescription_id === tkt.id);
    const taskMatch = deliveryTasks.find(
      (d) => d.id === tkt.delivery_task_id || d.prescription_id === tkt.id || (tkt.order_id && d.order_id === tkt.order_id)
    );
    return deriveAuthoritativeLifecycleState({
      ticket: tkt,
      order: ordMatch,
      deliveryTask: taskMatch,
      prescriptionUpload: rxMatch,
    });
  };

  const getStatusBadge = (ticket: PrescriptionTicket) => {
    const lc = getTicketLifecycle(ticket);
    return (
      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${getCustomerLifecycleBadgeClass(lc.tone)}`}>
        {lc.customerLabel}
      </span>
    );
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
    payment_status: p.payment_status,
    status: (p.status === 'completed' || p.status === 'delivered'
      ? 'COMPLETED'
      : p.status === 'out_for_delivery'
      ? 'OUT FOR DELIVERY'
      : p.status === 'ready_for_collection'
      ? 'READY FOR COLLECTION'
      : p.status === 'processing'
      ? 'PROCESSING'
      : p.status === 'paid' || p.status === 'approved' || p.payment_status === 'paid' || p.payment_status === 'verified'
      ? 'PAID'
      : p.status === 'quoted'
      ? 'QUOTATION SENT'
      : 'NEW – AWAITING PHARMACY RESPONSE') as PrescriptionTicketStatus,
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

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setActiveTab('upload')}
            className={`py-2 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'upload'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            + Upload New Prescription
          </button>
          <button
            onClick={() => setActiveTab('digital')}
            className={`py-2 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'digital'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Digital Consultation Rx ({digitalPrescriptions.length})
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`py-2 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'history'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            My Prescription Tickets ({activeTicketsList.length})
          </button>
        </div>
      </div>

      <ContextualPrivacyNoticeCard
        touchpoint="prescription_upload"
        facilityId={targetPharmacyId}
        facilityName={availablePharmacies.find((p) => p.id === targetPharmacyId)?.name || allPharmacies.find((p) => p.id === targetPharmacyId)?.name}
      />

      {uploadNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{uploadNotice}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={loadPrescriptionData}
            className="px-3 py-1 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-semibold cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* TAB 1: UPLOAD PRESCRIPTION */}
      {activeTab === 'upload' && (
        <form ref={uploadFormHook.formRef} onSubmit={handleSubmitPrescription} noValidate className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
          <div className="border-b border-slate-100 pb-4">
            <h3 className="text-sm font-bold text-slate-900">1. Submit Prescription to Pharmacy</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Select who the prescription is for, choose a registered pharmacy, and attach your document.
            </p>
          </div>

          <FormBannerError message={uploadFormHook.fieldErrors.form} />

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
                Recipient Pharmacy Premise *
              </label>
              <select
                name="targetPharmacyId"
                value={targetPharmacyId}
                onChange={(e) => {
                  setTargetPharmacyId(e.target.value);
                  uploadFormHook.clearFieldError('targetPharmacyId');
                }}
                className={getInputErrorClass(Boolean(uploadFormHook.fieldErrors.targetPharmacyId), 'w-full px-3 py-2 border rounded-xl text-xs focus:border-emerald-600 focus:outline-none')}
              >
                {availablePharmacies.length === 0 ? (
                  <option value="">
                    {pharmaciesLoading ? 'Loading active approved pharmacies...' : 'No active approved pharmacies available'}
                  </option>
                ) : (
                  availablePharmacies.map((pharm) => (
                    <option key={pharm.id} value={pharm.id}>
                      {pharm.name} – {pharm.county || 'Nairobi'} ({pharm.pharmacy_code || 'PPB Reg'})
                    </option>
                  ))
                )}
              </select>
              <FormFieldError message={uploadFormHook.fieldErrors.targetPharmacyId} />
            </div>
          </div>

          {/* Prescription File Upload */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Prescription Document / Photo (PDF, JPG, PNG) *
            </label>
            <div
              data-field="fileData"
              tabIndex={-1}
              className={`border-2 border-dashed rounded-2xl p-6 text-center transition-colors relative ${
                uploadFormHook.fieldErrors.fileData
                  ? 'border-rose-500 bg-rose-50/40'
                  : 'border-slate-300 hover:border-emerald-500 bg-slate-50/50'
              }`}
            >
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
            <FormFieldError message={uploadFormHook.fieldErrors.fileData} />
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
                onChange={(e) => {
                  setDeliveryType(e.target.value as any);
                  uploadFormHook.clearFieldError('deliveryAddress');
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:border-emerald-600 focus:outline-none bg-white"
              >
                <option value="delivery">Doorstep Delivery (Auto-calculated distance pricing)</option>
                <option value="collection">Pharmacy Self-Pickup (Free - KES 0)</option>
              </select>
            </div>
            {deliveryType === 'delivery' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Delivery Address *</label>
                <input
                  name="deliveryAddress"
                  type="text"
                  value={deliveryAddress}
                  onChange={(e) => {
                    setDeliveryAddress(e.target.value);
                    uploadFormHook.clearFieldError('deliveryAddress');
                  }}
                  placeholder="Street, Estate, House number"
                  className={getInputErrorClass(Boolean(uploadFormHook.fieldErrors.deliveryAddress), 'w-full px-3 py-2 border rounded-xl text-xs focus:border-emerald-600 focus:outline-none')}
                />
                <FormFieldError message={uploadFormHook.fieldErrors.deliveryAddress} />
              </div>
            )}
          </div>

          <div className="w-full [&>div]:items-stretch">
            <FormSubmitButton
              isSubmitting={uploadFormHook.isSubmitting || isUploading}
              isSlow={uploadFormHook.isSlow}
              label="Submit Prescription for Pharmacist Review"
              loadingLabel="Submitting to Dispensary..."
              icon={<Upload className="w-4 h-4" />}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs transition-all shadow-md cursor-pointer"
            />
          </div>
        </form>
      )}

      {/* TAB 1B: DIGITAL CONSULTATION PRESCRIPTIONS (MODULE 3) */}
      {activeTab === 'digital' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Issued Digital Consultation Prescriptions</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Download verified PDF prescriptions issued during clinical consultations or explicitly share them with a registered pharmacy of your choice. Clinical consultation notes remain private.
              </p>
            </div>
            <button
              type="button"
              onClick={loadPrescriptionData}
              className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer flex items-center gap-1.5 self-start sm:self-auto"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          </div>

          {digitalPrescriptions.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-xs text-slate-500 space-y-2">
              <FileText className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="font-semibold text-slate-800">No digital consultation prescriptions yet</div>
              <p>When a licensed prescriber issues a prescription during a consultation, it will appear here for PDF download and pharmacy fulfilment.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {digitalPrescriptions.map((rx) => {
                const shares = fulfilmentRequests.filter((f) => f.prescription_id === rx.id);
                return (
                  <div key={rx.id} className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-slate-900">{rx.prescription_reference}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-emerald-700 font-semibold">Code: {rx.verification_code}</span>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-500 tabular-nums">{new Date(rx.issued_at).toLocaleDateString()}</span>
                        </div>
                        <div className="text-xs text-slate-700">
                          <strong>{rx.practitioner_name}</strong> ({rx.practitioner_category}, Reg: {rx.practitioner_reg_number}) · {rx.facility_name}
                        </div>
                        <div className="text-[11px] text-slate-500">Indication: {rx.diagnosis_indication}</div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDownloadDigitalRxPdf(rx)}
                          className="px-3.5 py-2 border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShareRxTarget(rx);
                            setShareConsent(false);
                            setSharePharmacySearch('');
                            shareFormHook.resetFormState();
                          }}
                          className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Share with Pharmacy</span>
                        </button>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500 uppercase text-[10px]">
                            <th className="py-1.5 pr-3">Medication</th>
                            <th className="py-1.5 pr-3">Dosage</th>
                            <th className="py-1.5 pr-3">Frequency</th>
                            <th className="py-1.5 pr-3">Duration</th>
                            <th className="py-1.5 pr-3">Qty</th>
                            <th className="py-1.5">Instructions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {rx.medications.map((m, idx) => (
                            <tr key={idx}>
                              <td className="py-2 pr-3 font-semibold text-slate-900">{m.medicine_name}</td>
                              <td className="py-2 pr-3 text-slate-700">{m.dosage}</td>
                              <td className="py-2 pr-3 text-slate-700">{m.frequency}</td>
                              <td className="py-2 pr-3 text-slate-700">{m.duration}</td>
                              <td className="py-2 pr-3 tabular-nums">{m.quantity || '—'}</td>
                              <td className="py-2 text-slate-600">{m.additional_instructions || m.refill_instructions || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {shares.length > 0 && (
                      <div className="pt-3 border-t border-slate-100 space-y-2">
                        <div className="text-[11px] font-bold uppercase text-slate-500">Shared Pharmacy Fulfilment Tracking</div>
                        {shares.map((sh) => (
                          <div key={sh.id} className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                            <div>
                              <span className="font-bold text-slate-900">{sh.target_pharmacy_name}</span>
                              <span className="text-slate-500 ml-2 font-mono">({sh.request_reference})</span>
                              {sh.ticket_id && (
                                <span className="ml-2 font-mono text-[11px] text-emerald-700">Ticket: {sh.ticket_id}</span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-emerald-700 uppercase text-[11px]">{sh.status}</span>
                              <button
                                type="button"
                                onClick={() => setActiveTab('history')}
                                className="px-2.5 py-1 border border-slate-300 bg-white rounded-md text-[11px] font-semibold cursor-pointer"
                              >
                                View Ticket
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {shareRxTarget && (
            <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
              <div className="bg-white rounded-xl border border-slate-200 w-full p-6 space-y-4 shadow-xl max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
                <div className="flex items-start justify-between pb-2 border-b border-slate-200">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Share Digital Prescription with Pharmacy</h3>
                    <p className="text-xs text-slate-500">{shareRxTarget.prescription_reference} · Only prescription details are shared</p>
                  </div>
                  <button type="button" onClick={() => setShareRxTarget(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                    <XCircle className="w-5 h-5" />
                  </button>
                </div>
                <form ref={shareFormHook.formRef} onSubmit={handleShareRxWithPharmacy} noValidate className="space-y-3 text-xs">
                  <FormBannerError message={shareFormHook.fieldErrors.form} />
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Search &amp; Select Registered Pharmacy *</label>
                    <input
                      type="text"
                      value={sharePharmacySearch}
                      onChange={(e) => setSharePharmacySearch(e.target.value)}
                      placeholder="Filter pharmacy by name or county..."
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg mb-2"
                    />
                    <select
                      name="sharePharmacyId"
                      value={sharePharmacyId}
                      onChange={(e) => {
                        setSharePharmacyId(e.target.value);
                        shareFormHook.clearFieldError('sharePharmacyId');
                      }}
                      className={getInputErrorClass(Boolean(shareFormHook.fieldErrors.sharePharmacyId), 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                    >
                      {availablePharmacies
                        .filter((p) =>
                          !sharePharmacySearch.trim() ||
                          p.name.toLowerCase().includes(sharePharmacySearch.toLowerCase()) ||
                          (p.county || '').toLowerCase().includes(sharePharmacySearch.toLowerCase())
                        )
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} — {p.county || 'Nairobi'}
                          </option>
                        ))}
                    </select>
                    <FormFieldError message={shareFormHook.fieldErrors.sharePharmacyId} />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setShareMode('delivery')}
                      className={`py-2 rounded-lg border font-semibold cursor-pointer ${
                        shareMode === 'delivery' ? 'bg-emerald-50 border-emerald-600 text-emerald-900' : 'border-slate-200'
                      }`}
                    >
                      Doorstep Delivery
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShareMode('collection');
                        shareFormHook.clearFieldError('shareAddress');
                      }}
                      className={`py-2 rounded-lg border font-semibold cursor-pointer ${
                        shareMode === 'collection' ? 'bg-emerald-50 border-emerald-600 text-emerald-900' : 'border-slate-200'
                      }`}
                    >
                      Pharmacy Pickup
                    </button>
                  </div>

                  {shareMode === 'delivery' && (
                    <div>
                      <input
                        name="shareAddress"
                        type="text"
                        value={shareAddress}
                        onChange={(e) => {
                          setShareAddress(e.target.value);
                          shareFormHook.clearFieldError('shareAddress');
                        }}
                        placeholder="Delivery Address *"
                        className={getInputErrorClass(Boolean(shareFormHook.fieldErrors.shareAddress), 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                      />
                      <FormFieldError message={shareFormHook.fieldErrors.shareAddress} />
                    </div>
                  )}

                  <div>
                    <label
                      className={`flex items-start gap-2 p-3 border rounded-lg cursor-pointer ${
                        shareFormHook.fieldErrors.shareConsent
                          ? 'bg-rose-50/40 border-rose-500'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <input
                        name="shareConsent"
                        type="checkbox"
                        checked={shareConsent}
                        onChange={(e) => {
                          setShareConsent(e.target.checked);
                          shareFormHook.clearFieldError('shareConsent');
                        }}
                        className="mt-0.5"
                      />
                      <span className="text-[11px] text-slate-700">
                        I explicitly consent to share this signed digital prescription PDF ({shareRxTarget.prescription_reference}) with the selected pharmacy for medication quotation and dispensing. Private clinical consultation notes will NOT be disclosed.
                      </span>
                    </label>
                    <FormFieldError message={shareFormHook.fieldErrors.shareConsent} />
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShareRxTarget(null);
                        shareFormHook.resetFormState();
                      }}
                      className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <FormSubmitButton
                      isSubmitting={shareFormHook.isSubmitting || sharingRx}
                      isSlow={shareFormHook.isSlow}
                      label="Confirm & Share Rx"
                      loadingLabel="Sharing..."
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold cursor-pointer"
                    />
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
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
              <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center text-xs text-slate-500 space-y-3">
                <p className="font-semibold text-slate-700">No prescriptions found.</p>
                <button
                  type="button"
                  onClick={() => setActiveTab('upload')}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold cursor-pointer"
                >
                  Create Prescription
                </button>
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
                      {getStatusBadge(tkt)}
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
                      {getStatusBadge(selectedTicketForReview)}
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

                {/* CUSTOMER DELIVERY CONFIRMATION OTP OR IN-STORE PICKUP PIN */}
                {['PAID', 'PROCESSING', 'READY FOR COLLECTION', 'OUT FOR DELIVERY'].includes(
                  selectedTicketForReview.status
                ) &&
                  (selectedTicketForReview.delivery_type === 'delivery' ? (
                    <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 border-2 border-emerald-400 shadow-xs space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="w-5 h-5 text-emerald-700" />
                          <span className="font-extrabold text-xs text-emerald-950 uppercase tracking-wider">
                            Customer Delivery Confirmation OTP
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={isGeneratingTicketOtp}
                          onClick={() => handleGenerateTicketDeliveryOtp(selectedTicketForReview.id)}
                          className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isGeneratingTicketOtp ? 'animate-spin' : ''}`} />
                          <span>
                            {isGeneratingTicketOtp
                              ? 'Generating...'
                              : selectedTicketForReview.delivery_otp
                              ? 'Regenerate Delivery OTP'
                              : 'Generate Delivery OTP'}
                          </span>
                        </button>
                      </div>

                      <div className="bg-white rounded-xl p-3 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <span className="text-[11px] text-slate-500 block mb-1">
                            {selectedTicketForReview.delivery_otp
                              ? 'Provide this 6-digit OTP to the rider only when confirming successful delivery:'
                              : 'Click "Generate Delivery OTP" to create a 6-digit Proof of Delivery PIN for the rider.'}
                          </span>
                          {selectedTicketForReview.delivery_otp ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-3xl font-black text-emerald-800 tracking-widest bg-emerald-50 px-3 py-1 rounded-lg border border-emerald-200">
                                {selectedTicketForReview.delivery_otp}
                              </span>
                              <span className="text-[11px] text-emerald-700 font-medium">
                                6-Digit Proof of Delivery PIN
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs font-semibold text-amber-700">
                              No Delivery OTP generated yet.
                            </span>
                          )}
                        </div>

                        {(selectedTicketForReview.assigned_courier_name || selectedTicketForReview.assigned_fleet_name) && (
                          <div className="sm:border-l sm:border-slate-100 sm:pl-4 text-xs space-y-1 shrink-0">
                            <span className="text-slate-400 text-[10px] uppercase font-bold block">Assigned Courier</span>
                            <div className="font-bold text-slate-900 flex items-center gap-1.5">
                              <Truck className="w-3.5 h-3.5 text-emerald-600" />
                              <span>
                                {selectedTicketForReview.assigned_courier_name || selectedTicketForReview.assigned_fleet_name}
                              </span>
                            </div>
                            {selectedTicketForReview.assigned_fleet_name && (
                              <div className="text-[11px] text-slate-500">
                                Fleet: {selectedTicketForReview.assigned_fleet_name}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-gradient-to-r from-indigo-50 via-blue-50 to-indigo-50 border-2 border-indigo-300 shadow-xs space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Key className="w-5 h-5 text-indigo-700" />
                          <span className="font-extrabold text-xs text-indigo-950 uppercase tracking-wider">
                            In-Store Pharmacy Pickup PIN
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={isGeneratingTicketOtp}
                          onClick={() => handleGenerateTicketPickupOtp(selectedTicketForReview.id)}
                          className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isGeneratingTicketOtp ? 'animate-spin' : ''}`} />
                          <span>
                            {isGeneratingTicketOtp
                              ? 'Generating...'
                              : selectedTicketForReview.pickup_verification_code
                              ? 'Refresh Pickup PIN'
                              : 'Generate Pickup PIN'}
                          </span>
                        </button>
                      </div>
                      <div className="bg-white rounded-xl p-3 border border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <span className="text-[11px] text-slate-500 block mb-1">
                            Present this 6-digit PIN at <strong>{selectedTicketForReview.pharmacy_name}</strong> counter to collect your prescription:
                          </span>
                          {selectedTicketForReview.pickup_verification_code ? (
                            <span className="font-mono text-3xl font-black text-indigo-800 tracking-widest bg-indigo-50 px-3 py-1 rounded-lg border border-indigo-200 inline-block">
                              {selectedTicketForReview.pickup_verification_code}
                            </span>
                          ) : (
                            <span className="text-xs font-semibold text-amber-700">
                              Click &quot;Generate Pickup PIN&quot; when ready to collect at the pharmacy.
                            </span>
                          )}
                        </div>
                        {selectedTicketForReview.pickup_verification_status === 'verified' && (
                          <span className="text-xs font-bold bg-emerald-100 text-emerald-800 px-3 py-1 rounded-lg">
                            Counter Verified
                          </span>
                        )}
                      </div>
                    </div>
                  ))}

                {/* PROMINENT PHARMACIST CLARIFICATION NOTIFICATION BANNER */}
                {(() => {
                  const hasClarificationThread = Boolean(
                    selectedTicketForReview.clarification_thread && selectedTicketForReview.clarification_thread.length > 0
                  );
                  const isAwaitingPatientResponse = [
                    'CLARIFICATION REQUESTED',
                    'NEEDS CLARIFICATION',
                  ].includes(selectedTicketForReview.status);
                  const isPatientResponded = [
                    'PATIENT RESPONDED – AWAITING PHARMACIST REVIEW',
                    'PATIENT RESPONDED',
                  ].includes(selectedTicketForReview.status);
                  const isOnHold = selectedTicketForReview.status === 'ON HOLD';

                  const latestPharmacistMsg = [
                    ...(selectedTicketForReview.clarification_thread || []),
                  ]
                    .reverse()
                    .find((m) => ['pharmacy', 'pharmacist', 'admin'].includes(m.sender_role));

                  if (!hasClarificationThread && !isAwaitingPatientResponse && !isPatientResponded && !isOnHold) {
                    return null;
                  }

                  return (
                    <div className="space-y-3">
                      {/* Submission Confirmation Alert */}
                      {replyConfirmation && replyConfirmation.ticketId === selectedTicketForReview.id && (
                        <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-xl text-emerald-950 space-y-1.5 animate-in fade-in slide-in-from-top-2 duration-200">
                          <div className="flex items-center gap-2 font-bold text-xs text-emerald-800">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            <span>Response Submitted Successfully to {replyConfirmation.pharmacyName}!</span>
                          </div>
                          <p className="text-xs text-emerald-900">
                            Your clarification message and attachments were transmitted at <strong>{replyConfirmation.timestamp}</strong>. The dispensary pharmacist has been notified to resume processing.
                          </p>
                        </div>
                      )}

                      {/* Main Clarification Status Card */}
                      <div
                        className={`p-4 rounded-xl border transition-all ${
                          isAwaitingPatientResponse
                            ? 'bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 border-amber-300 shadow-sm'
                            : isPatientResponded
                            ? 'bg-purple-50/60 border-purple-200'
                            : isOnHold
                            ? 'bg-orange-50 border-orange-300'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-start gap-3">
                            <div
                              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                                isAwaitingPatientResponse
                                  ? 'bg-amber-500 text-white animate-pulse'
                                  : isPatientResponded
                                  ? 'bg-purple-600 text-white'
                                  : 'bg-slate-700 text-white'
                              }`}
                            >
                              <HelpCircle className="w-5 h-5" />
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span
                                  className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded ${
                                    isAwaitingPatientResponse
                                      ? 'bg-amber-500 text-white'
                                      : isPatientResponded
                                      ? 'bg-purple-600 text-white'
                                      : 'bg-slate-200 text-slate-800'
                                  }`}
                                >
                                  {isAwaitingPatientResponse
                                    ? 'Clarification Requested – Your Reply Needed'
                                    : isPatientResponded
                                    ? 'Patient Responded – In Pharmacist Review'
                                    : isOnHold
                                    ? 'Prescription On Hold'
                                    : 'Clarification History'}
                                </span>
                                {latestPharmacistMsg && (
                                  <span className="text-[10px] text-slate-500 font-mono">
                                    {new Date(latestPharmacistMsg.timestamp).toLocaleTimeString([], {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </span>
                                )}
                              </div>
                              <h4 className="text-xs font-bold text-slate-900 mt-1">
                                {isAwaitingPatientResponse
                                  ? `The dispensary pharmacist at ${selectedTicketForReview.pharmacy_name} needs additional information`
                                  : isPatientResponded
                                  ? `Your response has been received by ${selectedTicketForReview.pharmacy_name}`
                                  : `Clarification conversation for Ticket #${selectedTicketForReview.id}`}
                              </h4>
                              {latestPharmacistMsg && (
                                <div className="mt-2 p-2.5 bg-white/90 border border-amber-200/80 rounded-lg text-xs text-slate-800">
                                  <span className="font-bold text-amber-900 block text-[11px] mb-0.5">
                                    Pharmacist Note:
                                  </span>
                                  <p className="italic">"{latestPharmacistMsg.message}"</p>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* ACTION BUTTON: REPLY TO PHARMACIST */}
                          <div className="shrink-0 flex items-center sm:self-center">
                            <button
                              type="button"
                              onClick={() => setShowReplyComposer(!showReplyComposer)}
                              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-xs cursor-pointer ${
                                showReplyComposer
                                  ? 'bg-slate-800 hover:bg-slate-900 text-white'
                                  : 'bg-amber-600 hover:bg-amber-700 text-white'
                              }`}
                            >
                              <CornerDownLeft className="w-3.5 h-3.5" />
                              <span>{showReplyComposer ? 'Close Reply Box' : 'Reply to Pharmacist'}</span>
                            </button>
                          </div>
                        </div>

                        {/* EXPANDABLE REPLY COMPOSER INLINE IN BANNER */}
                        {showReplyComposer && (
                          <div className="mt-4 pt-4 border-t border-amber-200/80 space-y-3 bg-white p-4 rounded-xl border shadow-xs animate-in fade-in duration-150">
                            <div className="flex items-center justify-between">
                              <label className="block text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                <MessageSquare className="w-3.5 h-3.5 text-amber-600" />
                                <span>Your Reply to {selectedTicketForReview.pharmacy_name} Pharmacist:</span>
                              </label>
                              <span className="text-[10px] text-slate-400">
                                Be specific about dosage, preferred brand, or clinical directions.
                              </span>
                            </div>

                            <textarea
                              rows={3}
                              value={patientReplyText}
                              onChange={(e) => setPatientReplyText(e.target.value)}
                              placeholder="e.g. Yes, please dispense the 500mg capsules. I also attach a photo of my previous medicine box for confirmation..."
                              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:border-amber-600 focus:outline-none text-slate-900 placeholder:text-slate-400"
                            />

                            {/* Attachment Uploader */}
                            <div className="space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-semibold text-slate-700 flex items-center gap-1">
                                  <Paperclip className="w-3 h-3 text-slate-500" />
                                  <span>Attach Supporting Image or Document (Optional):</span>
                                </span>
                                <span className="text-[10px] text-slate-400">Max 10MB (JPG, PNG, PDF)</span>
                              </div>

                              {!patientReplyAttachment ? (
                                <label className="flex items-center justify-center gap-2 px-3 py-2 border border-dashed border-slate-300 hover:border-amber-500 rounded-xl text-xs text-slate-600 hover:text-amber-800 bg-slate-50 hover:bg-amber-50/30 cursor-pointer transition-colors">
                                  <Upload className="w-3.5 h-3.5 text-slate-400" />
                                  <span>Choose supporting document / photo</span>
                                  <input
                                    type="file"
                                    accept="image/*,application/pdf"
                                    onChange={handleReplyFileChange}
                                    className="hidden"
                                  />
                                </label>
                              ) : (
                                <div className="flex items-center justify-between p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs">
                                  <div className="flex items-center gap-2 truncate">
                                    {patientReplyAttachmentType === 'pdf' ? (
                                      <File className="w-4 h-4 text-rose-600 shrink-0" />
                                    ) : (
                                      <ImageIcon className="w-4 h-4 text-emerald-600 shrink-0" />
                                    )}
                                    <span className="truncate font-semibold text-slate-800">
                                      {patientReplyAttachmentName || 'Attached File'}
                                    </span>
                                    <span className="text-[10px] text-slate-500 uppercase">
                                      ({patientReplyAttachmentType})
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={handleRemoveReplyAttachment}
                                    className="text-rose-600 hover:text-rose-800 p-1 rounded hover:bg-rose-100/50 cursor-pointer shrink-0"
                                    title="Remove attachment"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>

                            {/* Actions: Review before sending & Submit */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-2 pt-2 border-t border-slate-100">
                              <button
                                type="button"
                                onClick={() => setShowReplyComposer(false)}
                                className="px-3 py-2 text-xs text-slate-600 hover:text-slate-800 cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!patientReplyText.trim()) {
                                    setErrorMessage('Please type a response message before reviewing.');
                                    return;
                                  }
                                  setIsReviewingReply(true);
                                }}
                                disabled={!patientReplyText.trim() || isSubmittingReply}
                                className="px-3.5 py-2 border border-slate-300 hover:bg-slate-100 text-slate-800 font-bold rounded-xl text-xs cursor-pointer flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                              >
                                <Eye className="w-3.5 h-3.5 text-slate-600" />
                                <span>Review Response Before Submitting</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handlePatientSubmitReply(selectedTicketForReview.id)}
                                disabled={!patientReplyText.trim() || isSubmittingReply}
                                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-colors"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>{isSubmittingReply ? 'Transmitting...' : 'Submit Response to Pharmacist'}</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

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

                    {/* KLINIK PAYMENT DETAILS: M-PESA & DTB BANK ACCOUNT */}
                    {selectedTicketForReview.quotation && (() => {
                      const lc = getTicketLifecycle(selectedTicketForReview);
                      const ticketPaid = lc.isPaid || lc.isCompleted;
                      return (
                      <KlinikPaymentDetailsCard
                        amount={selectedTicketForReview.quotation.grand_total_kes}
                        referenceId={selectedTicketForReview.id}
                        isPaid={ticketPaid}
                        mpesaReceipt={
                          ticketPaid
                            ? selectedTicketForReview.payment_reference || `SASAPAY-${selectedTicketForReview.id}`
                            : undefined
                        }
                        defaultPhone={mpesaPhone}
                        onSimulateMpesaStk={() => handleSimulatePayment(selectedTicketForReview.id)}
                        onConfirmBankReference={(refCode) => handleBankPaymentConfirmation(selectedTicketForReview.id, refCode)}
                        isLoading={isPayingQuote}
                        title={
                          ticketPaid
                            ? 'Klinik Payment Receipt & Verified Settlement Channels'
                            : 'Klinik Payment Details (M-Pesa & Bank)'
                        }
                        subtitle={
                          ticketPaid
                            ? 'Official settlement details for insurance, reimbursement, and dispensary clearance'
                            : 'Pay securely via Safaricom M-Pesa or Diamond Trust Bank (DTB) to confirm order'
                        }
                      />
                      );
                    })()}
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

                {/* Two-Way Clarification Conversation Thread */}
                {selectedTicketForReview.clarification_thread && selectedTicketForReview.clarification_thread.length > 0 && (
                  <div className="space-y-3 pt-4 border-t border-slate-200">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                        <MessageSquare className="w-4 h-4 text-purple-700" />
                        <span>Pharmacist &amp; Patient Clarification Conversation</span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                          {selectedTicketForReview.clarification_thread.length} messages
                        </span>
                      </h4>

                      {!showReplyComposer && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowReplyComposer(true);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
                        >
                          <CornerDownLeft className="w-3.5 h-3.5" />
                          <span>Reply to Pharmacist</span>
                        </button>
                      )}
                    </div>

                    <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                      {selectedTicketForReview.clarification_thread.map((msg) => {
                        const isPatient = ['customer', 'patient'].includes(msg.sender_role);
                        return (
                          <div
                            key={msg.id}
                            className={`p-3.5 rounded-2xl text-xs space-y-2 transition-all ${
                              isPatient
                                ? 'bg-emerald-50/90 border border-emerald-200 text-emerald-950 ml-6 md:ml-12 shadow-xs'
                                : 'bg-purple-50/90 border border-purple-200 text-purple-950 mr-6 md:mr-12 shadow-xs'
                            }`}
                          >
                            <div className="flex justify-between items-center text-[10px] pb-1 border-b border-black/5">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`px-1.5 py-0.5 rounded font-extrabold uppercase tracking-wider text-[9px] ${
                                    isPatient ? 'bg-emerald-600 text-white' : 'bg-purple-700 text-white'
                                  }`}
                                >
                                  {isPatient ? 'You (Patient)' : 'Pharmacist (Dispensary)'}
                                </span>
                                <span className="font-semibold text-slate-700">{msg.sender_name}</span>
                              </div>
                              <span className="text-slate-400 font-mono">
                                {new Date(msg.timestamp).toLocaleString('en-KE', {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>

                            <p className="leading-relaxed whitespace-pre-wrap">{msg.message}</p>

                            {/* Render Attached Document / Photo if present */}
                            {msg.attachment_url && (
                              <div className="pt-2 border-t border-black/5">
                                {msg.attachment_type === 'image' || (!msg.attachment_type && msg.attachment_url.startsWith('data:image')) ? (
                                  <div className="space-y-1">
                                    <div className="text-[10px] font-bold text-slate-600 flex items-center gap-1">
                                      <ImageIcon className="w-3 h-3 text-slate-500" />
                                      <span>Attached Photo:</span>
                                    </div>
                                    <a
                                      href={msg.attachment_url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-block group relative"
                                    >
                                      <img
                                        src={msg.attachment_url}
                                        alt={msg.attachment_name || 'Patient Attachment'}
                                        loading="lazy"
                                        decoding="async"
                                        className="max-h-40 max-w-xs object-cover rounded-lg border border-slate-300 shadow-xs group-hover:opacity-90"
                                      />
                                      <span className="text-[10px] text-blue-600 underline block mt-1">
                                        Click to view full photo ({msg.attachment_name || 'Attachment'})
                                      </span>
                                    </a>
                                  </div>
                                ) : (
                                  <a
                                    href={msg.attachment_url}
                                    download={msg.attachment_name || 'clarification-attachment.pdf'}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-2 px-3 py-2 bg-white rounded-xl border border-slate-300 text-slate-800 hover:bg-slate-50 text-xs font-semibold shadow-xs"
                                  >
                                    <File className="w-4 h-4 text-rose-600" />
                                    <span className="truncate max-w-xs">
                                      {msg.attachment_name || 'Download Attached Document'}
                                    </span>
                                    <Download className="w-3.5 h-3.5 text-slate-500" />
                                  </a>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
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
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-6 space-y-4 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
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
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-4 space-y-3 shadow-2xl border border-slate-300 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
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
            <div className="max-h-[75dvh] overflow-auto flex items-center justify-center p-2 bg-slate-100 rounded-xl">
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
                  loading="lazy"
                  decoding="async"
                  className="max-h-[70dvh] object-contain rounded-lg shadow-sm"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Review Response Before Submitting Modal */}
      {isReviewingReply && selectedTicketForReview && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-6 space-y-4 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              <span>Review Your Response to Pharmacist</span>
            </div>

            <p className="text-xs text-slate-600">
              Please review your message and supporting attachment before submitting. This will update Ticket #{selectedTicketForReview.id} to <strong>PATIENT RESPONDED – AWAITING PHARMACIST REVIEW</strong>.
            </p>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2 text-xs">
              <div className="flex justify-between items-center text-[11px] text-slate-500">
                <span>Recipient: <strong>{selectedTicketForReview.pharmacy_name} Dispensary</strong></span>
                <span>Ticket #{selectedTicketForReview.id}</span>
              </div>
              <div className="pt-2 border-t border-slate-200">
                <span className="text-[10px] font-bold uppercase text-slate-500 block mb-1">Your Message:</span>
                <p className="text-slate-900 whitespace-pre-wrap font-medium">{patientReplyText}</p>
              </div>

              {patientReplyAttachment && (
                <div className="pt-2 border-t border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block mb-1">Attached Document/Photo:</span>
                  <div className="flex items-center gap-2 p-2 bg-white rounded-lg border border-slate-200">
                    {patientReplyAttachmentType === 'pdf' ? (
                      <File className="w-4 h-4 text-rose-600" />
                    ) : (
                      <ImageIcon className="w-4 h-4 text-emerald-600" />
                    )}
                    <span className="text-xs font-semibold text-slate-800 truncate">
                      {patientReplyAttachmentName || 'Attached Document'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsReviewingReply(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Back to Edit
              </button>
              <button
                type="button"
                onClick={() => handlePatientSubmitReply(selectedTicketForReview.id)}
                disabled={isSubmittingReply}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSubmittingReply ? 'Submitting...' : 'Confirm & Send to Pharmacist'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
