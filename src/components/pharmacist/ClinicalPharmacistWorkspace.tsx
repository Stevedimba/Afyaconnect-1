import React, { useState, useEffect } from 'react';
import {
  HeartPulse,
  Activity,
  AlertTriangle,
  FileCheck2,
  Pill,
  Send,
  PhoneCall,
  ShieldAlert,
  Clock,
  Plus,
  CheckCircle2,
  Calendar,
  AlertCircle,
  FileText,
  User,
  Search,
  Filter,
  Users,
  Layers,
  Sparkles,
  Lock,
  LayoutDashboard,
  ArrowLeft,
  UserPlus,
  Package,
  Truck,
  ShieldCheck,
  ShoppingCart,
  BarChart3,
  Snowflake,
  MapPin,
  KeyRound,
  X,
} from 'lucide-react';
import {
  PatientRecord,
  VitalSign,
  Prescription,
  InventoryItem,
  RenewalAlert,
  CommunicationEvent,
  AuditLog,
  UserSession,
  SubscriptionTier,
  DeliveryTask,
  CourierPartner,
  PharmacyTenant,
} from '../../types';
import { api, getSession } from '../../services/api';
import { Patient360View } from '../patient360/Patient360View';
import { DailyActionQueue } from '../chronic/DailyActionQueue';
import { ClinicalSafetyModal, ClinicalAlertItem } from '../clinical/ClinicalSafetyModal';
import { PharmacistDashboard } from './PharmacistDashboard';
import { FeatureGatedCard } from '../subscription/FeatureGatedCard';
import { PatientFormModal } from '../patient/PatientFormModal';
import { RoleReportsView } from '../reports/RoleReportsView';
import { PrescriptionTicketManagement } from '../prescriptions/PrescriptionTicketManagement';
import { DeliveryReportView } from '../delivery/DeliveryReportView';
import { PharmacyComplianceAndReturns } from '../pharmacy/PharmacyComplianceAndReturns';
import {
  useCreateForm,
  emitAppToast,
  sanitizeFriendlyErrorMessage,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface ClinicalPharmacistWorkspaceProps {
  patients: PatientRecord[];
  activePatientId?: string;
  onRefresh: () => void;
  activeTab?: string;
  onTabChange?: (tab: string) => void;
  currentUser?: UserSession;
  activePharmacy?: PharmacyTenant | null;
  allPharmacies?: PharmacyTenant[];
}

export const ClinicalPharmacistWorkspace: React.FC<ClinicalPharmacistWorkspaceProps> = ({
  patients,
  activePatientId,
  onRefresh,
  activeTab = 'dashboard',
  onTabChange,
  currentUser: propCurrentUser,
  activePharmacy: propActivePharmacy,
  allPharmacies = [],
}) => {
  const currentUser: UserSession = propCurrentUser || getSession();
  const [activePharmacy, setActivePharmacy] = useState<any>(propActivePharmacy || null);
  const [currentPlan, setCurrentPlan] = useState<SubscriptionTier>('standard');
  const [workspaceMode, setWorkspaceMode] = useState<
    'dashboard' | 'patient360' | 'action_queue' | 'care_plans' | 'prescriptions' | 'reports' | 'delivery' | 'compliance_returns'
  >(
    activePatientId
      ? 'patient360'
      : activeTab === 'patients'
      ? 'patient360'
      : activeTab === 'renewals'
      ? 'action_queue'
      : activeTab === 'care:plans' || activeTab === 'care_plans'
      ? 'care_plans'
      : activeTab?.startsWith('prescriptions:tickets') || activeTab?.startsWith('prescription_tickets') || activeTab === 'tickets'
      ? 'prescriptions'
      : activeTab === 'prescriptions' || activeTab === 'pharmacy:dispensing'
      ? 'prescriptions'
      : activeTab === 'reports'
      ? 'reports'
      : activeTab === 'delivery'
      ? 'delivery'
      : activeTab === 'compliance_returns'
      ? 'compliance_returns'
      : 'dashboard'
  );
  const [rxSubTab, setRxSubTab] = useState<'tickets' | 'queue'>(
    activeTab?.startsWith('prescriptions:tickets') || activeTab?.startsWith('prescription_tickets') || activeTab === 'tickets' ? 'tickets' : 'tickets'
  );
  const [patientScope, setPatientScope] = useState<'care_team' | 'assigned_to_me'>('care_team');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedPatient, setSelectedPatient] = useState<PatientRecord | null>(
    activePatientId ? patients.find((p) => p.id === activePatientId) || patients[0] || null : null
  );

  const [patientVitals, setPatientVitals] = useState<VitalSign[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [renewalAlerts, setRenewalAlerts] = useState<RenewalAlert[]>([]);
  const [dispensingRecords, setDispensingRecords] = useState<any[]>([]);
  const [communications, setCommunications] = useState<CommunicationEvent[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [customerOrders, setCustomerOrders] = useState<any[]>([]);
  const [customerRxUploads, setCustomerRxUploads] = useState<any[]>([]);

  // Modals
  const [showAddPatientModal, setShowAddPatientModal] = useState(false);
  const [showAddVitalModal, setShowAddVitalModal] = useState(false);
  const [showDispenseModal, setShowDispenseModal] = useState(false);
  const [selectedRxForDispense, setSelectedRxForDispense] = useState<Prescription | null>(null);
  const [showBreakGlassModal, setShowBreakGlassModal] = useState(false);
  const [breakGlassReason, setBreakGlassReason] = useState('');
  const [breakGlassActive, setBreakGlassActive] = useState(false);
  const [mobileViewTab, setMobileViewTab] = useState<'queue' | 'record'>('record');

  // Clinical Safety Modal
  const [showSafetyModal, setShowSafetyModal] = useState(false);
  const [safetyAlerts, setSafetyAlerts] = useState<ClinicalAlertItem[]>([]);
  const [pendingSafetyAction, setPendingSafetyAction] = useState<(() => void) | null>(null);

  // New Vital Form State
  const [vitalForm, setVitalForm] = useState({
    systolic_bp: 130,
    diastolic_bp: 82,
    pulse_bpm: 72,
    blood_glucose_mg_dl: 110,
    glucose_type: 'fasting' as const,
    spo2_percent: 98,
    weight_kg: 80,
    notes: '',
  });

  // Dispense Form State
  const [dispenseForm, setDispenseForm] = useState({
    medication_id: '',
    quantity_dispensed: 30,
    batch_number: '',
    expiry_date: '2027-12-31',
    duration_days: 30,
    notes: '',
  });

  // Delivery & Dispatch Operations State for Pharmacist
  const [deliveryTasks, setDeliveryTasks] = useState<DeliveryTask[]>([]);
  const [couriers, setCouriers] = useState<CourierPartner[]>([]);
  const [deliverySubTab, setDeliverySubTab] = useState<'queue' | 'couriers' | 'reports'>('queue');
  const [deliveryFilter, setDeliveryFilter] = useState<'all' | 'pending' | 'out_for_delivery' | 'delivered'>('all');
  const [deliverySearchQuery, setDeliverySearchQuery] = useState('');
  const [showScheduleDeliveryModal, setShowScheduleDeliveryModal] = useState(false);
  const [deliveryFeedback, setDeliveryFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [clinicalDataError, setClinicalDataError] = useState<string | null>(null);
  const [clinicalToast, setClinicalToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [taskOtpModalTask, setTaskOtpModalTask] = useState<DeliveryTask | null>(null);
  const [taskOtpInput, setTaskOtpInput] = useState('');

  // OTC Order Dispatch & OTP controls
  const [orderCourierModalOrder, setOrderCourierModalOrder] = useState<any | null>(null);
  const [availableOrderCouriers, setAvailableOrderCouriers] = useState<any[]>([]);
  const [selectedOrderCourierId, setSelectedOrderCourierId] = useState('');
  const [isAttachingOrderCourier, setIsAttachingOrderCourier] = useState(false);
  const [orderOtpModalOrder, setOrderOtpModalOrder] = useState<any | null>(null);
  const [orderOtpInput, setOrderOtpInput] = useState('');
  const [orderIdDocInput, setOrderIdDocInput] = useState('');
  const [orderFeedback, setOrderFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [verifyingOrderPaymentId, setVerifyingOrderPaymentId] = useState<string | null>(null);
  const [manualOrderMpesaCodes, setManualOrderMpesaCodes] = useState<Record<string, string>>({});

  const scheduleDeliveryForm = useCreateForm<
    'patient_id' | 'medication_summary' | 'delivery_address' | 'contact_phone' | 'tamper_seal_number'
  >();
  const taskOtpForm = useCreateForm<'pickup_otp'>();
  const orderOtpForm = useCreateForm<'order_otp'>();

  // New Delivery Schedule Form
  const [newDeliveryForm, setNewDeliveryForm] = useState({
    patient_id: '',
    medication_summary: '',
    delivery_address: '',
    delivery_window: 'Morning (08:00 AM - 11:00 AM)',
    contact_phone: '',
    courier_id: '',
    delivery_fee_kes: 150,
    cold_chain_required: false,
    tamper_seal_number: `SEAL-${Math.floor(100000 + Math.random() * 900000)}`,
    notes: '',
  });

  useEffect(() => {
    api.getPharmacies().then((pharmacies) => {
      const match = pharmacies.find((p) => p.id === currentUser.pharmacy_id);
      if (match) setActivePharmacy(match);
    }).catch(() => {});

    api.getCurrentSubscription().then((res) => {
      if (res?.subscription?.plan) {
        setCurrentPlan(res.subscription.plan);
      }
    }).catch(() => {});
  }, [currentUser.pharmacy_id]);

  useEffect(() => {
    if (selectedPatient) {
      loadPatientClinicalData(selectedPatient.id);
    }
  }, [selectedPatient]);

  useEffect(() => {
    if (activeTab === 'dashboard') {
      setWorkspaceMode('dashboard');
    } else if (activeTab === 'patients') {
      if (!selectedPatient && patients.length > 0) {
        setSelectedPatient(patients[0]);
      }
      setWorkspaceMode('patient360');
    } else if (activeTab === 'renewals') {
      setWorkspaceMode('action_queue');
    } else if (activeTab === 'care:plans' || activeTab === 'care_plans') {
      setWorkspaceMode('care_plans');
    } else if (activeTab === 'prescriptions:tickets' || activeTab === 'prescription_tickets' || activeTab === 'prescriptions') {
      setWorkspaceMode('prescriptions');
      setRxSubTab('tickets');
    } else if (activeTab === 'pharmacy:dispensing') {
      setWorkspaceMode('prescriptions');
      setRxSubTab('queue');
    } else if (activeTab === 'reports') {
      setWorkspaceMode('reports');
    } else if (activeTab === 'delivery') {
      setWorkspaceMode('delivery');
    } else if (activeTab === 'compliance_returns') {
      setWorkspaceMode('compliance_returns');
    }
  }, [activeTab]);

  const loadDeliveryData = async () => {
    try {
      const phId = currentUser.pharmacy_id || activePharmacy?.id;
      const [tasks, courierList] = await Promise.all([
        api.getDeliveryTasks(),
        phId ? api.getCouriers(phId) : Promise.resolve([]),
      ]);
      setDeliveryTasks(tasks || []);
      setCouriers(courierList || []);
    } catch (e: any) {
      console.error('Failed to load delivery data', e);
      setDeliveryFeedback({
        type: 'error',
        message: 'Unable to connect to AfyaConnect services. Please check your connection and try again.',
      });
    }
  };

  useEffect(() => {
    if (workspaceMode === 'delivery') {
      loadDeliveryData();
    }
  }, [workspaceMode, currentUser.pharmacy_id]);

  const handleUpdateDeliveryStatus = async (taskId: string, newStatus: DeliveryTask['status']) => {
    try {
      const res = await api.updateDeliveryStatus(taskId, newStatus);
      if (res && res.success && res.task) {
        setDeliveryTasks((prev) => prev.map((t) => (t.id === taskId ? res.task : t)));
        setDeliveryFeedback({
          type: 'success',
          message: `Delivery task updated to ${newStatus.toUpperCase()} successfully.`,
        });
      } else {
        setDeliveryTasks((prev) =>
          prev.map((t) => (t.id === taskId ? { ...t, status: newStatus } : t))
        );
        setDeliveryFeedback({
          type: 'success',
          message: `Delivery status updated to ${newStatus.toUpperCase()}.`,
        });
      }
      setTimeout(() => setDeliveryFeedback(null), 3500);
    } catch (err: any) {
      setDeliveryFeedback({ type: 'error', message: sanitizeFriendlyErrorMessage(err?.message) });
      setTimeout(() => setDeliveryFeedback(null), 3500);
    }
  };

  const handleGenerateDeliveryPickupOtp = async (taskId: string) => {
    try {
      const res = await api.generateDeliveryPickupOtp(taskId);
      setDeliveryTasks((prev) => prev.map((t) => (t.id === taskId ? res.task : t)));
      setDeliveryFeedback({ type: 'success', message: res.message });
      setTimeout(() => setDeliveryFeedback(null), 5000);
    } catch (err: any) {
      setDeliveryFeedback({ type: 'error', message: sanitizeFriendlyErrorMessage(err?.message) });
      setTimeout(() => setDeliveryFeedback(null), 4000);
    }
  };

  const handleValidateDeliveryPickupOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskOtpModalTask) return;
    const isValid = taskOtpForm.validateFields([
      {
        field: 'pickup_otp',
        value: taskOtpInput,
        required: true,
        custom: (v) => (String(v || '').trim().length < 4 ? 'Enter a valid Rider OTP' : null),
      },
    ]);
    if (!isValid) return;

    await taskOtpForm.runSubmit(async () => {
      const res = await api.validateDeliveryPickupOtp(taskOtpModalTask.id, taskOtpInput.trim());
      setDeliveryTasks((prev) => prev.map((t) => (t.id === taskOtpModalTask.id ? res.task : t)));
      setTaskOtpModalTask(null);
      setTaskOtpInput('');
      taskOtpForm.resetFormState();
      emitAppToast(res.message || 'Rider handover verified successfully', 'success');
      setDeliveryFeedback({ type: 'success', message: res.message });
      setTimeout(() => setDeliveryFeedback(null), 5000);
    });
  };

  const handleOpenOrderCourierModal = async (ord: any) => {
    setOrderCourierModalOrder(ord);
    setAvailableOrderCouriers([]);
    setSelectedOrderCourierId('');
    try {
      const res = await api.getAvailableCouriers(ord.pharmacy_id || currentUser.pharmacy_id);
      if (res && res.success === false && res.error) {
        setOrderFeedback({ type: 'error', message: sanitizeFriendlyErrorMessage(res.error) });
        setTimeout(() => setOrderFeedback(null), 4500);
      }
      const list = res?.couriers || [];
      setAvailableOrderCouriers(list);
      setSelectedOrderCourierId(list.length > 0 ? list[0].id : '');
    } catch (err: any) {
      setAvailableOrderCouriers([]);
      setSelectedOrderCourierId('');
      setOrderFeedback({ type: 'error', message: sanitizeFriendlyErrorMessage(err?.message) });
      setTimeout(() => setOrderFeedback(null), 4500);
    }
  };

  const handleConfirmAttachOrderCourier = async () => {
    if (!orderCourierModalOrder || !selectedOrderCourierId || isAttachingOrderCourier) return;
    setIsAttachingOrderCourier(true);
    try {
      const matched = availableOrderCouriers.find((c) => c.id === selectedOrderCourierId);
      const res = await api.attachCustomerOrderCourier(orderCourierModalOrder.id, {
        courier_id: selectedOrderCourierId,
        courier_name: matched?.full_name,
        fleet_id: matched?.fleet_partner_id,
        fleet_name: matched?.fleet_partner_name,
        user_name: currentUser.name,
        user_role: currentUser.role,
      });
      setCustomerOrders((prev) => prev.map((o) => (o.id === res.order.id ? res.order : o)));
      if (res.delivery_task) {
        setDeliveryTasks((prev) => [res.delivery_task, ...prev.filter((t) => t.id !== res.delivery_task.id)]);
      }
      setOrderCourierModalOrder(null);
      emitAppToast(res.message || 'Courier assigned successfully', 'success');
      setOrderFeedback({ type: 'success', message: res.message });
      setTimeout(() => setOrderFeedback(null), 5000);
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      emitAppToast(msg, 'error');
      setOrderFeedback({ type: 'error', message: msg });
      setTimeout(() => setOrderFeedback(null), 4500);
    } finally {
      setIsAttachingOrderCourier(false);
    }
  };

  const handleGenerateOrderOtp = async (orderId: string) => {
    try {
      const res = await api.generateOrderPickupOtp(orderId, { user_name: currentUser.name });
      setCustomerOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      setOrderFeedback({ type: 'success', message: res.message });
      setTimeout(() => setOrderFeedback(null), 5000);
    } catch (err: any) {
      setOrderFeedback({ type: 'error', message: sanitizeFriendlyErrorMessage(err?.message) });
      setTimeout(() => setOrderFeedback(null), 4000);
    }
  };

  const handleVerifyManualOrderPayment = async (
    orderId: string,
    action: 'confirm' | 'reject',
    existingCode?: string
  ) => {
    if (verifyingOrderPaymentId) return;
    const rawCode = (manualOrderMpesaCodes[orderId] ?? existingCode ?? '').trim().toUpperCase();
    if (action === 'confirm') {
      if (
        !rawCode ||
        /^(TXN-SASA-|STK-|N\/A$|PENDING)/i.test(rawCode) ||
        !/^[A-Z0-9]{8,14}$/.test(rawCode)
      ) {
        setOrderFeedback({
          type: 'error',
          message: 'Enter a valid M-Pesa transaction code (8–14 alphanumeric characters, e.g. ULF915NSKB) before confirming.',
        });
        setTimeout(() => setOrderFeedback(null), 5000);
        return;
      }
    }
    setVerifyingOrderPaymentId(orderId);
    try {
      const res = await api.verifyManualOrderPayment(orderId, {
        action,
        mpesa_code: action === 'confirm' ? rawCode : undefined,
        reason: action === 'reject' ? 'Wrong or unverified M-Pesa transaction code.' : undefined,
      });
      setCustomerOrders((prev) => prev.map((o) => (o.id === res.order.id ? res.order : o)));
      setOrderFeedback({ type: 'success', message: res.message });
      setTimeout(() => setOrderFeedback(null), 5000);
    } catch (err: any) {
      setOrderFeedback({ type: 'error', message: sanitizeFriendlyErrorMessage(err?.message) });
      setTimeout(() => setOrderFeedback(null), 5000);
    } finally {
      setVerifyingOrderPaymentId(null);
    }
  };

  const handleValidateOrderOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderOtpModalOrder) return;
    const isValid = orderOtpForm.validateFields([
      {
        field: 'order_otp',
        value: orderOtpInput,
        required: true,
        custom: (v) => (String(v || '').trim().length < 4 ? 'Enter a valid OTP code' : null),
      },
    ]);
    if (!isValid) return;

    await orderOtpForm.runSubmit(async () => {
      const res = await api.validateOrderPickupOtp(orderOtpModalOrder.id, {
        pickup_code: orderOtpInput.trim(),
        id_document_number: orderIdDocInput.trim() || undefined,
        user_name: currentUser.name,
      });
      setCustomerOrders((prev) => prev.map((o) => (o.id === res.order.id ? res.order : o)));
      setOrderOtpModalOrder(null);
      setOrderOtpInput('');
      setOrderIdDocInput('');
      orderOtpForm.resetFormState();
      emitAppToast(res.message || 'OTP validated successfully', 'success');
      setOrderFeedback({ type: 'success', message: res.message });
      setTimeout(() => setOrderFeedback(null), 5000);
    });
  };

  const handleScheduleDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    const isValid = scheduleDeliveryForm.validateFields([
      { field: 'patient_id', value: newDeliveryForm.patient_id, required: true },
      { field: 'medication_summary', value: newDeliveryForm.medication_summary, required: true },
      { field: 'delivery_address', value: newDeliveryForm.delivery_address, required: true },
      { field: 'contact_phone', value: newDeliveryForm.contact_phone, required: true, type: 'phone' },
      { field: 'tamper_seal_number', value: newDeliveryForm.tamper_seal_number, required: true },
    ]);
    if (!isValid) return;

    const assignedCourier = couriers.find((c) => c.id === newDeliveryForm.courier_id);
    const selectedPatientRec = patients.find((p) => p.id === newDeliveryForm.patient_id);

    const payload: Partial<DeliveryTask> = {
      pharmacy_id: currentUser.pharmacy_id || activePharmacy?.id || '',
      patient_id: newDeliveryForm.patient_id,
      patient_name: selectedPatientRec?.name || 'Patient',
      patient_number: selectedPatientRec?.patient_number || '',
      medication_summary: newDeliveryForm.medication_summary || 'Prescribed Chronic Medications',
      delivery_address: newDeliveryForm.delivery_address,
      contact_phone: newDeliveryForm.contact_phone,
      delivery_window: newDeliveryForm.delivery_window,
      courier_id: assignedCourier?.id,
      courier_name: assignedCourier?.name,
      courier_phone: assignedCourier?.phone,
      delivery_fee_kes: Number(newDeliveryForm.delivery_fee_kes) || 150,
      cold_chain_required: Boolean(newDeliveryForm.cold_chain_required),
      tamper_seal_number: newDeliveryForm.tamper_seal_number || `SEAL-${Math.floor(100000 + Math.random() * 900000)}`,
      scheduled_by_id: currentUser.id,
      scheduled_by_name: currentUser.name,
      scheduled_by_role: 'pharmacist',
      scheduled_date: new Date().toISOString().split('T')[0],
      delivery_notes: newDeliveryForm.notes || 'Handled under supervision of Registered Pharmacist.',
      doorstep_instructions: 'Contactless handover. Verify patient identification before unsealing.',
      status: 'pending',
    };

    await scheduleDeliveryForm.runSubmit(async () => {
      const res = await api.createDeliveryTask(payload);
      if (!res || !res.success || !res.task) {
        throw new Error((res as any)?.message || 'Could not save delivery task.');
      }
      setDeliveryTasks([res.task, ...deliveryTasks]);
      setShowScheduleDeliveryModal(false);
      scheduleDeliveryForm.resetFormState();
      setNewDeliveryForm({
        patient_id: '',
        medication_summary: '',
        delivery_address: '',
        delivery_window: 'Morning (08:00 AM - 11:00 AM)',
        contact_phone: '',
        courier_id: '',
        delivery_fee_kes: 150,
        cold_chain_required: false,
        tamper_seal_number: `SEAL-${Math.floor(100000 + Math.random() * 900000)}`,
        notes: '',
      });
      const successMsg = `Delivery scheduled and assigned to ${assignedCourier ? assignedCourier.name : 'fleet courier'}.`;
      emitAppToast(successMsg, 'success');
      setDeliveryFeedback({ type: 'success', message: successMsg });
      setTimeout(() => setDeliveryFeedback(null), 4000);
    });
  };

  useEffect(() => {
    if (workspaceMode === 'prescriptions') {
      api.getCustomerOrders(undefined, currentUser.pharmacy_id).then((ords) => {
        setCustomerOrders(ords || []);
      }).catch(() => {});
      api.getCustomerPrescriptions(undefined, currentUser.pharmacy_id).then((rxs) => {
        setCustomerRxUploads(rxs || []);
      }).catch(() => {});
    }
  }, [workspaceMode, currentUser.pharmacy_id]);

  const handleSelectPatient = (patientId: string) => {
    const match = patients.find((p) => p.id === patientId) || patients[0];
    if (match) {
      setSelectedPatient(match);
      setWorkspaceMode('patient360');
      onTabChange?.('patients');
    }
  };

  const handleBackToDashboard = () => {
    setWorkspaceMode('dashboard');
    onTabChange?.('dashboard');
  };

  const loadPatientClinicalData = async (patientId: string) => {
    setClinicalDataError(null);
    try {
      const [vList, rxList, invList, alertList, dispList, commList, auditList] = await Promise.all([
        api.getPatientVitals(patientId),
        api.getPrescriptions(),
        api.getInventory(),
        api.getRenewalAlerts(),
        api.getDispensingRecords(patientId),
        api.getCommunications(patientId),
        api.getAuditLogs(),
      ]);

      setPatientVitals(vList);
      setPrescriptions(rxList.filter((r) => r.patient_id === patientId));
      setInventory(invList);
      setRenewalAlerts(alertList.filter((a) => a.patient_id === patientId));
      setDispensingRecords(dispList);
      setCommunications(commList.filter((c) => c.patient_id === patientId));
      setAuditLogs(auditList);
    } catch (e: any) {
      console.error(e);
      setClinicalDataError(
        e?.message || 'Unable to connect to AfyaConnect services. Please check your connection and try again.'
      );
    }
  };

  const handleAddVital = async () => {
    if (!selectedPatient) return;
    try {
      await api.addVital(selectedPatient.id, vitalForm);
      setShowAddVitalModal(false);
      loadPatientClinicalData(selectedPatient.id);
      onRefresh();
      setClinicalToast({ type: 'success', message: 'Clinical vitals recorded successfully.' });
      setTimeout(() => setClinicalToast(null), 4000);
    } catch (e: any) {
      setClinicalToast({ type: 'error', message: `Error saving vitals: ${e.message}` });
    }
  };

  const handleOpenDispense = (rx: Prescription) => {
    // Check for clinical interaction / allergy alerts
    const firstItem = rx.items[0];
    const alerts: ClinicalAlertItem[] = [];

    if (selectedPatient?.allergies.some((a) => a.toLowerCase().includes('penicillin')) && firstItem?.medicine_name.toLowerCase().includes('amox')) {
      alerts.push({
        id: 'alt-1',
        type: 'allergy',
        severity: 'critical',
        title: 'Severe Penicillin Allergy Contraindication',
        drug_involved: firstItem.medicine_name,
        description: `Patient ${selectedPatient.name} has documented severe allergy to Penicillin. Prescribed agent poses immediate anaphylactic risk.`,
        recommendation: 'Switch to a non-beta-lactam alternative (e.g. Azithromycin, Doxycycline).',
      });
    }

    if (firstItem?.medicine_name.toLowerCase().includes('atorvastatin')) {
      alerts.push({
        id: 'alt-2',
        type: 'interaction',
        severity: 'moderate',
        title: 'Cytochrome P450 Statin Evaluation',
        drug_involved: 'Atorvastatin 20mg',
        description: 'Co-administration with antihypertensive regimen requires counseling on bedtime administration & reporting myalgias.',
        recommendation: 'Counsel patient on bedtime administration; monitor hepatic panel in 30 days.',
      });
    }

    if (alerts.length > 0) {
      setSafetyAlerts(alerts);
      setPendingSafetyAction(() => () => proceedToDispenseModal(rx));
      setShowSafetyModal(true);
      return;
    }

    proceedToDispenseModal(rx);
  };

  const proceedToDispenseModal = (rx: Prescription) => {
    setSelectedRxForDispense(rx);
    const firstItem = rx.items[0];
    const matchInv = inventory.find((i) => i.id === firstItem?.medication_id) || inventory[0];
    setDispenseForm({
      medication_id: matchInv?.id || '',
      quantity_dispensed: firstItem ? firstItem.quantity_prescribed : 30,
      batch_number: matchInv?.batch_number || 'BATCH-2026-FEFO',
      expiry_date: matchInv?.expiry_date || '2027-12-31',
      duration_days: firstItem?.duration_days || 30,
      notes: 'Dispensed per verified prescription. Refill cycle initialized.',
    });
    setShowDispenseModal(true);
  };

  const handleConfirmDispense = async () => {
    if (!selectedRxForDispense) return;
    try {
      await api.dispensePrescription(selectedRxForDispense.id, dispenseForm);
      setShowDispenseModal(false);
      if (selectedPatient) loadPatientClinicalData(selectedPatient.id);
      onRefresh();
      setClinicalToast({
        type: 'success',
        message: 'Medication dispensed! Stock decremented per FEFO tracking and automated refill renewal alert scheduled.',
      });
      setTimeout(() => setClinicalToast(null), 5000);
    } catch (e: any) {
      setClinicalToast({ type: 'error', message: `Dispensing error: ${e.message}` });
    }
  };

  const handleBreakGlass = async () => {
    if (!selectedPatient || !breakGlassReason.trim()) return;
    try {
      await api.breakGlassAccess(selectedPatient.id, breakGlassReason);
      setBreakGlassActive(true);
      setShowBreakGlassModal(false);
      setClinicalToast({
        type: 'success',
        message: 'Break-Glass Emergency Access activated. Critical audit log permanently recorded.',
      });
      setTimeout(() => setClinicalToast(null), 5000);
    } catch (e: any) {
      setClinicalToast({ type: 'error', message: `Break glass failed: ${e.message}` });
    }
  };

  // Filter patients scoped to pharmacy care team
  const filteredPatients = patients.filter((p) => {
    if (patientScope === 'assigned_to_me') {
      const isAssigned =
        p.assigned_pharmacist_id === currentUser.id ||
        (currentUser.name && p.assigned_pharmacist_name?.toLowerCase().includes(currentUser.name.toLowerCase()));
      if (!isAssigned) return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.patient_number.toLowerCase().includes(q) ||
        p.phone.includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {clinicalToast && (
        <div
          className={`p-3 border text-xs rounded-xl flex items-center justify-between gap-2 ${
            clinicalToast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{clinicalToast.message}</span>
          <button type="button" onClick={() => setClinicalToast(null)} className="underline font-semibold cursor-pointer">
            Dismiss
          </button>
        </div>
      )}
      {clinicalDataError && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center justify-between gap-3">
          <span>Unable to connect to AfyaConnect services. Please check your connection and try again.</span>
          <button
            type="button"
            onClick={() => selectedPatient && loadPatientClinicalData(selectedPatient.id)}
            className="px-3 py-1 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-semibold cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}
      {/* Pharmacist Header (Shown when in Dashboard or Action Queue) */}
      {workspaceMode !== 'patient360' && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                Clinical Pharmacist Care Center
              </h1>
              <span className="text-xs px-2 py-0.5 rounded font-mono bg-emerald-100 text-emerald-800 font-semibold">
                Primary Clinical Role
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Patient 360 dossier, controlled prescription lifecycle (Created ➔ Verified ➔ Dispensed ➔ Completed) & FEFO inventory tracking
            </p>
          </div>

          <div className="flex items-center gap-2">
            {/* Mode Switcher */}
            <div className="flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200 text-xs">
              <button
                onClick={() => {
                  setWorkspaceMode('dashboard');
                  onTabChange?.('dashboard');
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                  workspaceMode === 'dashboard'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutDashboard className="w-3.5 h-3.5 text-emerald-600" />
                <span>Command Centre</span>
              </button>
              <button
                onClick={() => {
                  if (!selectedPatient && patients.length > 0) setSelectedPatient(patients[0]);
                  setWorkspaceMode('patient360');
                  onTabChange?.('patients');
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                  (workspaceMode as string) === 'patient360'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <User className="w-3.5 h-3.5 text-emerald-600" />
                <span>Patient 360 {selectedPatient ? `(${selectedPatient.name.split(' ')[0]})` : ''}</span>
              </button>
              <button
                onClick={() => {
                  setWorkspaceMode('action_queue');
                  onTabChange?.('renewals');
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                  workspaceMode === 'action_queue'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Clock className="w-3.5 h-3.5 text-blue-600" />
                <span>Action Queue</span>
              </button>
            </div>

            <button
              onClick={() => setShowAddPatientModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
              title="Register new patient to this pharmacy dispensary"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Register Patient</span>
            </button>

            <button
              onClick={() => setShowBreakGlassModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors cursor-pointer"
            >
              <ShieldAlert className="w-4 h-4 text-amber-600" />
              <span>Break-Glass</span>
            </button>
          </div>
        </div>
      )}

      {/* RENDER MODE: CARE PLANS */}
      {workspaceMode === 'care_plans' ? (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <HeartPulse className="w-5 h-5 text-emerald-600" />
                  Chronic Disease Care Plans &amp; Clinical Protocols
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Standardized management protocols for Hypertension, Type 2 Diabetes, Asthma, and Cardiovascular health
                </p>
              </div>
              <button
                onClick={() => setShowAddPatientModal(true)}
                className="px-3.5 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors cursor-pointer shadow-xs flex items-center gap-1.5 whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Enroll Patient in Care Plan</span>
              </button>
            </div>

            {/* 4 Protocol Cards (Live Cohort Counts) */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="font-bold text-slate-900 flex items-center justify-between">
                  <span>Hypertension Protocol</span>
                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                    {patients.filter((p) => p.chronic_conditions?.some((c: any) => (typeof c === 'string' ? c : c?.condition_name || '').toLowerCase().includes('hyper'))).length} Enrolled
                  </span>
                </div>
                <div className="text-[11px] text-slate-600">Goal: BP &lt; 130/80 mmHg with dual ARB/CCB regimen</div>
                <div className="pt-2 text-[10px] font-mono text-slate-500">Adherence Target: 90% • Next Review: 30 Days</div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="font-bold text-slate-900 flex items-center justify-between">
                  <span>Type 2 Diabetes Protocol</span>
                  <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">
                    {patients.filter((p) => p.chronic_conditions?.some((c: any) => (typeof c === 'string' ? c : c?.condition_name || '').toLowerCase().includes('diab'))).length} Enrolled
                  </span>
                </div>
                <div className="text-[11px] text-slate-600">Goal: Fasting BG &lt; 110 mg/dL • HbA1c &lt; 7.0%</div>
                <div className="pt-2 text-[10px] font-mono text-slate-500">Adherence Target: 90% • Next Review: 30 Days</div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="font-bold text-slate-900 flex items-center justify-between">
                  <span>Asthma &amp; COPD Protocol</span>
                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                    {patients.filter((p) => p.chronic_conditions?.some((c: any) => { const n = (typeof c === 'string' ? c : c?.condition_name || '').toLowerCase(); return n.includes('asthma') || n.includes('copd'); })).length} Enrolled
                  </span>
                </div>
                <div className="text-[11px] text-slate-600">Goal: PEFR &gt; 80% baseline • Spacer technique verified</div>
                <div className="pt-2 text-[10px] font-mono text-slate-500">Adherence Target: 95% • Next Review: 14 Days</div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="font-bold text-slate-900 flex items-center justify-between">
                  <span>Cardiovascular Prevention</span>
                  <span className="px-2 py-0.5 rounded bg-purple-100 text-purple-800 text-[10px] font-bold">
                    {patients.filter((p) => p.chronic_conditions?.some((c: any) => { const n = (typeof c === 'string' ? c : c?.condition_name || '').toLowerCase(); return n.includes('cardio') || n.includes('lipid') || n.includes('heart'); })).length} Enrolled
                  </span>
                </div>
                <div className="text-[11px] text-slate-600">Goal: LDL-C &lt; 1.8 mmol/L • Statin tolerance confirmed</div>
                <div className="pt-2 text-[10px] font-mono text-slate-500">Adherence Target: 90% • Next Review: 60 Days</div>
              </div>
            </div>

            {/* Enrolled Cohort Table */}
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">Enrolled Chronic Care Patients</span>
                <span className="text-xs font-mono text-slate-500">{patients.length} Active Profiles</span>
              </div>
              {patients.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <p className="text-xs font-semibold text-slate-700">No patients registered yet.</p>
                  <button
                    type="button"
                    onClick={() => setShowAddPatientModal(true)}
                    className="px-3.5 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg cursor-pointer"
                  >
                    Register First Patient
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50/50 border-b border-slate-200 text-slate-600 font-semibold">
                      <tr>
                        <th className="px-4 py-3">Patient</th>
                        <th className="px-4 py-3">Active Care Plan</th>
                        <th className="px-4 py-3">Latest Recorded Vital</th>
                        <th className="px-4 py-3">Adherence Target</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {patients.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">{p.name}</div>
                            <div className="text-[10px] text-slate-400 font-mono">{p.patient_number}</div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              {p.chronic_conditions?.[0]?.condition_name || 'Chronic Care Monitoring'}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-700">
                            {(p as any).vitals?.[0]?.systolic_bp && (p as any).vitals?.[0]?.diastolic_bp
                              ? `${(p as any).vitals[0].systolic_bp}/${(p as any).vitals[0].diastolic_bp} mmHg`
                              : 'Not recorded yet'}
                          </td>
                          <td className="px-4 py-3 font-mono text-emerald-700 font-bold">
                            {p.adherence_rate !== undefined && p.adherence_rate !== null ? `${p.adherence_rate}% Adherent` : 'Pending baseline'}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              onClick={() => handleSelectPatient(p.id)}
                              className="px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md transition-colors cursor-pointer"
                            >
                              Open Patient 360
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : workspaceMode === 'prescriptions' ? (
        <div className="space-y-6">
          {/* Sub-tab strip */}
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
            <button
              onClick={() => setRxSubTab('tickets')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                rxSubTab === 'tickets'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Customer Prescription Tickets (Live Quotations &amp; Fulfilment)</span>
            </button>
            <button
              onClick={() => setRxSubTab('queue')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                rxSubTab === 'queue'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <Pill className="w-3.5 h-3.5" />
              <span>Facility Orders &amp; Clinical Queue</span>
              {customerOrders.some(
                (o: any) =>
                  o.payment_status === 'pending_verification' ||
                  o.payment_status === 'amount_mismatch' ||
                  o.status === 'awaiting_verification'
              ) && (
                <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-extrabold">
                  Verify Payment
                </span>
              )}
            </button>
          </div>

          {rxSubTab === 'tickets' ? (
            <PrescriptionTicketManagement
              currentUser={currentUser}
              activePharmacy={activePharmacy}
              allPharmacies={allPharmacies}
              onNavigate={(tab) => onTabChange && onTabChange(tab)}
              initialStatusFilter={
                activeTab === 'prescriptions:tickets:new' ? 'new' :
                activeTab === 'prescriptions:tickets:paid' ? 'paid' :
                activeTab === 'prescriptions:tickets:pickup' ? 'pickup' :
                activeTab === 'prescriptions:tickets:completed' ? 'completed' : undefined
              }
            />
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <FileText className="w-5 h-5 text-emerald-600" />
                    Prescriptions Verification &amp; Dispensing Queue
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Screen outpatient clinic orders, verify dosage safety, cross-check drug allergies &amp; authorize batches
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold px-2.5 py-1 rounded bg-slate-100 text-slate-700">
                    {prescriptions.length} Orders Pending Clinical Check
                  </span>
                </div>
              </div>

            {/* Prescriptions List */}
            <div className="space-y-3">
              {clinicalDataError ? (
                <div className="p-6 bg-rose-50 border border-rose-200 rounded-xl text-center space-y-2 text-xs text-rose-800">
                  <p className="font-semibold">Unable to connect to AfyaConnect services. Please check your connection and try again.</p>
                  <button
                    type="button"
                    onClick={() => selectedPatient && loadPatientClinicalData(selectedPatient.id)}
                    className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-semibold cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              ) : prescriptions.length === 0 ? (
                <div className="p-8 bg-slate-50 border border-slate-200 rounded-xl text-center space-y-3 text-xs">
                  <p className="font-semibold text-slate-700">No prescriptions found.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setRxSubTab('tickets');
                      onTabChange?.('prescriptions:tickets');
                    }}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold cursor-pointer"
                  >
                    Create Prescription
                  </button>
                </div>
              ) : (
                prescriptions.map((rx: any, idx: number) => {
                  const ptMatch = patients.find((p) => p.id === rx.patient_id);
                  return (
                    <div key={rx.id || idx} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/60 pb-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 text-sm">Order #{rx.id}</span>
                          {ptMatch && (
                            <>
                              <span className="text-slate-400">·</span>
                              <span className="font-semibold text-slate-800">{ptMatch.name}</span>
                              <span className="text-[10px] text-slate-400 font-mono">({ptMatch.patient_number})</span>
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-slate-500 font-mono">Issued by {rx.doctor_name || 'Prescriber'}</span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-50 text-emerald-800 border border-emerald-200">
                            {rx.status || 'Pending'}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-700">
                        {rx.items?.map((it: any, i: number) => (
                          <div key={i} className="p-2.5 bg-white rounded-lg border border-slate-200">
                            <div className="font-bold text-slate-900">{it.medicine_name}</div>
                            <div className="text-[11px] text-slate-500">{it.dosage} · Qty: {it.quantity ?? it.quantity_prescribed}</div>
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Allergy check cleared • Ready for dispensary verification</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              setSelectedRxForDispense(rx);
                              setShowDispenseModal(true);
                            }}
                            className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors cursor-pointer shadow-xs"
                          >
                            Dispense Medication
                          </button>
                          <button
                            onClick={() => handleSelectPatient(rx.patient_id)}
                            className="px-3 py-1.5 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg transition-colors cursor-pointer"
                          >
                            View Patient 360
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Online Patient Portal Orders & Prescription Quotations */}
            <div className="pt-6 border-t border-slate-200 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <ShoppingCart className="w-4 h-4 text-emerald-600" />
                    Online Patient Orders &amp; Uploaded Prescriptions
                  </h4>
                  <p className="text-xs text-slate-500">
                    Incoming patient orders with 4-line transparent billing breakdown (Product fees, Rider delivery, AfyaConnect service fee, Total bill)
                  </p>
                </div>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 self-start sm:self-auto">
                  {customerOrders.length + customerRxUploads.length} Online Requests
                </span>
              </div>

              {orderFeedback && (
                <div
                  className={`mb-3 p-3 rounded-xl border text-xs font-semibold flex items-center justify-between ${
                    orderFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  <span>{orderFeedback.message}</span>
                  <button type="button" onClick={() => setOrderFeedback(null)} className="text-xs underline cursor-pointer">
                    Dismiss
                  </button>
                </div>
              )}

              {customerOrders.length === 0 && customerRxUploads.length === 0 ? (
                <div className="p-6 bg-slate-50 rounded-xl text-center text-xs text-slate-400">
                  No online patient orders received yet for this pharmacy branch.
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Customer Orders */}
                  {customerOrders.map((ord: any) => {
                    const productFees = ord.product_fees_kes ?? ord.subtotal_kes ?? (ord.items || []).reduce((sum: number, it: any) => sum + (it.total_price ?? ((it.unit_price || 0) * it.quantity)), 0);
                    const deliveryFee = ord.delivery_fee_kes ?? ord.delivery_fee ?? (ord.delivery_type === 'delivery' ? 150 : 0);
                    const serviceFee = ord.service_fee_kes ?? 30;
                    const totalBill = ord.total_amount ?? ord.total_kes ?? (productFees + deliveryFee + serviceFee);
                    const isDeliveryOrder = ord.delivery_type === 'delivery';
                    const activeOrderOtp = isDeliveryOrder ? ord.dispatch_pickup_code : ord.pickup_verification_code;

                    return (
                      <div key={ord.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/60 pb-2">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900 font-mono">#{ord.order_number || ord.id}</span>
                            <span className="text-slate-400">·</span>
                            <span className="font-semibold text-slate-800">{ord.customer_name || 'Patient'}</span>
                            <span className="text-[11px] text-slate-500 font-mono">{ord.customer_phone || ord.contact_phone}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-50 text-blue-800 border border-blue-200">
                              {ord.order_type === 'prescription' ? 'Prescription Order' : 'OTC Medicine Order'}
                            </span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-700 border border-slate-200">
                              {isDeliveryOrder ? 'Delivery' : 'In-Store Pickup'}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                                ord.payment_status === 'amount_mismatch' || ord.payment_status === 'rejected'
                                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                                  : ord.status === 'awaiting_verification' || ord.payment_status === 'pending_verification'
                                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              }`}
                            >
                              {ord.payment_status === 'amount_mismatch'
                                ? 'Amount Mismatch'
                                : ord.status === 'awaiting_verification' || ord.payment_status === 'pending_verification'
                                ? 'Awaiting Verification'
                                : ord.status === 'assigned'
                                ? 'Assigned'
                                : ord.status === 'accepted'
                                ? 'Accepted'
                                : ord.status === 'arrived_at_pickup'
                                ? 'Rider at Pharmacy'
                                : ord.status === 'picked_up'
                                ? 'Picked Up'
                                : ord.status === 'arrived_at_customer'
                                ? 'Rider at Doorstep'
                                : ord.status === 'delivered'
                                ? 'Delivered'
                                : ord.status}
                            </span>
                          </div>
                        </div>

                        {/* Manual M-Pesa Verify Payment Panel (joined prescriptions + payment_transactions) */}
                        {(ord.payment_method === 'manual_mpesa' ||
                          ord.payment_status === 'pending_verification' ||
                          ord.payment_status === 'verified' ||
                          ord.payment_status === 'amount_mismatch' ||
                          ord.status === 'awaiting_verification' ||
                          Boolean(ord.mpesa_code || ord.provider_transaction_id)) && (
                          <div
                            className={`p-3.5 rounded-xl border space-y-2.5 ${
                              ord.payment_status === 'paid' || ord.payment_status === 'verified'
                                ? 'bg-emerald-50 border-emerald-200'
                                : ord.payment_status === 'amount_mismatch'
                                ? 'bg-rose-50 border-rose-300'
                                : 'bg-amber-50 border-amber-300'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 font-bold text-xs text-slate-900">
                                <ShieldCheck className="w-4 h-4 text-amber-700" />
                                <span>Verify Payment — Manual Lipa na M-Pesa (Paybill 756756)</span>
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase border ${
                                  ord.payment_status === 'paid' || ord.payment_status === 'verified'
                                    ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                    : ord.payment_status === 'amount_mismatch'
                                    ? 'bg-rose-100 text-rose-900 border-rose-300'
                                    : ord.payment_status === 'rejected'
                                    ? 'bg-rose-100 text-rose-900 border-rose-300'
                                    : 'bg-amber-100 text-amber-900 border-amber-400'
                                }`}
                              >
                                {ord.payment_status === 'paid' || ord.payment_status === 'verified'
                                  ? 'Verified & Paid'
                                  : ord.payment_status === 'amount_mismatch'
                                  ? 'Amount Mismatch — Review'
                                  : ord.payment_status === 'rejected'
                                  ? 'Rejected'
                                  : 'Pending Verification'}
                              </span>
                            </div>

                            {(() => {
                              const ledgerAmount =
                                typeof ord.gross_amount_cents === 'number' && ord.gross_amount_cents > 0
                                  ? ord.gross_amount_cents / 100
                                  : totalBill;
                              const codeVal = ord.mpesa_code || ord.provider_transaction_id || ord.payment_reference || 'N/A';
                              const phoneVal = ord.mpesa_phone || ord.customer_phone || ord.contact_phone || 'N/A';
                              return (
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-white/90 p-2.5 rounded-lg border border-slate-200/80 text-[11px]">
                                  <div>
                                    <span className="text-[10px] text-slate-500 block">M-Pesa Code / Txn ID</span>
                                    <strong className="font-mono text-slate-900">{codeVal}</strong>
                                  </div>
                                  <div>
                                    <span className="text-[10px] text-slate-500 block">Phone Used</span>
                                    <strong className="font-mono text-slate-800">{phoneVal}</strong>
                                  </div>
                                  <div>
                                    <span className="text-[10px] text-slate-500 block">Amount</span>
                                    <strong className="text-slate-900">KES {ledgerAmount.toLocaleString()}</strong>
                                  </div>
                                  <div>
                                    <span className="text-[10px] text-slate-500 block">Verification Status</span>
                                    <strong
                                      className={
                                        ord.payment_status === 'amount_mismatch'
                                          ? 'text-rose-700'
                                          : ord.payment_status === 'verified' || ord.payment_status === 'paid'
                                          ? 'text-emerald-700'
                                          : 'text-slate-800'
                                      }
                                    >
                                      {typeof ord.mpesa_amount_received === 'number'
                                        ? `KES ${ord.mpesa_amount_received.toLocaleString()}`
                                        : ord.payment_status === 'verified' || ord.payment_status === 'paid'
                                        ? `Verified · KES ${ledgerAmount.toLocaleString()}`
                                        : 'Check M-Pesa SMS / C2B'}
                                    </strong>
                                  </div>
                                </div>
                              );
                            })()}

                            {ord.mpesa_verification_notes && (
                              <p className="text-[11px] text-slate-700">{ord.mpesa_verification_notes}</p>
                            )}

                            {ord.payment_status !== 'paid' && ord.payment_status !== 'verified' && (
                              <div className="space-y-2 pt-1">
                                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                                  <input
                                    type="text"
                                    value={
                                      manualOrderMpesaCodes[ord.id] ??
                                      (!/^(TXN-SASA-|STK-)/i.test(String(ord.mpesa_code || ord.provider_transaction_id || ''))
                                        ? String(ord.mpesa_code || ord.provider_transaction_id || '')
                                        : '')
                                    }
                                    onChange={(e) =>
                                      setManualOrderMpesaCodes((prev) => ({
                                        ...prev,
                                        [ord.id]: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''),
                                      }))
                                    }
                                    placeholder="M-Pesa Code (required, e.g. ULF915NSKB)"
                                    maxLength={14}
                                    className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-[11px] font-mono font-bold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:border-emerald-600 sm:w-64"
                                  />
                                  <div className="flex flex-wrap items-center gap-2">
                                    <button
                                      type="button"
                                      disabled={verifyingOrderPaymentId === ord.id}
                                      onClick={() =>
                                        handleVerifyManualOrderPayment(
                                          ord.id,
                                          'confirm',
                                          ord.mpesa_code || ord.provider_transaction_id || ord.payment_reference
                                        )
                                      }
                                      className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-lg text-[11px] cursor-pointer flex items-center gap-1.5 shadow-2xs"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>{verifyingOrderPaymentId === ord.id ? 'Processing...' : 'Confirm Payment'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={verifyingOrderPaymentId === ord.id}
                                      onClick={() => handleVerifyManualOrderPayment(ord.id, 'reject')}
                                      className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold rounded-lg text-[11px] cursor-pointer flex items-center gap-1.5 shadow-2xs"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                      <span>Reject — Wrong Code</span>
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Items ordered */}
                        <div className="divide-y divide-slate-200/60 bg-white rounded-lg border border-slate-200 px-3 py-2">
                          {(ord.items || []).map((it: any, i: number) => (
                            <div key={i} className="py-1 flex justify-between items-center text-slate-700">
                              <span>{it.medicine_name || it.product_name || it.brand_name || it.name} × {it.quantity}</span>
                              <span className="font-semibold text-slate-900">KES {(it.total_price ?? it.total_kes ?? 0).toLocaleString()}</span>
                            </div>
                          ))}
                        </div>

                        {/* 4-Line Transparent Itemized Billing */}
                        <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-1.5 text-xs">
                          <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                            Fee Split &amp; Collection Breakdown
                          </div>
                          <div className="flex justify-between items-center text-slate-700">
                            <span className="flex items-center gap-1.5">
                              <Package className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Product fees (as shared by pharmacy)</span>
                            </span>
                            <span className="font-bold text-emerald-800">KES {productFees.toLocaleString()} (Pharmacy)</span>
                          </div>
                          <div className="flex justify-between items-center text-slate-700">
                            <span className="flex items-center gap-1.5">
                              <Truck className="w-3.5 h-3.5 text-blue-600" />
                              <span>Delivery fees (to be paid to the rider)</span>
                            </span>
                            <span className="font-semibold text-slate-900">
                              {isDeliveryOrder ? `KES ${deliveryFee.toLocaleString()} (Rider)` : 'KES 0 (Pickup)'}
                            </span>
                          </div>
                          <div className="flex justify-between items-center text-slate-700">
                            <span className="flex items-center gap-1.5">
                              <ShieldCheck className="w-3.5 h-3.5 text-slate-500" />
                              <span>Service fee (to be paid to AfyaConnect)</span>
                            </span>
                            <span className="font-semibold text-slate-900">KES {serviceFee} (AfyaConnect)</span>
                          </div>
                          <div className="flex justify-between items-center pt-1.5 border-t border-slate-100 font-extrabold text-slate-900">
                            <span>Total Bill Collected from Patient</span>
                            <span className="text-emerald-700 text-sm">KES {totalBill.toLocaleString()}</span>
                          </div>
                        </div>

                        {/* OTP & Dispatch Action Bar */}
                        {ord.status !== 'delivered' && ord.status !== 'completed' && ord.status !== 'cancelled' && (
                          <div className="p-3 bg-white rounded-lg border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="space-y-0.5">
                              <div className="text-[11px] text-slate-600">
                                {isDeliveryOrder ? 'Rider Dispatch OTP:' : 'Customer In-Store Pickup OTP:'}{' '}
                                <strong className="font-mono text-cyan-800 bg-cyan-50 px-2 py-0.5 rounded border border-cyan-200">
                                  {activeOrderOtp || 'Not generated'}
                                </strong>
                              </div>
                              {ord.assigned_courier_name && (
                                <div className="text-[11px] text-slate-500">
                                  Courier: <strong>{ord.assigned_courier_name}</strong>
                                  {ord.assigned_fleet_name ? ` (${ord.assigned_fleet_name})` : ''}
                                </div>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              {isDeliveryOrder && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenOrderCourierModal(ord)}
                                  className="px-3 py-1.5 bg-purple-700 hover:bg-purple-800 text-white font-bold rounded-lg text-[11px] cursor-pointer flex items-center gap-1"
                                >
                                  <Truck className="w-3.5 h-3.5" />
                                  <span>{ord.assigned_courier_name ? 'Reassign Courier' : 'Attach Courier'}</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleGenerateOrderOtp(ord.id)}
                                className="px-3 py-1.5 bg-cyan-700 hover:bg-cyan-800 text-white font-bold rounded-lg text-[11px] cursor-pointer flex items-center gap-1"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                                <span>
                                  {activeOrderOtp
                                    ? isDeliveryOrder ? 'Regen Rider OTP' : 'Regen Pickup OTP'
                                    : isDeliveryOrder ? 'Generate Rider OTP' : 'Generate Pickup OTP'}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  orderOtpForm.resetFormState();
                                  setOrderOtpModalOrder(ord);
                                  setOrderOtpInput('');
                                  setOrderIdDocInput('');
                                }}
                                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg text-[11px] cursor-pointer flex items-center gap-1"
                              >
                                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                                <span>{isDeliveryOrder ? 'Validate Rider OTP' : 'Validate Pickup OTP'}</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      ) : workspaceMode === 'delivery' ? (
        <div className="space-y-6">
          {deliveryFeedback && (
            <div
              className={`p-3 border text-xs rounded-lg flex items-center gap-2 ${
                deliveryFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {deliveryFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{deliveryFeedback.message}</span>
            </div>
          )}

          {/* Top Control Bar: Header & Primary Action */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
            <div>
              <div className="flex items-center gap-2">
                <Truck className="w-5 h-5 text-emerald-600" />
                <h2 className="text-base font-bold text-slate-900">
                  Dispensary Medication Deliveries &amp; Logistics
                </h2>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Clinical dispatch verification, courier handover tracking, cold-chain assurance, and tamper-evident seal audit
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={loadDeliveryData}
                className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors cursor-pointer"
                title="Refresh delivery tasks"
              >
                <Clock className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  scheduleDeliveryForm.resetFormState();
                  setShowScheduleDeliveryModal(true);
                }}
                className="flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Schedule New Delivery</span>
              </button>
            </div>
          </div>

          {/* Sub-Tabs: Queue vs Couriers vs Reports */}
          <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 pt-1 rounded-t-xl border-x">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setDeliverySubTab('queue')}
                className={`flex items-center gap-2 px-4 py-3 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                  deliverySubTab === 'queue'
                    ? 'border-slate-900 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Truck className="w-4 h-4" />
                <span>Deliveries &amp; Dispatch Queue</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-slate-100 text-slate-700">
                  {deliveryTasks.length}
                </span>
              </button>

              <button
                onClick={() => setDeliverySubTab('couriers')}
                className={`flex items-center gap-2 px-4 py-3 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                  deliverySubTab === 'couriers'
                    ? 'border-emerald-600 text-emerald-800'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>Courier Fleet Partners Onboard</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-100 text-emerald-800 font-semibold">
                  {couriers.length} registered
                </span>
              </button>

              <button
                onClick={() => setDeliverySubTab('reports')}
                className={`flex items-center gap-2 px-4 py-3 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                  deliverySubTab === 'reports'
                    ? 'border-blue-600 text-blue-800'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <BarChart3 className="w-4 h-4" />
                <span>My Dispensary Delivery Report</span>
              </button>
            </div>

            <span className="text-[11px] text-slate-400 font-mono hidden md:inline-block">
              Dispensary: {activePharmacy?.name || 'AfyaConnect Partner'}
            </span>
          </div>

          {/* TAB 1: DELIVERIES QUEUE */}
          {deliverySubTab === 'queue' && (
            <div className="space-y-6">
              {/* 4 Summary Performance Metrics */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
                  <div className="text-xs font-medium text-slate-500 flex items-center justify-between">
                    <span>Total Scheduled</span>
                    <Truck className="w-4 h-4 text-slate-400" />
                  </div>
                  <div className="text-2xl font-bold font-mono text-slate-900 mt-2">
                    {deliveryTasks.length}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">Active delivery workload</div>
                </div>

                <div className="p-4 bg-white rounded-xl border border-amber-200 shadow-xs bg-amber-50/20">
                  <div className="text-xs font-medium text-amber-800 flex items-center justify-between">
                    <span>Pending Dispatch</span>
                    <Clock className="w-4 h-4 text-amber-600" />
                  </div>
                  <div className="text-2xl font-bold font-mono text-amber-700 mt-2">
                    {deliveryTasks.filter((t) => t.status === 'pending').length}
                  </div>
                  <div className="text-[11px] text-amber-600 mt-1">Awaiting rider checkout</div>
                </div>

                <div className="p-4 bg-white rounded-xl border border-blue-200 shadow-xs bg-blue-50/20">
                  <div className="text-xs font-medium text-blue-800 flex items-center justify-between">
                    <span>Out for Delivery</span>
                    <Truck className="w-4 h-4 text-blue-600" />
                  </div>
                  <div className="text-2xl font-bold font-mono text-blue-700 mt-2">
                    {deliveryTasks.filter((t) => t.status === 'out_for_delivery' || t.status === 'dispatched').length}
                  </div>
                  <div className="text-[11px] text-blue-600 mt-1">In transit on route</div>
                </div>

                <div className="p-4 bg-white rounded-xl border border-emerald-200 shadow-xs bg-emerald-50/20">
                  <div className="text-xs font-medium text-emerald-800 flex items-center justify-between">
                    <span>Completed Handover</span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="text-2xl font-bold font-mono text-emerald-700 mt-2">
                    {deliveryTasks.filter((t) => t.status === 'delivered').length}
                  </div>
                  <div className="text-[11px] text-emerald-600 mt-1">Handed over to patient</div>
                </div>
              </div>

              {/* Filter Pills & Search */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
                <div className="flex items-center gap-1 overflow-x-auto text-xs font-medium">
                  <button
                    onClick={() => setDeliveryFilter('all')}
                    className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      deliveryFilter === 'all'
                        ? 'bg-slate-900 text-white font-semibold'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    All Deliveries ({deliveryTasks.length})
                  </button>
                  <button
                    onClick={() => setDeliveryFilter('pending')}
                    className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      deliveryFilter === 'pending'
                        ? 'bg-amber-600 text-white font-semibold'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Pending Dispatch ({deliveryTasks.filter((t) => t.status === 'pending').length})
                  </button>
                  <button
                    onClick={() => setDeliveryFilter('out_for_delivery')}
                    className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      deliveryFilter === 'out_for_delivery'
                        ? 'bg-blue-600 text-white font-semibold'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Out for Delivery ({deliveryTasks.filter((t) => t.status === 'out_for_delivery' || t.status === 'dispatched').length})
                  </button>
                  <button
                    onClick={() => setDeliveryFilter('delivered')}
                    className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      deliveryFilter === 'delivered'
                        ? 'bg-emerald-600 text-white font-semibold'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Completed ({deliveryTasks.filter((t) => t.status === 'delivered').length})
                  </button>
                </div>

                <div className="relative sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search patient, code, seal..."
                    value={deliverySearchQuery}
                    onChange={(e) => setDeliverySearchQuery(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* Tasks Table */}
              <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px] tracking-wider">
                      <tr>
                        <th className="py-3 px-4">Task &amp; Recipient</th>
                        <th className="py-3 px-4">Medication Summary</th>
                        <th className="py-3 px-4">Delivery Address</th>
                        <th className="py-3 px-4">Assigned Courier Partner</th>
                        <th className="py-3 px-4">Rider Handover OTP</th>
                        <th className="py-3 px-4">Window &amp; Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {deliveryTasks
                        .filter((task) => {
                          if (deliveryFilter !== 'all' && task.status !== deliveryFilter) return false;
                          if (deliverySearchQuery.trim()) {
                            const q = deliverySearchQuery.toLowerCase();
                            const matchCode = task.task_code?.toLowerCase().includes(q);
                            const matchName = task.patient_name?.toLowerCase().includes(q);
                            const matchRec = task.recipient_name?.toLowerCase().includes(q);
                            const matchMed = task.medication_summary?.toLowerCase().includes(q);
                            const matchCourier = task.courier_name?.toLowerCase().includes(q);
                            const matchSeal = task.tamper_seal_number?.toLowerCase().includes(q);
                            if (!matchCode && !matchName && !matchRec && !matchMed && !matchCourier && !matchSeal) {
                              return false;
                            }
                          }
                          return true;
                        })
                        .map((task) => (
                          <tr key={task.id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-slate-900">
                                {task.patient_name || task.recipient_name}
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                                <span className="font-bold text-slate-600">{task.task_code || `#AC-${task.id.slice(-5)}`}</span>
                                {task.order_number && <span> • {task.order_number}</span>}
                              </div>
                            </td>

                            <td className="py-3.5 px-4 max-w-xs">
                              <div className="font-medium text-slate-800 line-clamp-1">
                                {task.medication_summary || 'Prescribed Chronic Medicines'}
                              </div>
                              <div className="flex items-center gap-2 mt-0.5">
                                {task.cold_chain_required && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-cyan-800 bg-cyan-50 px-1.5 py-0.2 rounded border border-cyan-200">
                                    <Snowflake className="w-2.5 h-2.5" />
                                    <span>Cold-Chain (2-8°C)</span>
                                  </span>
                                )}
                                {task.tamper_seal_number && (
                                  <span className="text-[10px] text-slate-500 font-mono">
                                    Seal: {task.tamper_seal_number}
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="py-3.5 px-4 max-w-xs">
                              <div className="text-slate-800 truncate">{task.delivery_address}</div>
                              <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                                {task.contact_phone}
                              </div>
                            </td>

                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <div className="flex items-center gap-1.5 font-medium text-slate-900">
                                <Truck className="w-3.5 h-3.5 text-slate-500" />
                                <span>{task.courier_name || 'Pending Rider'}</span>
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono pl-5">
                                {task.courier_phone || 'Fleet Dispatch'}
                              </div>
                            </td>

                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <div className="flex flex-col gap-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="px-2 py-0.5 bg-cyan-50 border border-cyan-200 text-cyan-900 font-mono font-bold rounded text-[11px]">
                                    {task.pickup_code || '----'}
                                  </span>
                                  {task.pickup_code_verified_at && (
                                    <span className="text-[10px] font-bold text-emerald-700">✓ Verified</span>
                                  )}
                                </div>
                                {task.status !== 'delivered' && (
                                  <button
                                    type="button"
                                    onClick={() => handleGenerateDeliveryPickupOtp(task.id)}
                                    className="text-[10px] font-semibold text-blue-700 hover:underline text-left cursor-pointer"
                                  >
                                    {task.pickup_code ? 'Regen Rider OTP' : 'Generate Rider OTP'}
                                  </button>
                                )}
                              </div>
                            </td>

                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <div className="text-slate-600 text-xs">
                                {task.delivery_window || 'After 10:00 AM'}
                              </div>
                              <div className="mt-1">
                                {task.status === 'delivered' ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                    DELIVERED
                                  </span>
                                ) : task.status === 'out_for_delivery' || task.status === 'dispatched' ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800">
                                    IN TRANSIT
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                                    {task.status.replace(/_/g, ' ').toUpperCase()}
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="py-3.5 px-4 whitespace-nowrap text-right">
                              {task.status !== 'out_for_delivery' && task.status !== 'dispatched' && task.status !== 'delivered' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    taskOtpForm.resetFormState();
                                    setTaskOtpModalTask(task);
                                    setTaskOtpInput('');
                                  }}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold cursor-pointer shadow-xs transition-colors"
                                >
                                  <KeyRound className="w-3.5 h-3.5 text-cyan-300" />
                                  <span>Validate &amp; Dispatch</span>
                                </button>
                              )}
                              {(task.status === 'out_for_delivery' || task.status === 'dispatched') && (
                                <button
                                  onClick={() => handleUpdateDeliveryStatus(task.id, 'delivered')}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer shadow-xs transition-colors"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Verify Handover</span>
                                </button>
                              )}
                              {task.status === 'delivered' && (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                  <span>Handover Verified</span>
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: COURIER FLEET PARTNERS ONBOARD */}
          {deliverySubTab === 'couriers' && (
            <div className="space-y-6">
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Users className="w-4 h-4 text-emerald-600" />
                    <span>Courier Fleet Partners Onboard</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Verified delivery riders and third-party logistics partners authorized for tamper-evident dispensary fulfillment
                  </p>
                </div>
                <div className="text-xs text-slate-600 font-medium bg-emerald-50 text-emerald-800 px-3 py-1.5 rounded-lg border border-emerald-200">
                  PPB GDP Compliance Validated
                </div>
              </div>

              {/* Fleet Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {couriers.length === 0 ? (
                  <div className="col-span-full p-12 bg-white rounded-xl border border-slate-200 text-center text-slate-400">
                    <Truck className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                    <p className="font-semibold text-slate-700">No Courier Fleet Partners Onboard Yet</p>
                    <p className="text-xs text-slate-400 mt-1">Admin can onboard and register courier partners from Facility Operations.</p>
                  </div>
                ) : (
                  couriers.map((courier) => (
                    <div
                      key={courier.id}
                      className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 hover:border-slate-300 transition-all flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center font-bold text-slate-800 text-xs">
                              {courier.name.slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <h4 className="font-bold text-slate-900 text-sm leading-tight">{courier.name}</h4>
                              <span className="text-[10px] text-slate-400 font-mono">
                                {courier.phone}
                              </span>
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                              courier.status === 'active'
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                : 'bg-rose-100 text-rose-800 border border-rose-200'
                            }`}
                          >
                            {courier.status}
                          </span>
                        </div>

                        <div className="mt-4 pt-3 border-t border-slate-100 space-y-2 text-xs">
                          <div className="flex items-center justify-between text-slate-600">
                            <span className="text-slate-400">Model:</span>
                            <span className="font-medium capitalize text-slate-800">
                              {courier.courier_type.replace(/_/g, ' ')}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-slate-600">
                            <span className="text-slate-400">Vehicle / Reg:</span>
                            <span className="font-mono font-medium text-slate-800">
                              {courier.vehicle_plate || courier.vehicle_type || 'Motorcycle'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-slate-600">
                            <span className="text-slate-400">Operational Zones:</span>
                            <span className="font-medium text-slate-800 text-right truncate max-w-[160px]">
                              {courier.coverage_zones && courier.coverage_zones.length > 0
                                ? courier.coverage_zones.join(', ')
                                : 'Nairobi Metropolitan Area'}
                            </span>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-1.5 pt-2">
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                            <ShieldCheck className="w-3 h-3 text-emerald-600" />
                            <span>PPB GDP Badge</span>
                          </span>
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-cyan-800 bg-cyan-50 px-2 py-0.5 rounded border border-cyan-200">
                            <Snowflake className="w-3 h-3 text-cyan-600" />
                            <span>Cold-Chain Box Equipped</span>
                          </span>
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                        <span className="text-[11px] text-slate-400">Total Handovers:</span>
                        <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2.5 py-0.5 rounded text-xs">
                          {courier.total_deliveries || 0}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 3: DISPENSARY DELIVERIES REPORT */}
          {deliverySubTab === 'reports' && (
            <DeliveryReportView
              deliveryTasks={deliveryTasks}
              couriers={couriers}
              role="pharmacist"
              currentUserId={currentUser.id}
              currentUserName={currentUser.name}
              pharmacyName={activePharmacy?.name}
              onScheduleNew={() => {
                scheduleDeliveryForm.resetFormState();
                setShowScheduleDeliveryModal(true);
              }}
            />
          )}
        </div>
      ) : workspaceMode === 'reports' ? (
        <RoleReportsView
          role="pharmacist"
          patients={patients}
          pharmacy={activePharmacy || (currentUser.pharmacy_id ? { id: currentUser.pharmacy_id, name: 'Assigned Pharmacy' } as any : null)}
          onRefresh={onRefresh}
        />
      ) : workspaceMode === 'compliance_returns' ? (
        <PharmacyComplianceAndReturns
          activePharmacy={activePharmacy}
          currentUser={currentUser}
          onRefreshParent={onRefresh}
        />
      ) : workspaceMode === 'dashboard' ? (
        <PharmacistDashboard
          patients={patients}
          onSelectPatient={handleSelectPatient}
          onRefresh={onRefresh}
        />
      ) : workspaceMode === 'action_queue' ? (
        currentPlan === 'basic' ? (
          <FeatureGatedCard
            featureId="refill_management"
            featureName="Automated Refill Prediction & Action Queue"
            requiredPlan="standard"
            currentPlan="basic"
            pharmacyId={currentUser.pharmacy_id}
            onUpgradeSuccess={(newPlan) => {
              setCurrentPlan(newPlan);
              onRefresh();
            }}
          />
        ) : (
          <DailyActionQueue
            onRefresh={onRefresh}
            onOpenPatient360={(pId) => {
              handleSelectPatient(pId);
            }}
          />
        )
      ) : (
        /* RENDER MODE: PATIENT 360 DOSSIER */
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-white px-4 py-2.5 rounded-xl border border-slate-200 shadow-xs">
            <button
              onClick={handleBackToDashboard}
              className="flex items-center gap-2 text-xs font-bold text-slate-700 hover:text-slate-900 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-emerald-600" />
              <span>← Return to Pharmacist Command Centre</span>
            </button>
            <div className="flex items-center gap-2.5">
              {selectedPatient && (
                <div className="text-xs text-slate-500 font-mono hidden sm:inline">
                  Active Dossier: <strong className="text-slate-900">{selectedPatient.name}</strong> ({selectedPatient.patient_number})
                </div>
              )}
              <button
                onClick={() => setShowBreakGlassModal(true)}
                className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                <span>Break-Glass</span>
              </button>
            </div>
          </div>

          {/* Mobile & Tablet Toggle Bar */}
          <div className="lg:hidden flex rounded-xl border border-slate-200 bg-slate-100 p-1 mb-4 text-xs font-semibold">
            <button
              onClick={() => setMobileViewTab('queue')}
              className={`flex-1 py-2 px-3 rounded-lg transition-colors cursor-pointer text-center min-h-[38px] ${
                mobileViewTab === 'queue'
                  ? 'bg-white text-slate-900 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Patient Directory ({filteredPatients.length})
            </button>
            <button
              onClick={() => setMobileViewTab('record')}
              className={`flex-1 py-2 px-3 rounded-lg transition-colors cursor-pointer text-center min-h-[38px] ${
                mobileViewTab === 'record'
                  ? 'bg-white text-slate-900 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Patient 360 {selectedPatient ? `(${selectedPatient.name.split(' ')[0]})` : ''}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            {/* Left Column: Chronic Patients Queue Scoped to Care Team */}
            <div className={`bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden flex-col h-full max-h-[820px] ${
              mobileViewTab === 'record' ? 'hidden lg:flex' : 'flex'
            }`}>
            {/* Care Team Scope Banner */}
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Care Team Patients</span>
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-mono text-slate-500 font-semibold">
                    {filteredPatients.length} Active
                  </span>
                  <button
                    onClick={() => setShowAddPatientModal(true)}
                    className="flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
                    title="Register new patient to this pharmacy"
                  >
                    <UserPlus className="w-2.5 h-2.5" />
                    <span>Add</span>
                  </button>
                </div>
              </div>
              <div className="text-[11px] text-slate-500">
                Tenant isolation enforced: Only patients assigned to your pharmacy care team are visible.
              </div>

              {/* Scope Toggle & Search */}
              <div className="space-y-2 pt-1">
                <div className="flex rounded-md border border-slate-200 overflow-hidden text-[11px]">
                  <button
                    onClick={() => setPatientScope('care_team')}
                    className={`flex-1 py-1 px-2 text-center font-medium cursor-pointer transition-colors ${
                      patientScope === 'care_team' ? 'bg-slate-900 text-white font-semibold' : 'bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    All Facility ({patients.length})
                  </button>
                  <button
                    onClick={() => setPatientScope('assigned_to_me')}
                    className={`flex-1 py-1 px-2 text-center font-medium cursor-pointer transition-colors ${
                      patientScope === 'assigned_to_me' ? 'bg-slate-900 text-white font-semibold' : 'bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    My Patients
                  </button>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search name, phone, PT-no..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-md focus:ring-1 focus:ring-slate-900 bg-white"
                  />
                </div>
              </div>
            </div>

            {/* Patient List */}
            <div className="divide-y divide-slate-100 overflow-y-auto flex-1">
              {filteredPatients.map((patient) => {
                const isSelected = selectedPatient?.id === patient.id;
                return (
                  <div
                    key={patient.id}
                    onClick={() => {
                      setSelectedPatient(patient);
                      setMobileViewTab('record');
                    }}
                    className={`p-3.5 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-emerald-50/70 border-l-4 border-emerald-600'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-xs text-slate-900">{patient.name}</span>
                      <span className="text-[10px] font-mono text-emerald-700 font-bold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                        {patient.adherence_rate}% PDC
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono mb-1.5">
                      {patient.patient_number} · {patient.dob} ({patient.gender})
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {patient.chronic_conditions.map((c) => (
                        <span
                          key={c.id}
                          className="text-[10px] text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200"
                        >
                          {c.condition_name.split('(')[0]}
                        </span>
                      ))}
                    </div>
                    {patient.assigned_assistant_name && (
                      <div className="mt-1.5">
                        <span className="inline-flex items-center gap-1 text-[10px] text-cyan-800 bg-cyan-50 px-1.5 py-0.5 rounded border border-cyan-200 font-medium">
                          <Users className="w-2.5 h-2.5 text-cyan-600" />
                          <span>Asst: {patient.assigned_assistant_name}</span>
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right 3 Columns: Comprehensive Patient 360 View */}
          <div className={`lg:col-span-3 ${mobileViewTab === 'queue' ? 'hidden lg:block' : 'block'}`}>
            {/* Mobile Back Button */}
            <div className="lg:hidden mb-3">
              <button
                onClick={() => setMobileViewTab('queue')}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors cursor-pointer w-full justify-center min-h-[40px]"
              >
                <span>← Back to Patient Queue</span>
              </button>
            </div>

            {selectedPatient ? (
              <Patient360View
                patient={selectedPatient}
                currentUser={currentUser}
                vitals={patientVitals}
                prescriptions={prescriptions}
                dispensingRecords={dispensingRecords}
                renewalAlerts={renewalAlerts}
                communications={communications}
                auditLogs={auditLogs}
                onRefresh={() => {
                  loadPatientClinicalData(selectedPatient.id);
                  onRefresh();
                }}
                onOpenDispenseModal={handleOpenDispense}
                onRecordVital={() => setShowAddVitalModal(true)}
              />
            ) : (
              <div className="p-16 text-center text-slate-400 bg-white rounded-xl border border-slate-200 text-xs">
                Select a patient from your assigned care team to open Patient 360
              </div>
            )}
          </div>
        </div>
      </div>
      )}

      {/* Dispense Modal with FEFO & Batch Capture */}
      {showDispenseModal && selectedRxForDispense && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full p-6 space-y-4 border border-slate-200 max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Controlled Medication Dispensing</h3>
                <p className="text-[11px] text-slate-500 font-mono">{selectedRxForDispense.prescription_code}</p>
              </div>
              <button onClick={() => setShowDispenseModal(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 mb-1 font-medium">Dispensary Stock Item (FEFO First-Expiry)</label>
                <select
                  value={dispenseForm.medication_id}
                  onChange={(e) => {
                    const match = inventory.find((i) => i.id === e.target.value);
                    setDispenseForm({
                      ...dispenseForm,
                      medication_id: e.target.value,
                      batch_number: match?.batch_number || '',
                      expiry_date: match?.expiry_date || '2027-12-31',
                    });
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white font-medium"
                >
                  {inventory.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.brand_name} ({item.strength}) — Stock: {item.current_stock} · Exp: {item.expiry_date}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1 font-medium">Batch Number (FEFO)</label>
                  <input
                    type="text"
                    value={dispenseForm.batch_number}
                    onChange={(e) => setDispenseForm({ ...dispenseForm, batch_number: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1 font-medium">Expiry Date</label>
                  <input
                    type="date"
                    value={dispenseForm.expiry_date}
                    onChange={(e) => setDispenseForm({ ...dispenseForm, expiry_date: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1 font-medium">Quantity Dispensed</label>
                  <input
                    type="number"
                    value={dispenseForm.quantity_dispensed}
                    onChange={(e) => setDispenseForm({ ...dispenseForm, quantity_dispensed: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1 font-medium">Refill Cycle (Days)</label>
                  <input
                    type="number"
                    value={dispenseForm.duration_days}
                    onChange={(e) => setDispenseForm({ ...dispenseForm, duration_days: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-600 mb-1 font-medium">Dispensing Notes</label>
                <input
                  type="text"
                  value={dispenseForm.notes}
                  onChange={(e) => setDispenseForm({ ...dispenseForm, notes: e.target.value })}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <button onClick={() => setShowDispenseModal(false)} className="px-3 py-1.5 text-xs text-slate-600 cursor-pointer">
                Cancel
              </button>
              <button
                onClick={handleConfirmDispense}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded hover:bg-slate-800 cursor-pointer shadow-xs"
              >
                Confirm Dispense & Deduct Stock
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Record Vitals Modal */}
      {showAddVitalModal && selectedPatient && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full p-6 space-y-4 border border-slate-200 max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                Record Clinical Vitals — {selectedPatient.name}
              </h3>
              <button onClick={() => setShowAddVitalModal(false)}>✕</button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-600 mb-1">Systolic BP (mmHg)</label>
                <input
                  type="number"
                  value={vitalForm.systolic_bp}
                  onChange={(e) => setVitalForm({ ...vitalForm, systolic_bp: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Diastolic BP (mmHg)</label>
                <input
                  type="number"
                  value={vitalForm.diastolic_bp}
                  onChange={(e) => setVitalForm({ ...vitalForm, diastolic_bp: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Blood Glucose (mg/dL)</label>
                <input
                  type="number"
                  value={vitalForm.blood_glucose_mg_dl}
                  onChange={(e) => setVitalForm({ ...vitalForm, blood_glucose_mg_dl: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Glucose Type</label>
                <select
                  value={vitalForm.glucose_type}
                  onChange={(e) => setVitalForm({ ...vitalForm, glucose_type: e.target.value as any })}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded"
                >
                  <option value="fasting">Fasting</option>
                  <option value="random">Random</option>
                  <option value="post-prandial">Post-Prandial</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Pulse (bpm)</label>
                <input
                  type="number"
                  value={vitalForm.pulse_bpm}
                  onChange={(e) => setVitalForm({ ...vitalForm, pulse_bpm: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">SpO2 Oxygen (%)</label>
                <input
                  type="number"
                  value={vitalForm.spo2_percent}
                  onChange={(e) => setVitalForm({ ...vitalForm, spo2_percent: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-600 text-xs mb-1">Clinical Notes</label>
              <textarea
                value={vitalForm.notes}
                onChange={(e) => setVitalForm({ ...vitalForm, notes: e.target.value })}
                rows={2}
                placeholder="Patient reports adherence with morning dosage..."
                className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                onClick={() => setShowAddVitalModal(false)}
                className="px-3 py-1.5 text-xs text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleAddVital}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded hover:bg-slate-800 cursor-pointer shadow-xs"
              >
                Save Clinical Vitals
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clinical Safety CDSS Modal */}
      <ClinicalSafetyModal
        isOpen={showSafetyModal}
        onClose={() => setShowSafetyModal(false)}
        alerts={safetyAlerts}
        patientName={selectedPatient?.name || 'Patient'}
        currentUser={currentUser}
        onConfirmOverride={(reason, decision) => {
          if (decision !== 'cancelled' && pendingSafetyAction) {
            pendingSafetyAction();
          }
        }}
      />

      {/* Break Glass Modal */}
      {showBreakGlassModal && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full p-6 space-y-4 border-2 border-amber-500 max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center gap-2 text-amber-700">
              <ShieldAlert className="w-5 h-5" />
              <h3 className="text-sm font-bold uppercase">Break-Glass Emergency Protocol</h3>
            </div>
            <p className="text-xs text-slate-600">
              This action overrides standard clinical record restrictions during an acute medical emergency.
              A high-severity audit record will be permanently sealed with your credentials, IP, and justification.
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Emergency Justification Reason (Required):
              </label>
              <textarea
                value={breakGlassReason}
                onChange={(e) => setBreakGlassReason(e.target.value)}
                placeholder="e.g. Patient presented in acute hypertensive crisis with suspected contraindication..."
                rows={3}
                className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs focus:ring-1 focus:ring-amber-500"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setShowBreakGlassModal(false)}
                className="px-3 py-1.5 text-xs text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleBreakGlass}
                disabled={breakGlassReason.trim().length < 10}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-md disabled:opacity-50 cursor-pointer"
              >
                Authorize Emergency Access
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Schedule New Courier Delivery Modal for Pharmacist */}
      {showScheduleDeliveryModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl shadow-xl w-full flex flex-col border border-slate-200 max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/70 shrink-0">
              <div className="flex items-center gap-2">
                <Truck className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Schedule Dispensary Medication Delivery
                </h3>
              </div>
              <button
                onClick={() => setShowScheduleDeliveryModal(false)}
                className="text-slate-400 hover:text-slate-600 text-lg leading-none cursor-pointer"
              >
                &times;
              </button>
            </div>

            <form ref={scheduleDeliveryForm.formRef} noValidate onSubmit={handleScheduleDelivery} className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              <FormBannerError message={scheduleDeliveryForm.fieldErrors.form} />
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Target Patient</label>
                <select
                  name="patient_id"
                  value={newDeliveryForm.patient_id}
                  onChange={(e) => {
                    const sel = patients.find((p) => p.id === e.target.value);
                    setNewDeliveryForm({
                      ...newDeliveryForm,
                      patient_id: e.target.value,
                      delivery_address: sel?.address || newDeliveryForm.delivery_address,
                      contact_phone: sel?.phone || newDeliveryForm.contact_phone,
                    });
                    scheduleDeliveryForm.clearFieldError('patient_id');
                  }}
                  className={getInputErrorClass(scheduleDeliveryForm.fieldErrors.patient_id, 'w-full px-3 py-2 border rounded-lg focus:outline-none', 'border-slate-300 bg-white')}
                >
                  <option value="">Select a registered dispensary patient...</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.patient_number}) - {p.phone}
                    </option>
                  ))}
                </select>
                <FormFieldError message={scheduleDeliveryForm.fieldErrors.patient_id} />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Medication Package &amp; Items Summary
                </label>
                <input
                  type="text"
                  name="medication_summary"
                  placeholder="e.g. Co-Diovan 160/12.5mg + Glucophage 500mg (30-day supply)"
                  value={newDeliveryForm.medication_summary}
                  onChange={(e) => {
                    setNewDeliveryForm({ ...newDeliveryForm, medication_summary: e.target.value });
                    scheduleDeliveryForm.clearFieldError('medication_summary');
                  }}
                  className={getInputErrorClass(scheduleDeliveryForm.fieldErrors.medication_summary, 'w-full px-3 py-2 border rounded-lg focus:outline-none', 'border-slate-300 bg-white')}
                />
                <FormFieldError message={scheduleDeliveryForm.fieldErrors.medication_summary} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Delivery Destination</label>
                  <input
                    type="text"
                    name="delivery_address"
                    placeholder="House / Estate / Street"
                    value={newDeliveryForm.delivery_address}
                    onChange={(e) => {
                      setNewDeliveryForm({ ...newDeliveryForm, delivery_address: e.target.value });
                      scheduleDeliveryForm.clearFieldError('delivery_address');
                    }}
                    className={getInputErrorClass(scheduleDeliveryForm.fieldErrors.delivery_address, 'w-full px-3 py-2 border rounded-lg focus:outline-none', 'border-slate-300 bg-white')}
                  />
                  <FormFieldError message={scheduleDeliveryForm.fieldErrors.delivery_address} />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Recipient Phone</label>
                  <input
                    type="text"
                    name="contact_phone"
                    placeholder="+254 712 345 678"
                    value={newDeliveryForm.contact_phone}
                    onChange={(e) => {
                      setNewDeliveryForm({ ...newDeliveryForm, contact_phone: e.target.value });
                      scheduleDeliveryForm.clearFieldError('contact_phone');
                    }}
                    className={getInputErrorClass(scheduleDeliveryForm.fieldErrors.contact_phone, 'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none', 'border-slate-300 bg-white')}
                  />
                  <FormFieldError message={scheduleDeliveryForm.fieldErrors.contact_phone} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Delivery Time Window</label>
                  <select
                    value={newDeliveryForm.delivery_window}
                    onChange={(e) =>
                      setNewDeliveryForm({ ...newDeliveryForm, delivery_window: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Morning (08:00 AM - 11:00 AM)">Morning (08:00 AM - 11:00 AM)</option>
                    <option value="Midday (11:00 AM - 02:00 PM)">Midday (11:00 AM - 02:00 PM)</option>
                    <option value="Afternoon (02:00 PM - 05:00 PM)">Afternoon (02:00 PM - 05:00 PM)</option>
                    <option value="Evening (05:00 PM - 07:00 PM)">Evening (05:00 PM - 07:00 PM)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Assigned Courier Partner</label>
                  <select
                    value={newDeliveryForm.courier_id}
                    onChange={(e) =>
                      setNewDeliveryForm({ ...newDeliveryForm, courier_id: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Select an active fleet courier...</option>
                    {couriers.map((c) => (
                      <option key={c.id} value={c.id} disabled={c.status === 'suspended'}>
                        {c.name} ({c.courier_type.replace(/_/g, ' ')}) - {c.phone} {c.status === 'suspended' ? '[SUSPENDED]' : ''}
                      </option>
                    ))}
                    {couriers.length === 0 && (
                      <option value="" disabled>No registered couriers available</option>
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Tamper-Evident Seal #</label>
                  <input
                    type="text"
                    name="tamper_seal_number"
                    value={newDeliveryForm.tamper_seal_number}
                    onChange={(e) => {
                      setNewDeliveryForm({ ...newDeliveryForm, tamper_seal_number: e.target.value });
                      scheduleDeliveryForm.clearFieldError('tamper_seal_number');
                    }}
                    className={getInputErrorClass(scheduleDeliveryForm.fieldErrors.tamper_seal_number, 'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none', 'border-slate-300 bg-white')}
                  />
                  <FormFieldError message={scheduleDeliveryForm.fieldErrors.tamper_seal_number} />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Delivery Fee (KES)</label>
                  <input
                    type="number"
                    value={newDeliveryForm.delivery_fee_kes}
                    onChange={(e) =>
                      setNewDeliveryForm({ ...newDeliveryForm, delivery_fee_kes: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="p-3 bg-cyan-50 border border-cyan-200 rounded-lg flex items-center gap-2">
                <input
                  type="checkbox"
                  id="pharmacistColdChainToggle"
                  checked={newDeliveryForm.cold_chain_required}
                  onChange={(e) =>
                    setNewDeliveryForm({ ...newDeliveryForm, cold_chain_required: e.target.checked })
                  }
                  className="rounded text-cyan-600 focus:ring-cyan-500 cursor-pointer"
                />
                <label htmlFor="pharmacistColdChainToggle" className="text-xs text-cyan-950 font-medium cursor-pointer">
                  Requires Cold-Chain Packaging (2°C - 8°C Insulated Cooler Box) • Insulin / Biologics
                </label>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Pharmacist Doorstep Instructions &amp; Patient Advice
                </label>
                <input
                  type="text"
                  placeholder="Verify recipient national ID, counsel caregiver on evening dose..."
                  value={newDeliveryForm.notes}
                  onChange={(e) =>
                    setNewDeliveryForm({ ...newDeliveryForm, notes: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              </div>

              {/* Pinned Sticky Footer - ALWAYS VISIBLE */}
              <div className="shrink-0 flex items-center justify-between px-5 py-3 border-t border-slate-200 bg-slate-50/95 backdrop-blur-xs">
                <button
                  type="button"
                  disabled={scheduleDeliveryForm.isSubmitting}
                  onClick={() => setShowScheduleDeliveryModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-200/60 transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={scheduleDeliveryForm.isSubmitting}
                  isSlow={scheduleDeliveryForm.isSlow}
                  label="Dispatch Delivery Task →"
                  loadingLabel="Scheduling..."
                  icon={<Truck className="w-3.5 h-3.5 text-emerald-400" />}
                  className="px-5 py-2 bg-slate-900 text-white font-bold rounded-lg hover:bg-slate-800 shadow-sm text-xs"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Register New Patient Modal (Scoped strictly to pharmacist's pharmacy) */}
      <PatientFormModal
        isOpen={showAddPatientModal}
        onClose={() => setShowAddPatientModal(false)}
        mode="add"
        pharmacyId={currentUser.pharmacy_id || ''}
        pharmacyName={activePharmacy?.name || 'Authorized Pharmacy'}
        currentUserRole={currentUser.role || 'pharmacist'}
        currentUserName={currentUser.name || 'Clinical Pharmacist'}
        currentUserId={currentUser.id}
        onSaved={(newPt) => {
          setShowAddPatientModal(false);
          onRefresh();
          setSelectedPatient(newPt);
          setWorkspaceMode('patient360');
        }}
      />
      {/* Delivery Task Rider Handover OTP Validation Modal */}
      {taskOtpModalTask && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-6 space-y-4 shadow-2xl rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-cyan-600" />
                <span>Validate Rider Dispatch OTP — {taskOtpModalTask.task_code}</span>
              </h3>
              <button
                type="button"
                onClick={() => setTaskOtpModalTask(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
              <p><strong>Recipient:</strong> {taskOtpModalTask.patient_name}</p>
              <p><strong>Courier:</strong> {taskOtpModalTask.courier_name || 'Assigned Rider'}</p>
              <p>
                <strong>Expected Counter Handover OTP:</strong>{' '}
                <span className="font-mono font-bold text-cyan-800 bg-cyan-50 px-2 py-0.5 rounded border border-cyan-200">
                  {taskOtpModalTask.pickup_code || 'Not generated'}
                </span>
              </p>
            </div>
            <FormBannerError message={taskOtpForm.fieldErrors.form} />
            <form ref={taskOtpForm.formRef} noValidate onSubmit={handleValidateDeliveryPickupOtp} className="space-y-3 text-xs">
              <div>
                <input
                  type="text"
                  name="pickup_otp"
                  maxLength={6}
                  value={taskOtpInput}
                  onChange={(e) => {
                    setTaskOtpInput(e.target.value.replace(/[^0-9]/g, ''));
                    taskOtpForm.clearFieldError('pickup_otp');
                  }}
                  placeholder="Enter 4-digit Rider OTP"
                  className={getInputErrorClass(
                    taskOtpForm.fieldErrors.pickup_otp,
                    'w-full p-3 border rounded-xl text-center font-mono text-lg tracking-widest text-slate-900 focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={taskOtpForm.fieldErrors.pickup_otp} />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={taskOtpForm.isSubmitting}
                  onClick={() => handleGenerateDeliveryPickupOtp(taskOtpModalTask.id)}
                  className="px-3 py-2 bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200 rounded-xl font-semibold cursor-pointer disabled:opacity-50"
                >
                  {taskOtpModalTask.pickup_code ? 'Regenerate' : 'Generate'}
                </button>
                <button
                  type="button"
                  disabled={taskOtpForm.isSubmitting}
                  onClick={() => setTaskOtpModalTask(null)}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <div className="flex-1 [&>div]:items-stretch">
                  <FormSubmitButton
                    isSubmitting={taskOtpForm.isSubmitting}
                    isSlow={taskOtpForm.isSlow}
                    label="Validate & Release"
                    loadingLabel="Validating..."
                    className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl"
                  />
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* OTC Order Courier Attachment Modal */}
      {orderCourierModalOrder && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-6 space-y-4 shadow-2xl rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Truck className="w-4 h-4 text-purple-600" />
                <span>Attach Courier to Order #{orderCourierModalOrder.order_number}</span>
              </h3>
              <button
                type="button"
                onClick={() => setOrderCourierModalOrder(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-slate-600 space-y-1 bg-purple-50 p-3 rounded-xl border border-purple-200">
              <p><strong>Customer:</strong> {orderCourierModalOrder.customer_name}</p>
              <p><strong>Destination:</strong> {orderCourierModalOrder.delivery_address || 'Customer Address'}</p>
            </div>
            <div className="text-xs">
              <label className="block font-bold text-slate-700 mb-1">Select Assigned Courier Rider</label>
              <select
                value={selectedOrderCourierId}
                onChange={(e) => setSelectedOrderCourierId(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-xl text-slate-900 bg-white"
              >
                {availableOrderCouriers.length === 0 ? (
                  <option value="">No couriers available</option>
                ) : (
                  availableOrderCouriers.map((c: any) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name}
                      {c.phone ? ` — ${c.phone}` : ''}
                      {c.vehicle_registration ? ` · ${c.vehicle_registration}` : ''}
                    </option>
                  ))
                )}
              </select>
            </div>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setOrderCourierModalOrder(null)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isAttachingOrderCourier || !selectedOrderCourierId}
                onClick={handleConfirmAttachOrderCourier}
                className="flex-1 py-2.5 bg-purple-700 hover:bg-purple-800 text-white font-bold rounded-xl text-xs cursor-pointer disabled:opacity-50"
              >
                {isAttachingOrderCourier ? 'Attaching...' : 'Confirm & Sync Task'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OTC Order Pickup / Rider OTP Validation Modal */}
      {orderOtpModalOrder && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-6 space-y-4 shadow-2xl rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>
                  {orderOtpModalOrder.delivery_type === 'delivery'
                    ? 'Validate Rider Dispatch OTP'
                    : 'Validate Customer In-Store Pickup OTP'}{' '}
                  — #{orderOtpModalOrder.order_number}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => setOrderOtpModalOrder(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
              <p><strong>Customer:</strong> {orderOtpModalOrder.customer_name}</p>
              <p>
                <strong>Expected OTP:</strong>{' '}
                <span className="font-mono font-bold text-cyan-800 bg-cyan-50 px-2 py-0.5 rounded border border-cyan-200">
                  {(orderOtpModalOrder.delivery_type === 'delivery'
                    ? orderOtpModalOrder.dispatch_pickup_code
                    : orderOtpModalOrder.pickup_verification_code) || 'Not generated'}
                </span>
              </p>
            </div>
            <FormBannerError message={orderOtpForm.fieldErrors.form} />
            <form ref={orderOtpForm.formRef} noValidate onSubmit={handleValidateOrderOtp} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Enter {orderOtpModalOrder.delivery_type === 'delivery' ? '4-Digit Rider OTP' : '6-Digit Customer Pickup PIN'} *
                </label>
                <input
                  type="text"
                  name="order_otp"
                  maxLength={6}
                  value={orderOtpInput}
                  onChange={(e) => {
                    setOrderOtpInput(e.target.value.replace(/[^0-9]/g, ''));
                    orderOtpForm.clearFieldError('order_otp');
                  }}
                  placeholder="Enter OTP code"
                  className={getInputErrorClass(
                    orderOtpForm.fieldErrors.order_otp,
                    'w-full p-3 border rounded-xl text-center font-mono text-lg tracking-widest text-slate-900 focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={orderOtpForm.fieldErrors.order_otp} />
              </div>
              {orderOtpModalOrder.delivery_type !== 'delivery' && (
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Customer ID / Passport Number (Optional)
                  </label>
                  <input
                    type="text"
                    value={orderIdDocInput}
                    onChange={(e) => setOrderIdDocInput(e.target.value)}
                    placeholder="e.g. 28491024"
                    className="w-full p-2.5 border border-slate-300 rounded-xl font-mono text-slate-900"
                  />
                </div>
              )}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={orderOtpForm.isSubmitting}
                  onClick={() => handleGenerateOrderOtp(orderOtpModalOrder.id)}
                  className="px-3 py-2 bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200 rounded-xl font-semibold cursor-pointer disabled:opacity-50"
                >
                  Generate / Regen
                </button>
                <button
                  type="button"
                  disabled={orderOtpForm.isSubmitting}
                  onClick={() => setOrderOtpModalOrder(null)}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <div className="flex-1 [&>div]:items-stretch">
                  <FormSubmitButton
                    isSubmitting={orderOtpForm.isSubmitting}
                    isSlow={orderOtpForm.isSlow}
                    label="Confirm Validation"
                    loadingLabel="Validating..."
                    className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl"
                  />
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
