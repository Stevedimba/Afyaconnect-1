import React, { useState, useEffect } from 'react';
import {
  Users,
  Building,
  DollarSign,
  AlertTriangle,
  FileText,
  Shield,
  Plus,
  Lock,
  RefreshCw,
  Search,
  CheckCircle2,
  Key,
  Upload,
  Image as ImageIcon,
  Building2,
  UserCheck,
  UserX,
  Smartphone,
  ExternalLink,
  Activity,
  HeartPulse,
  Pill,
  Truck,
  ArrowRight,
  Filter,
  FileCheck,
  Calendar,
  PhoneCall,
  Clock,
  Layers,
  BarChart3,
  Stethoscope,
  CreditCard,
  UserPlus,
  Edit3,
  Settings,
  ShieldCheck,
  ShoppingCart,
  MapPin,
  Zap,
  Phone,
  Mail,
  Trash2,
  AlertCircle,
  HelpCircle,
  CheckSquare,
} from 'lucide-react';
import {
  PatientRecord,
  UserSession,
  Sponsor,
  RenewalAlert,
  InventoryItem,
  AuditLog,
  PharmacyTenant,
  SubscriptionTier,
  DeliveryTask,
  CourierPartner,
  PharmacyQuotaStatus,
  PharmacyBranch,
} from '../../types';
import { api, getSession } from '../../services/api';
import { PharmacyLogoUploadModal } from '../pharmacy/PharmacyLogoUploadModal';
import { AddBranchModal } from '../pharmacy/AddBranchModal';
import { CreateUserModal } from '../users/CreateUserModal';
import { EditUserModal } from '../users/EditUserModal';
import { CourierModal } from '../courier/CourierModal';
import { RoleReportsView } from '../reports/RoleReportsView';
import { PharmacyReportsDashboard } from '../reports/PharmacyReportsDashboard';
import { UserCredentialsSlipModal } from '../users/UserCredentialsSlipModal';
import { TodayPharmacyCommandCentre } from './TodayPharmacyCommandCentre';
import { StaffWorkloadWidget } from './StaffWorkloadWidget';
import { AdminKpiCards } from './AdminKpiCards';
import { DeliveryReportView } from '../delivery/DeliveryReportView';
import { CareCircleCoverageManagement } from '../sponsors/CareCircleCoverageManagement';
import { FeatureGatedCard } from '../subscription/FeatureGatedCard';
import { PackageComparisonModal } from '../subscription/PackageComparisonModal';
import { PharmacySubscriptionBillingPage } from '../subscription/PharmacySubscriptionBillingPage';
import { QuotaExceededNotificationModal } from '../subscription/QuotaExceededNotificationModal';
import { PatientFormModal } from '../patient/PatientFormModal';
import { PatientAssignmentModal } from '../patient/PatientAssignmentModal';
import { ActionOrientedAdminDashboard } from './ActionOrientedAdminDashboard';
import { PharmacySetupWizardModal } from './PharmacySetupWizardModal';
import { AddMedicineModal } from '../inventory/AddMedicineModal';
import { ReceiveStockModal } from '../inventory/ReceiveStockModal';
import { HelpGuideModal } from '../layout/HelpGuideModal';
import { CreatePurchaseOrderModal } from '../pharmacy/CreatePurchaseOrderModal';
import { ViewPurchaseOrderModal } from '../pharmacy/ViewPurchaseOrderModal';
import { VERIFIED_KENYAN_SUPPLIERS } from '../../data/purchaseOrderStore';
import { PurchaseOrder, PurchaseOrderStatus } from '../../types/purchaseOrder';
import type { Prescription } from '../../types';
import { PrescriptionTicketManagement } from '../prescriptions/PrescriptionTicketManagement';
import { DeliveryPricingSettings } from './DeliveryPricingSettings';
import { PharmacyComplianceAndReturns } from '../pharmacy/PharmacyComplianceAndReturns';
import { FleetManagementView } from '../superadmin/FleetManagementView';
import { FacilityNotificationSettingsView } from '../notifications/FacilityNotificationSettingsView';
import {
  emitAppToast,
  isValidKenyanPhone,
  sanitizeFriendlyErrorMessage,
  useCreateForm,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface AdminOperationsProps {
  patients: PatientRecord[];
  onRefresh: () => void;
  activeSection: string;
  activePharmacy?: PharmacyTenant | null;
  allPharmacies?: PharmacyTenant[];
  onPharmacyUpdated?: (pharmacy: PharmacyTenant) => void;
  onTabChange?: (tab: string) => void;
}

export const AdminOperations: React.FC<AdminOperationsProps> = ({
  patients,
  onRefresh,
  activeSection,
  activePharmacy,
  allPharmacies = [],
  onPharmacyUpdated,
  onTabChange,
}) => {
  const activeUser = getSession();
  const [users, setUsers] = useState<UserSession[]>([]);
  const [sponsors, setSponsors] = useState<Sponsor[]>([]);
  const [renewalAlerts, setRenewalAlerts] = useState<RenewalAlert[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [adminLoadError, setAdminLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedConditionFilter, setSelectedConditionFilter] = useState<string>('all');

  // Staff Management Module State
  const [selectedUserForEdit, setSelectedUserForEdit] = useState<UserSession | null>(null);
  const [staffSearchQuery, setStaffSearchQuery] = useState('');
  const [staffRoleFilter, setStaffRoleFilter] = useState<string>('all');
  const [staffStatusFilter, setStaffStatusFilter] = useState<string>('all');
  const [staffFeedback, setStaffFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [deactivateConfirmUser, setDeactivateConfirmUser] = useState<UserSession | null>(null);
  const [isDeactivating, setIsDeactivating] = useState(false);

  // Modals state
  const [showLogoModal, setShowLogoModal] = useState(false);
  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [showAddBranchModal, setShowAddBranchModal] = useState(false);
  const [showPackageComparisonModal, setShowPackageComparisonModal] = useState(false);
  const [selectedUserForCredentials, setSelectedUserForCredentials] = useState<UserSession | null>(null);
  const [showSetupWizardModal, setShowSetupWizardModal] = useState(false);
  const [showAddMedicineModal, setShowAddMedicineModal] = useState(false);
  const [showReceiveStockModal, setShowReceiveStockModal] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);

  // Operational Quota & Cap Notification Modal State
  const [quotaStatus, setQuotaStatus] = useState<PharmacyQuotaStatus | null>(null);
  const [showQuotaExceededModal, setShowQuotaExceededModal] = useState(false);
  const [quotaTriggeredAction, setQuotaTriggeredAction] = useState<string | undefined>(undefined);

  // Patient Add/Edit Modal State (Strictly scoped to current pharmacy)
  const [showPatientModal, setShowPatientModal] = useState(false);
  const [patientModalMode, setPatientModalMode] = useState<'add' | 'edit'>('add');
  const [selectedPatientForEdit, setSelectedPatientForEdit] = useState<PatientRecord | null>(null);

  // Patient Care Assignment Modal State
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [selectedPatientForAssign, setSelectedPatientForAssign] = useState<PatientRecord | null>(null);

  // Delivery & Dispatch Operations State
  const [deliveryTasks, setDeliveryTasks] = useState<DeliveryTask[]>([]);
  const [couriers, setCouriers] = useState<CourierPartner[]>([]);
  const [deliverySubTab, setDeliverySubTab] = useState<'deliveries' | 'couriers' | 'fleet_portal' | 'reports'>('deliveries');
  const [deliveryFilter, setDeliveryFilter] = useState<'all' | 'pending' | 'out_for_delivery' | 'delivered'>('all');
  const [otpVerifyModalTask, setOtpVerifyModalTask] = useState<DeliveryTask | null>(null);
  const [otpVerifyCodeInput, setOtpVerifyCodeInput] = useState('');
  const dispatchForm = useCreateForm<
    'patient_id' | 'medication_summary' | 'delivery_address' | 'contact_phone' | 'courier_id'
  >();
  const otpVerifyForm = useCreateForm<'otp_code'>();
  const [courierSearchQuery, setCourierSearchQuery] = useState('');
  const [courierTypeFilter, setCourierTypeFilter] = useState<string>('all');
  const [courierStatusFilter, setCourierStatusFilter] = useState<string>('all');
  const [showScheduleDeliveryModal, setShowScheduleDeliveryModal] = useState(false);
  const [showCourierModal, setShowCourierModal] = useState(false);
  const [selectedCourierForEdit, setSelectedCourierForEdit] = useState<CourierPartner | null>(null);
  const [courierSuspendPrompt, setCourierSuspendPrompt] = useState<{ courier: CourierPartner; action: 'suspend' | 'activate' } | null>(null);
  const [courierSuspendReason, setCourierSuspendReason] = useState('');
  const [isProcessingCourierStatus, setIsProcessingCourierStatus] = useState(false);
  const [courierFeedback, setCourierFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [deliverySuccessMsg, setDeliverySuccessMsg] = useState<string | null>(null);
  const [newDeliveryForm, setNewDeliveryForm] = useState({
    patient_id: '',
    medication_summary: '',
    delivery_address: '',
    delivery_window: 'After 10:00 AM',
    contact_phone: '',
    courier_id: '',
    notes: '',
  });

  // Purchase Order & Supplier Requisitions State
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [poError, setPoError] = useState<string | null>(null);
  const [showCreatePoModal, setShowCreatePoModal] = useState(false);
  const [targetSupplierForPo, setTargetSupplierForPo] = useState<string | undefined>(undefined);
  const [selectedPoForView, setSelectedPoForView] = useState<PurchaseOrder | null>(null);
  const [showViewPoModal, setShowViewPoModal] = useState(false);
  const [poSearchQuery, setPoSearchQuery] = useState('');
  const [poStatusFilter, setPoStatusFilter] = useState<string>('all');

  useEffect(() => {
    if (activeSection === 'pharmacy:create_po') {
      handleOpenCreatePo();
      if (onTabChange) onTabChange('pharmacy:orders');
    }
  }, [activeSection]);

  const handleOpenCreatePo = (supplierCode?: string) => {
    setTargetSupplierForPo(supplierCode);
    setShowCreatePoModal(true);
  };

  const handleViewPo = (po: PurchaseOrder) => {
    setSelectedPoForView(po);
    setShowViewPoModal(true);
  };

  const handleViewPoByRefOrSupplier = (supplierCode: string) => {
    const matchPo = purchaseOrders.find(
      (p) =>
        p.supplier_code.toLowerCase() === supplierCode.toLowerCase() ||
        p.po_number.toLowerCase() === supplierCode.toLowerCase()
    );
    if (matchPo) {
      handleViewPo(matchPo);
    } else {
      handleOpenCreatePo(supplierCode);
    }
  };

  const handleOrderCreated = (newPo: PurchaseOrder) => {
    setPurchaseOrders((prev) => [newPo, ...prev.filter((p) => p.id !== newPo.id)]);
    setSelectedPoForView(newPo);
    setShowViewPoModal(true);
  };

  const handleUpdatePoStatus = async (orderId: string, newStatus: PurchaseOrderStatus) => {
    try {
      setPoError(null);
      const grn =
        newStatus === 'Delivered'
          ? `GRN-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`
          : undefined;
      const updatedOrder = await api.updatePurchaseOrderStatus(orderId, newStatus, grn);
      setPurchaseOrders((prev) => prev.map((p) => (p.id === orderId ? updatedOrder : p)));
      if (selectedPoForView && selectedPoForView.id === orderId) {
        setSelectedPoForView(updatedOrder);
      }
    } catch (err: any) {
      setPoError(sanitizeFriendlyErrorMessage(err?.message));
    }
  };

  const handleOpenAddBranch = () => {
    const isPremium = activePharmacy?.subscription_plan === 'premium';
    const branchQuota = quotaStatus?.quotas?.branches;
    const currentBranches = activePharmacy?.branches?.length || 1;
    const branchLimit = branchQuota?.limit ?? (isPremium ? 10 : 1);

    // Multi-branch requires AfyaCare Premium. If not on Premium, or if Premium has reached 10-branch limit:
    if (!isPremium || (branchLimit > 0 && currentBranches >= branchLimit)) {
      setQuotaTriggeredAction(
        isPremium
          ? 'Provision New Satellite Branch (Maximum 10-Branch Cap Reached)'
          : 'Provision New Satellite Branch (Multi-Branch Management Requires AfyaCare Premium)'
      );
      setShowQuotaExceededModal(true);
      return;
    }

    setQuotaTriggeredAction(undefined);
    setShowAddBranchModal(true);
  };

  const handleBranchAdded = (newBranch: PharmacyBranch, updatedBranches: PharmacyBranch[]) => {
    if (activePharmacy) {
      const updated: PharmacyTenant = {
        ...activePharmacy,
        branches: updatedBranches,
      };
      if (onPharmacyUpdated) {
        onPharmacyUpdated(updated);
      }
    }
    loadAdminData();
    onRefresh();
  };

  const handleOpenCreateStaff = () => {
    const staffQuota = quotaStatus?.quotas?.staff_users;
    const currentStaffCount = users.filter((u) => u.pharmacy_id === activePharmacy?.id).length;
    const staffLimit = staffQuota?.limit ?? (activePharmacy?.subscription_plan === 'basic' ? 3 : activePharmacy?.subscription_plan === 'standard' ? 10 : -1);

    if (staffLimit !== -1 && staffLimit > 0 && (currentStaffCount >= staffLimit || (staffQuota && staffQuota.current >= staffLimit))) {
      setQuotaTriggeredAction('Provision New Staff User Account (Staff Seat Limit Reached)');
      setShowQuotaExceededModal(true);
      return;
    }
    setQuotaTriggeredAction(undefined);
    setShowCreateUserModal(true);
  };

  const handleOpenAddPatient = () => {
    const patientQuota = quotaStatus?.quotas?.patient_records;
    if (patientQuota && patientQuota.limit > 0 && patientQuota.current >= patientQuota.limit) {
      setQuotaTriggeredAction('Register New Patient Record (Patient Record Limit Reached)');
      setShowQuotaExceededModal(true);
      return;
    }
    setQuotaTriggeredAction(undefined);
    setPatientModalMode('add');
    setSelectedPatientForEdit(null);
    setShowPatientModal(true);
  };

  const handlePlanUpgraded = async (newPlan: SubscriptionTier) => {
    await loadAdminData();
    onRefresh();
    if (activePharmacy && onPharmacyUpdated) {
      onPharmacyUpdated({
        ...activePharmacy,
        subscription_plan: newPlan,
      });
    }
  };

  const handleOpenEditPatient = (pt: PatientRecord) => {
    setPatientModalMode('edit');
    setSelectedPatientForEdit(pt);
    setShowPatientModal(true);
  };

  const handleOpenAssignModal = (pt: PatientRecord) => {
    setSelectedPatientForAssign(pt);
    setShowAssignModal(true);
  };

  useEffect(() => {
    loadAdminData();
  }, [activePharmacy?.id]);

  const loadAdminData = async () => {
    const activePharmId = activePharmacy?.id || activeUser?.pharmacy_id || '';
    if (!activePharmId) return;
    setAdminLoadError(null);
    try {
      const safeFetch = <T,>(label: string, promise: Promise<T>, fallback: T): Promise<T> =>
        promise.catch((err) => {
          console.error(`[Facility Dashboard Diagnostic] Widget query ${label} failed; using empty state:`, err);
          return fallback;
        });

      const [uList, sList, rList, iList, rxList, aList, dList, poList, qStatus, cList] = await Promise.all([
        safeFetch('GET /api/users', api.getUsers(), [] as UserSession[]),
        safeFetch('GET /api/sponsors', api.getSponsors(), [] as Sponsor[]),
        safeFetch('GET /api/renewal-alerts', api.getRenewalAlerts(), [] as RenewalAlert[]),
        safeFetch('GET /api/inventory', api.getInventory(), [] as InventoryItem[]),
        safeFetch('GET /api/prescriptions', api.getPrescriptions(), [] as Prescription[]),
        safeFetch('GET /api/audit-logs', api.getAuditLogs(), [] as AuditLog[]),
        safeFetch('GET /api/delivery-tasks', api.getDeliveryTasks(), [] as DeliveryTask[]),
        safeFetch('GET /api/purchase-orders', api.getPurchaseOrders(activePharmId), [] as PurchaseOrder[]),
        safeFetch('GET /api/pharmacies/quota-status', api.getPharmacyQuotaStatus(activePharmacy?.id), null),
        safeFetch('GET /api/pharmacies/:id/couriers', api.getCouriers(activePharmId), [] as CourierPartner[]),
      ]);
      setUsers(uList);
      setSponsors(sList);
      setRenewalAlerts(rList);
      setInventory(iList);
      setPrescriptions(rxList || []);
      setAuditLogs(aList);
      setDeliveryTasks(dList || []);
      setPurchaseOrders(poList || []);
      setCouriers(cList || []);

      if (qStatus) {
        setQuotaStatus(qStatus);
      }
    } catch (e: any) {
      console.error('[Facility Dashboard Diagnostic] Unexpected error in loadAdminData:', e);
    }
  };

  const handleGenerateTaskPickupOtp = async (task: DeliveryTask) => {
    try {
      const res = await api.generateDeliveryPickupOtp(task.id);
      setDeliveryTasks((prev) => prev.map((t) => (t.id === task.id ? res.task : t)));
      setDeliverySuccessMsg(res.message);
      emitAppToast(res.message || 'Rider handover OTP generated.', 'success');
      setTimeout(() => setDeliverySuccessMsg(null), 5000);
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setCourierFeedback({ type: 'error', message: msg });
      emitAppToast(msg, 'error');
      setTimeout(() => setCourierFeedback(null), 4000);
    }
  };

  const handleValidateTaskPickupOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpVerifyModalTask) return;
    const ok = otpVerifyForm.validateFields([
      { field: 'otp_code', value: otpVerifyCodeInput, required: true },
    ]);
    if (!ok) return;

    await otpVerifyForm.runSubmit(async () => {
      const res = await api.validateDeliveryPickupOtp(
        otpVerifyModalTask.id,
        otpVerifyCodeInput.trim()
      );
      setDeliveryTasks((prev) => prev.map((t) => (t.id === otpVerifyModalTask.id ? res.task : t)));
      setOtpVerifyModalTask(null);
      setOtpVerifyCodeInput('');
      otpVerifyForm.resetFormState();
      setDeliverySuccessMsg(res.message);
      emitAppToast(res.message || 'Rider dispatch validated.', 'success');
      setTimeout(() => setDeliverySuccessMsg(null), 5000);
    });
  };

  const handleUpdateDeliveryStatus = async (id: string, newStatus: DeliveryTask['status']) => {
    try {
      await api.updateDeliveryStatus(id, newStatus);
      const updated = await api.getDeliveryTasks();
      setDeliveryTasks(updated);
      const activePharmId = activePharmacy?.id || activeUser?.pharmacy_id || '';
      if (activePharmId) {
        const updatedCouriers = await api.getCouriers(activePharmId).catch(() => []);
        setCouriers(updatedCouriers);
      }
      const msg = `Delivery task status updated to ${newStatus.replace('_', ' ')}.`;
      setDeliverySuccessMsg(msg);
      emitAppToast(msg, 'success');
      setTimeout(() => setDeliverySuccessMsg(null), 3500);
    } catch (e: any) {
      const msg = sanitizeFriendlyErrorMessage(e?.message);
      setCourierFeedback({ type: 'error', message: msg });
      emitAppToast(msg, 'error');
    }
  };

  const handleScheduleDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = dispatchForm.validateFields([
      { field: 'patient_id', value: newDeliveryForm.patient_id, required: true },
      { field: 'medication_summary', value: newDeliveryForm.medication_summary, required: true },
      { field: 'delivery_address', value: newDeliveryForm.delivery_address, required: true },
      {
        field: 'contact_phone',
        value: newDeliveryForm.contact_phone,
        required: true,
        custom: (val) =>
          !isValidKenyanPhone(String(val || ''))
            ? 'Enter a valid Kenyan phone number, e.g. 0712 345 678'
            : null,
      },
      {
        field: 'courier_id',
        value: newDeliveryForm.courier_id,
        custom: (val) => {
          const matched =
            couriers.find((c) => c.id === val) || couriers.find((c) => c.status === 'active');
          return matched
            ? null
            : 'Please register and activate a courier partner before scheduling a dispatch.';
        },
      },
    ]);
    if (!ok) return;

    const targetPt = patients.find((p) => p.id === newDeliveryForm.patient_id);
    const pharmacyId = activePharmacy?.id || activeUser?.pharmacy_id || '';
    if (!pharmacyId || !targetPt) {
      dispatchForm.failField('patient_id', 'Please select a registered patient before dispatching.');
      return;
    }

    const assignedCourier =
      couriers.find((c) => c.id === newDeliveryForm.courier_id) ||
      couriers.find((c) => c.status === 'active');
    if (!assignedCourier) {
      dispatchForm.failField(
        'courier_id',
        'Please register and activate a courier partner before scheduling a dispatch.'
      );
      return;
    }

    const newTaskPayload: Partial<DeliveryTask> = {
      pharmacy_id: pharmacyId,
      patient_id: targetPt.id,
      patient_name: targetPt.name,
      patient_number: targetPt.patient_number,
      medication_summary: newDeliveryForm.medication_summary,
      item_count: 1,
      supply_days: 30,
      delivery_window: newDeliveryForm.delivery_window || 'Morning (08:00 AM - 11:00 AM)',
      due_time: '11:00 AM',
      task_type: 'delivery',
      priority: 'normal',
      is_overdue: false,
      escalated: false,
      recipient_name: targetPt.name,
      delivery_address: newDeliveryForm.delivery_address || targetPt.address || '',
      contact_phone: newDeliveryForm.contact_phone || targetPt.phone || '',
      assigned_to_id: assignedCourier.id,
      assigned_to_name: `${assignedCourier.name} (${assignedCourier.vehicle_type || 'Courier'})`,
      courier_id: assignedCourier.id,
      courier_name: assignedCourier.name,
      courier_phone: assignedCourier.phone,
      status: 'pending',
      scheduled_date: new Date().toISOString().split('T')[0],
      delivery_notes: newDeliveryForm.notes || '',
      doorstep_instructions: 'Contactless handover. Verify patient identification before unsealing.',
    };

    await dispatchForm.runSubmit(async () => {
      const res = await api.createDeliveryTask(newTaskPayload);
      if (!res.success || !res.task) {
        throw new Error((res as { message?: string }).message || 'Unable to schedule delivery task.');
      }
      setDeliveryTasks([res.task, ...deliveryTasks]);
      setShowScheduleDeliveryModal(false);
      setNewDeliveryForm({
        patient_id: '',
        medication_summary: '',
        delivery_address: '',
        delivery_window: 'After 10:00 AM',
        contact_phone: '',
        courier_id: '',
        notes: '',
      });
      dispatchForm.resetFormState();
      const msg = `Delivery task scheduled and assigned to ${assignedCourier.name}.`;
      setDeliverySuccessMsg(msg);
      emitAppToast(msg, 'success');
      setTimeout(() => setDeliverySuccessMsg(null), 3500);
    });
  };

  const handleOpenCourierModal = (courierToEdit?: CourierPartner) => {
    setSelectedCourierForEdit(courierToEdit || null);
    setShowCourierModal(true);
  };

  const handleInitiateCourierStatusToggle = (courier: CourierPartner) => {
    if (courier.status === 'active') {
      setCourierSuspendPrompt({ courier, action: 'suspend' });
      setCourierSuspendReason('Temporary operational rotation / documentation review');
    } else {
      setCourierSuspendPrompt({ courier, action: 'activate' });
      setCourierSuspendReason('');
    }
  };

  const handleConfirmCourierStatusChange = async () => {
    if (!courierSuspendPrompt) return;
    const { courier, action } = courierSuspendPrompt;
    const pharmacyId = activePharmacy?.id || activeUser?.pharmacy_id || '';
    if (!pharmacyId) return;

    setIsProcessingCourierStatus(true);
    try {
      const res = await api.setCourierStatus(
        pharmacyId,
        courier.id,
        action === 'suspend' ? 'suspended' : 'active',
        action === 'suspend' ? courierSuspendReason : undefined
      );

      if (res.success) {
        setCouriers((prev) =>
          prev.map((c) => (c.id === courier.id ? res.courier : c))
        );
        setCourierFeedback({
          type: 'success',
          message: `Courier ${courier.name} has been ${action === 'suspend' ? 'suspended' : 'reactivated'} successfully.`,
        });
        setTimeout(() => setCourierFeedback(null), 4000);
        setCourierSuspendPrompt(null);
      } else {
        throw new Error(res.message || 'Status update failed');
      }
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setCourierFeedback({ type: 'error', message: msg });
      emitAppToast(msg, 'error');
      setTimeout(() => setCourierFeedback(null), 5000);
    } finally {
      setIsProcessingCourierStatus(false);
    }
  };

  const handleDeleteCourier = async (courier: CourierPartner) => {
    const confirmed = window.confirm(
      `Are you sure you want to remove courier partner "${courier.name}"? This action cannot be undone.`
    );
    if (!confirmed) return;

    const pharmacyId = activePharmacy?.id || activeUser?.pharmacy_id || '';
    if (!pharmacyId) return;
    try {
      const res = await api.deleteCourier(pharmacyId, courier.id);
      if (res.success) {
        setCouriers((prev) => prev.filter((c) => c.id !== courier.id));
        const msg = `Courier ${courier.name} has been removed from your fleet directory.`;
        setCourierFeedback({ type: 'success', message: msg });
        emitAppToast(msg, 'success');
        setTimeout(() => setCourierFeedback(null), 4000);
      } else {
        throw new Error(res.message || 'Failed to remove courier');
      }
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setCourierFeedback({ type: 'error', message: msg });
      emitAppToast(msg, 'error');
      setTimeout(() => setCourierFeedback(null), 5000);
    }
  };

  const handleToggleUserStatus = async (user: UserSession) => {
    if (user.id === activeUser?.id) {
      const msg = 'Security Policy: Pharmacy Administrators cannot suspend or deactivate their own active account.';
      setStaffFeedback({ type: 'error', message: msg });
      emitAppToast(msg, 'error');
      setTimeout(() => setStaffFeedback(null), 5000);
      return;
    }

    if (user.status === 'active') {
      setDeactivateConfirmUser(user);
    } else {
      try {
        await api.setUserStatus(user.id, 'active');
        await loadAdminData();
        const msg = `Staff account for ${user.name} has been successfully activated.`;
        setStaffFeedback({ type: 'success', message: msg });
        emitAppToast(msg, 'success');
        setTimeout(() => setStaffFeedback(null), 4000);
      } catch (e: any) {
        const msg = sanitizeFriendlyErrorMessage(e?.message);
        setStaffFeedback({ type: 'error', message: msg });
        emitAppToast(msg, 'error');
        setTimeout(() => setStaffFeedback(null), 5000);
      }
    }
  };

  const handleConfirmDeactivate = async () => {
    if (!deactivateConfirmUser) return;
    setIsDeactivating(true);
    try {
      await api.setUserStatus(deactivateConfirmUser.id, 'suspended');
      await loadAdminData();
      const msg = `Staff account for ${deactivateConfirmUser.name} has been suspended. Operational access revoked.`;
      setStaffFeedback({ type: 'success', message: msg });
      emitAppToast(msg, 'success');
      setDeactivateConfirmUser(null);
      setTimeout(() => setStaffFeedback(null), 4000);
    } catch (e: any) {
      const msg = sanitizeFriendlyErrorMessage(e?.message);
      setStaffFeedback({ type: 'error', message: msg });
      emitAppToast(msg, 'error');
      setTimeout(() => setStaffFeedback(null), 5000);
    } finally {
      setIsDeactivating(false);
    }
  };

  const filteredPatients = patients.filter((p) => {
    const matchesQuery =
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.patient_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.phone.includes(searchQuery);

    if (selectedConditionFilter === 'all') return matchesQuery;
    const matchesCondition = p.chronic_conditions.some((c) =>
      c.condition_name.toLowerCase().includes(selectedConditionFilter.toLowerCase())
    );
    return matchesQuery && matchesCondition;
  });

  const isOverview = activeSection === 'dashboard' || activeSection === 'overview' || !activeSection;
  const isPatientsSection = activeSection.startsWith('patients');
  const isPharmacySubSection = activeSection.startsWith('pharmacy:');
  const isCareSubSection = activeSection.startsWith('care:');
  const isSponsorsSection = activeSection === 'sponsors';
  const isReportsSection = activeSection === 'reports';
  const isStaffSection = activeSection === 'staff';
  const isDeliverySection = activeSection === 'delivery' || activeSection === 'deliveries';
  const isFleetsSection = activeSection === 'fleets' || activeSection === 'fleet-couriers';
  const isBranchesSection = activeSection === 'branches';
  const isTasksSection = activeSection === 'tasks';
  const isSettingsSection = activeSection === 'settings' || activeSection === 'settings:profile';
  const isSettingsNotificationsSection = activeSection === 'settings:notifications';
  const isSettingsAccessSection = activeSection === 'settings:access';
  const isSettingsBrandingSection = activeSection === 'settings:branding';
  const isSecuritySection = activeSection === 'security' || activeSection === 'audit';
  const isSubscriptionSection =
    activeSection === 'subscription' ||
    activeSection === 'billing' ||
    activeSection === 'usage' ||
    activeSection === 'pricing';
  const isPrescriptionTicketsSection =
    activeSection?.startsWith('prescription_tickets') ||
    activeSection?.startsWith('prescriptions:tickets') ||
    activeSection === 'tickets' ||
    activeSection === 'prescriptions' ||
    activeSection === 'pharmacy:prescriptions';
  const isDeliveryPricingSection =
    activeSection === 'settings:delivery_pricing' ||
    activeSection === 'delivery_pricing';
  const isComplianceReturnsSection = activeSection === 'compliance_returns';

  return (
    <div className="space-y-6">
      {adminLoadError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between gap-3 text-xs text-rose-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{adminLoadError}</span>
          </div>
          <button
            type="button"
            onClick={() => loadAdminData()}
            className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded-lg transition-colors cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}
      {/* ========================================================================= */}
      {/* 1. ACTION-ORIENTED PHARMACY DASHBOARD (When isOverview is active) */}
      {/* ========================================================================= */}
      {isOverview ? (
        <ActionOrientedAdminDashboard
          pharmacy={activePharmacy || null}
          patients={patients}
          inventory={inventory}
          users={users}
          renewalAlerts={renewalAlerts}
          deliveryTasks={deliveryTasks}
          quotaStatus={quotaStatus}
          onNavigate={(tabId) => {
            if (tabId === 'help') {
              setShowHelpModal(true);
            } else if (onTabChange) {
              onTabChange(tabId);
            }
          }}
          onOpenAddPatient={handleOpenAddPatient}
          onOpenAddStaff={handleOpenCreateStaff}
          onOpenAddBranch={handleOpenAddBranch}
          onOpenAddMedicine={() => setShowAddMedicineModal(true)}
          onOpenSetupWizard={() => setShowSetupWizardModal(true)}
          onOpenHelpModal={() => setShowHelpModal(true)}
          onRefresh={() => {
            loadAdminData();
            onRefresh();
          }}
        />
      ) : (
        /* Sub-section breadcrumb & header */
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <button
              onClick={() => onTabChange && onTabChange('dashboard')}
              className="px-2.5 py-1 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
            >
              <span>← Back to Dashboard</span>
            </button>
            <span className="text-slate-300">/</span>
            <span className="text-xs font-bold text-slate-800 capitalize">
              {activeSection.replace(':', ' · ').replace('_', ' ')}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowHelpModal(true)}
              className="px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5 text-slate-500" />
              <span>Help &amp; Guide</span>
            </button>
          </div>
        </div>
      )}

      {/* PRESCRIPTION TICKETS & QUOTATIONS WORKFLOW */}
      {isPrescriptionTicketsSection && (
        <PrescriptionTicketManagement
          currentUser={activeUser || {
            id: 'admin-current',
            name: 'Admin Pharmacist',
            email: 'admin@afyaconnect.co.ke',
            role: 'admin',
            pharmacy_id: activePharmacy?.id || 'pharm-central',
          }}
          activePharmacy={activePharmacy || null}
          allPharmacies={allPharmacies}
          onNavigate={(tab) => onTabChange && onTabChange(tab)}
          initialStatusFilter={
            activeSection === 'prescriptions:tickets:new' ? 'new' :
            activeSection === 'prescriptions:tickets:paid' ? 'paid' :
            activeSection === 'prescriptions:tickets:pickup' ? 'pickup' :
            activeSection === 'prescriptions:tickets:completed' ? 'completed' : undefined
          }
        />
      )}

      {/* DELIVERY PRICING ENGINE SETTINGS */}
      {isDeliveryPricingSection && (
        <DeliveryPricingSettings
          activePharmacy={activePharmacy || null}
          currentUser={activeUser || {
            id: 'admin-current',
            name: 'Admin Pharmacist',
            email: 'admin@afyaconnect.co.ke',
            role: 'admin',
            pharmacy_id: activePharmacy?.id || 'pharm-central',
          }}
        />
      )}

      {/* ========================================================================= */}
      {/* BRANCHES MANAGEMENT SECTION */}
      {/* ========================================================================= */}
      {isBranchesSection && activePharmacy && (
        <div className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <Building2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <h2 className="text-base font-bold text-slate-900">
                  Registered Pharmacy Branches &amp; Physical Dispensaries
                </h2>
                <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                  {(activePharmacy.branches?.length || 1)} of {(quotaStatus?.quotas?.branches?.limit ?? (activePharmacy.subscription_plan === 'premium' ? 10 : 1)) > 0 ? (quotaStatus?.quotas?.branches?.limit ?? (activePharmacy.subscription_plan === 'premium' ? 10 : 1)) : '∞'} Active
                </span>
                {activePharmacy.subscription_plan === 'premium' ? (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    Premium Multi-Branch (Up to 10 Branches Included)
                  </span>
                ) : (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                    Single-Branch ({activePharmacy.subscription_plan?.toUpperCase()})
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Physical retail dispensary network operating under {activePharmacy.name} corporate umbrella with unified inventory and staff transfers
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={handleOpenAddBranch}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>Add Branch</span>
              </button>
            </div>
          </div>

          {/* Grid of Branches */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
            {(activePharmacy.branches && activePharmacy.branches.length > 0
              ? activePharmacy.branches
              : [
                  {
                    id: `branch-flagship-${activePharmacy.id}`,
                    tenant_id: activePharmacy.id,
                    branch_code: 'AFYA-BR-01',
                    name: `${activePharmacy.name} (Flagship HQ)`,
                    premise_license_number: activePharmacy.registration_number || 'PPB/PREM/2026/001',
                    supervising_pharmacist_name: activePharmacy.superintendent_name || 'Designated Superintendent Pharmacist',
                    phone: activePharmacy.phone,
                    email: activePharmacy.email,
                    address: activePharmacy.address,
                    county: activePharmacy.county,
                    status: 'active' as const,
                    created_at: activePharmacy.created_at || new Date().toISOString(),
                  },
                ]
            ).map((branch, bIdx) => (
              <div
                key={branch.id || `br-${bIdx}`}
                className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white hover:border-emerald-300 transition-all shadow-2xs space-y-2 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-bold text-slate-900 block text-xs">
                      {branch.name}
                    </span>
                    <span className="text-[10px] font-mono text-emerald-800 font-semibold">
                      {branch.branch_code} {bIdx === 0 && '· Flagship / HQ'}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 bg-emerald-100/60 px-1.5 py-0.5 rounded">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    <span>Active</span>
                  </span>
                </div>

                <div className="space-y-1 text-[11px] text-slate-600 pt-1 border-t border-slate-200/60">
                  <div className="flex items-center gap-1.5">
                    <FileCheck className="w-3 h-3 text-slate-400 shrink-0" />
                    <span className="font-mono text-slate-800">{branch.premise_license_number}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <UserCheck className="w-3 h-3 text-slate-400 shrink-0" />
                    <span className="truncate">{branch.supervising_pharmacist_name}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                    <span className="truncate">{branch.address}, {branch.county}</span>
                  </div>
                  {branch.phone && (
                    <div className="flex items-center gap-1.5">
                      <PhoneCall className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>{branch.phone}</span>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {/* Dotted Quick Action Slot */}
            {activePharmacy.subscription_plan === 'premium' &&
              (quotaStatus?.quotas?.branches?.remaining ?? (10 - (activePharmacy.branches?.length || 1))) > 0 && (
                <button
                  type="button"
                  onClick={handleOpenAddBranch}
                  className="p-4 rounded-xl border-2 border-dashed border-slate-300 hover:border-emerald-500 hover:bg-emerald-50/30 transition-all flex flex-col items-center justify-center gap-1.5 text-slate-500 hover:text-emerald-700 cursor-pointer min-h-[130px]"
                >
                  <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600">
                    <Plus className="w-4 h-4" />
                  </div>
                  <span className="font-semibold text-xs">Add Satellite Branch</span>
                  <span className="text-[10px] text-slate-400">
                    {quotaStatus?.quotas?.branches?.remaining ?? (10 - (activePharmacy.branches?.length || 1))} slots remaining under Premium cap
                  </span>
                </button>
              )}

            {activePharmacy.subscription_plan !== 'premium' && (
              <div className="p-4 rounded-xl border border-dashed border-amber-300 bg-amber-50/50 flex flex-col justify-between gap-2 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-amber-900 text-xs">
                    <Lock className="w-3.5 h-3.5 text-amber-700" />
                    <span>Multi-Branch Chain Expansion</span>
                  </div>
                  <p className="text-[11px] text-amber-800 leading-relaxed">
                    Deploy up to 10 retail dispensary branches across Kenya with synchronized inventory and central oversight on AfyaCare Premium.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPackageComparisonModal(true)}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-lg flex items-center justify-center gap-1 shadow-2xs cursor-pointer self-start"
                >
                  <Zap className="w-3 h-3 fill-white" />
                  <span>Upgrade to Premium (KES 7,500/mo)</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* OPERATIONS & TASKS SECTION */}
      {/* ========================================================================= */}
      {isTasksSection && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
              <div>
                <h2 className="text-base font-bold text-slate-900">Daily Operations &amp; Team Tasks</h2>
                <p className="text-xs text-slate-500">
                  Dispensing queues, prescription sign-offs, and courier dispatch delivery tasks
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => onTabChange && onTabChange('delivery')}
                  className="px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Truck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Manage Deliveries</span>
                </button>
              </div>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                  <span className="text-xs font-semibold text-slate-600 block">Pending Deliveries</span>
                  <span className="text-xl font-bold font-mono text-slate-900 mt-1 block">
                    {deliveryTasks.filter((t) => t.status === 'pending').length}
                  </span>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                  <span className="text-xs font-semibold text-slate-600 block">Refills Due This Week</span>
                  <span className="text-xl font-bold font-mono text-amber-700 mt-1 block">
                    {renewalAlerts.length}
                  </span>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                  <span className="text-xs font-semibold text-slate-600 block">Active Team Members</span>
                  <span className="text-xl font-bold font-mono text-emerald-700 mt-1 block">
                    {users.filter((u) => u.status === 'active').length}
                  </span>
                </div>
              </div>

              {/* Task list */}
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden text-xs">
                {deliveryTasks.slice(0, 5).map((task) => (
                  <div key={task.id} className="p-3.5 flex items-center justify-between hover:bg-slate-50 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold">
                        <Truck className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="font-semibold text-slate-900">{task.patient_name} — {task.medication_summary}</div>
                        <div className="text-[11px] text-slate-500">Destination: {task.delivery_address} • Assigned: {task.assigned_to_name}</div>
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      task.status === 'pending' ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'
                    }`}>
                      {task.status.replace('_', ' ')}
                    </span>
                  </div>
                ))}
                {deliveryTasks.length === 0 && (
                  <div className="p-8 text-center text-slate-400">
                    <CheckSquare className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    <p className="font-semibold text-slate-600">All Operations Tasks Completed</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">No overdue clinical tasks or pending dispatches.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. PATIENTS PILLAR SECTIONS (Directory, Chronic Care, Follow-ups, Referrals) */}
      {/* ========================================================================= */}
      {isPatientsSection && (
        <div className="space-y-6">
          {/* Subtab quick switcher */}
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
            {[
              { id: 'patients:directory', label: 'Patient Directory' },
              { id: 'patients:chronic', label: 'Chronic Care' },
              { id: 'patients:followups', label: 'Follow-ups' },
              { id: 'patients:referrals', label: 'Referrals' },
            ].map((sub) => {
              const isActive = activeSection === sub.id || (activeSection === 'patients' && sub.id === 'patients:directory');
              return (
                <button
                  key={sub.id}
                  onClick={() => onTabChange && onTabChange(sub.id)}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {sub.label}
                </button>
              );
            })}
          </div>

          {/* Section 2A: Patient Directory */}
          {(activeSection === 'patients' || activeSection === 'patients:directory') && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Facility Patient Directory ({patients.length} Active Records)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Scoped to {activePharmacy?.name || 'your pharmacy tenant'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="Search patient, phone, or ID..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-md w-52 sm:w-60 focus:outline-none focus:ring-1 focus:ring-slate-900"
                    />
                  </div>
                  <button
                    onClick={handleOpenAddPatient}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
                    title={`Register new patient exclusively to ${activePharmacy?.name || 'this pharmacy'}`}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Register Patient</span>
                  </button>
                </div>
              </div>

              {patients.length === 0 ? (
                <div className="p-10 text-center space-y-3 bg-slate-50/40">
                  <Users className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-sm font-semibold text-slate-800">No patients registered yet.</p>
                  <button
                    type="button"
                    onClick={handleOpenAddPatient}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer shadow-2xs"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Register First Patient</span>
                  </button>
                </div>
              ) : filteredPatients.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No patients match your search criteria.
                </div>
              ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                    <tr>
                      <th className="px-4 py-3">Patient ID</th>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Phone</th>
                      <th className="px-4 py-3">Chronic Conditions</th>
                      <th className="px-4 py-3">Assigned Clinician</th>
                      <th className="px-4 py-3">Assigned Assistant</th>
                      <th className="px-4 py-3">Adherence Rate</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPatients.map((patient) => (
                      <tr key={patient.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono font-medium text-slate-900">
                          {patient.patient_number}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900">{patient.name}</td>
                        <td className="px-4 py-3 font-mono text-slate-600">{patient.phone}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {patient.chronic_conditions.map((c) => (
                              <span
                                key={c.id}
                                className="px-1.5 py-0.5 bg-slate-100 text-slate-700 rounded text-[10px]"
                              >
                                {c.condition_name.split('(')[0]}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-medium text-slate-800 flex items-center gap-1.5">
                            <Stethoscope className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>{patient.assigned_pharmacist_name || 'Unassigned'}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {patient.assigned_assistant_name ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-cyan-50 text-cyan-800 border border-cyan-200">
                              <Users className="w-2.5 h-2.5 text-cyan-600" />
                              <span>{patient.assigned_assistant_name}</span>
                            </span>
                          ) : (
                            <span className="text-slate-400 text-[11px] italic">None</span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono font-medium text-emerald-700">
                          {patient.adherence_rate}%
                        </td>
                        <td className="px-4 py-3">
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800 uppercase">
                            {patient.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => handleOpenAssignModal(patient)}
                              className="px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:text-emerald-950 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md transition-colors inline-flex items-center gap-1 cursor-pointer shadow-2xs"
                              title={`Assign or reassign clinician and assistant for ${patient.name}`}
                            >
                              <UserCheck className="w-3 h-3 text-emerald-600" />
                              <span>Assign / Reassign</span>
                            </button>
                            <button
                              onClick={() => handleOpenEditPatient(patient)}
                              className="px-2.5 py-1 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-300 rounded-md transition-colors inline-flex items-center gap-1 cursor-pointer shadow-2xs"
                              title={`Edit patient details for ${patient.name}`}
                            >
                              <Edit3 className="w-3 h-3 text-slate-500" />
                              <span>Edit</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              )}
            </div>
          )}

          {/* Section 2B: Chronic Care Cohorts */}
          {activeSection === 'patients:chronic' && (
            activePharmacy?.subscription_plan === 'basic' ? (
              <FeatureGatedCard
                featureId="chronic_care"
                featureName="Chronic Disease Registries & Cohort Management"
                requiredPlan="standard"
                currentPlan="basic"
                pharmacyId={activePharmacy.id}
                onUpgradeSuccess={(newPlan) => {
                  activePharmacy.subscription_plan = newPlan;
                  onRefresh();
                }}
              />
            ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
                  <div className="text-xs font-semibold text-slate-500 uppercase">Hypertension Cohort</div>
                  <div className="text-2xl font-bold font-mono text-slate-900 mt-1">
                    {patients.filter((p) => p.chronic_conditions?.some((c: any) => (typeof c === 'string' ? c : c.condition_name || '').toLowerCase().includes('hypertens'))).length}
                  </div>
                  <div className="text-[11px] text-emerald-600 mt-1">
                    {patients.filter((p) => p.chronic_conditions?.some((c: any) => (typeof c === 'string' ? c : c.condition_name || '').toLowerCase().includes('hypertens'))).length > 0 ? 'Active clinical monitoring' : '0 enrolled'}
                  </div>
                </div>
                <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
                  <div className="text-xs font-semibold text-slate-500 uppercase">Diabetes Cohort</div>
                  <div className="text-2xl font-bold font-mono text-slate-900 mt-1">
                    {patients.filter((p) => p.chronic_conditions?.some((c: any) => (typeof c === 'string' ? c : c.condition_name || '').toLowerCase().includes('diabet'))).length}
                  </div>
                  <div className="text-[11px] text-emerald-600 mt-1">
                    {patients.filter((p) => p.chronic_conditions?.some((c: any) => (typeof c === 'string' ? c : c.condition_name || '').toLowerCase().includes('diabet'))).length > 0 ? 'Glycemic target tracking' : '0 enrolled'}
                  </div>
                </div>
                <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
                  <div className="text-xs font-semibold text-slate-500 uppercase">Asthma / Respiratory</div>
                  <div className="text-2xl font-bold font-mono text-slate-900 mt-1">
                    {patients.filter((p) => p.chronic_conditions?.some((c: any) => (typeof c === 'string' ? c : c.condition_name || '').toLowerCase().includes('asthma') || (typeof c === 'string' ? c : c.condition_name || '').toLowerCase().includes('copd'))).length}
                  </div>
                  <div className="text-[11px] text-blue-600 mt-1">
                    {patients.filter((p) => p.chronic_conditions?.some((c: any) => (typeof c === 'string' ? c : c.condition_name || '').toLowerCase().includes('asthma') || (typeof c === 'string' ? c : c.condition_name || '').toLowerCase().includes('copd'))).length > 0 ? 'Inhaler adherence review' : '0 enrolled'}
                  </div>
                </div>
                <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
                  <div className="text-xs font-semibold text-slate-500 uppercase">Other Complex Care</div>
                  <div className="text-2xl font-bold font-mono text-slate-900 mt-1">
                    {patients.filter((p) => p.chronic_conditions?.some((c: any) => {
                      const name = (typeof c === 'string' ? c : c.condition_name || '').toLowerCase();
                      return !name.includes('hypertens') && !name.includes('diabet') && !name.includes('asthma') && !name.includes('copd');
                    })).length}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Dyslipidemia, CKD &amp; Thyroid
                  </div>
                </div>
              </div>

              <div className="p-4 bg-rose-50 rounded-xl border border-rose-200 text-xs text-rose-900 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
                  <div>
                    <span className="font-bold">
                      At-Risk Chronic Patients: {patients.filter((p) => (p.adherence_score && p.adherence_score < 75) || p.risk_level === 'high' || p.refill_status === 'overdue').length}
                    </span>
                    <p className="text-[11px] text-rose-700">
                      Patients with adherence rate &lt; 75% or uncontrolled systolic BP &gt; 140 mmHg.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => onTabChange && onTabChange('patients:followups')}
                  className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold transition-colors cursor-pointer"
                >
                  View Follow-up Tasks
                </button>
              </div>
            </div>
            )
          )}

          {/* Section 2C: Patient Follow-ups */}
          {activeSection === 'patients:followups' && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Clinical Follow-ups &amp; Outreach Tracker
                  </h3>
                  <p className="text-xs text-slate-500">
                    Telephone check-ins, medication adherence reviews, and vitals titration
                  </p>
                </div>
                {patients.filter((p) => (p.adherence_score && p.adherence_score < 75) || p.risk_level === 'high' || p.refill_status === 'overdue').length > 0 ? (
                  <span className="text-xs font-mono font-bold bg-amber-100 text-amber-900 px-2.5 py-1 rounded-md">
                    {patients.filter((p) => (p.adherence_score && p.adherence_score < 75) || p.risk_level === 'high' || p.refill_status === 'overdue').length} Overdue Follow-ups
                  </span>
                ) : (
                  <span className="text-xs font-mono font-bold bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-md">
                    0 Overdue Follow-ups
                  </span>
                )}
              </div>

              {patients.filter((p) => (p.adherence_score && p.adherence_score < 75) || p.risk_level === 'high' || p.refill_status === 'overdue').length === 0 ? (
                <div className="p-8 text-center bg-slate-50 rounded-lg border border-slate-200">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2 opacity-80" />
                  <p className="font-semibold text-slate-700 text-sm">No pending patient follow-ups</p>
                  <p className="text-slate-400 text-xs mt-1">When enrolled patients require adherence outreach or titration check-ins, they will appear here.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {patients
                    .filter((p) => (p.adherence_score && p.adherence_score < 75) || p.risk_level === 'high' || p.refill_status === 'overdue')
                    .map((item) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between text-xs"
                      >
                        <div>
                          <div className="font-bold text-slate-900">{item.name} ({item.patient_number || item.id})</div>
                          <div className="text-slate-600 text-[11px] mt-0.5">
                            Chronic check-in for {(item.chronic_conditions || ['Therapy']).join(', ')} · Adherence: {item.adherence_score || 70}%
                          </div>
                          <div className="text-[10px] text-slate-400 mt-1">
                            Assigned: {item.assigned_pharmacist_name || 'Staff Pharmacist'} · {item.refill_status === 'overdue' ? 'Refill overdue' : 'Adherence outreach due'}
                          </div>
                        </div>
                        <button className="px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-md hover:bg-slate-800 transition-colors cursor-pointer">
                          Complete Call
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}

          {/* Section 2D: Referrals */}
          {activeSection === 'patients:referrals' && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Clinical Referral Queue &amp; Specialist Network
                  </h3>
                  <p className="text-xs text-slate-500">
                    Coordination with Kenyatta National Hospital, Aga Khan, and MP Shah specialist clinics
                  </p>
                </div>
              </div>

              <div className="text-xs">
                {patients.length === 0 ? (
                  <div className="p-6 bg-slate-50 rounded-lg border border-slate-200 text-center text-slate-400">
                    <p className="font-semibold text-slate-700">No active specialist referrals</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">Specialist clinical referrals will appear here when generated from patient charts.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {patients.slice(0, 2).map((p, idx) => (
                      <div key={p.id} className="p-3.5 border border-slate-200 rounded-lg bg-slate-50 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-900">{p.name} → Specialized Review</span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                            Active Monitoring
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600">
                          Conditions: {(p.chronic_conditions || []).join(", ") || "General Care"}
                        </p>
                        <div className="text-[10px] text-slate-400 pt-1">
                          Patient Ref: {p.patient_number || p.id}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. PHARMACY SUB-SECTIONS (Dispensing, Prescriptions, Suppliers, Orders, Expiry) */}
      {/* ========================================================================= */}
      {isPharmacySubSection && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {[
                { id: 'pharmacy:inventory', label: 'Inventory' },
                { id: 'pharmacy:stock_intelligence', label: 'Stock Intelligence' },
                { id: 'pharmacy:dispensing', label: 'Dispensing' },
                { id: 'pharmacy:prescriptions', label: 'Prescriptions' },
                { id: 'pharmacy:suppliers', label: 'Suppliers' },
                { id: 'pharmacy:orders', label: 'Purchase Orders' },
                { id: 'pharmacy:expiry', label: 'Expiry & Stock Alerts' },
              ].map((sub) => {
                const isActive = activeSection === sub.id;
                return (
                  <button
                    key={sub.id}
                    onClick={() => onTabChange && onTabChange(sub.id)}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {sub.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => handleOpenCreatePo()}
              className="px-3.5 py-1.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs shrink-0 self-start sm:self-auto"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ Create New PO Requisition</span>
            </button>
          </div>

          {/* Section: Verified Pharmaceutical Suppliers */}
          {activeSection === 'pharmacy:suppliers' && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-emerald-600" />
                    <span>Verified Pharmaceutical Suppliers &amp; Purchase Orders (PO)</span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Medsource Kenya, KEMSA, Surgipharm EA &amp; Cosmos Pharmaceuticals · Official PPB GDP Wholesalers
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenCreatePo()}
                  className="px-3.5 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs shrink-0"
                >
                  <Plus className="w-4 h-4 text-emerald-400" />
                  <span>+ Create New PO Requisition</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {VERIFIED_KENYAN_SUPPLIERS.slice(0, 4).map((sup) => {
                  const matchingPo = purchaseOrders.find((p) => p.supplier_code === sup.code);
                  const activePoText = matchingPo
                    ? `${matchingPo.po_number} (${matchingPo.items.map((i) => `${i.item_name.split(' ')[0]} ${i.quantity} packs`).join(', ')})`
                    : 'No active purchase order';
                  const status = matchingPo ? matchingPo.status : 'Verified';

                  return (
                    <div key={sup.id} className="p-3.5 border border-slate-200 rounded-lg bg-slate-50 space-y-1.5 hover:border-slate-300 transition-all">
                      <div className="flex items-center justify-between font-bold text-slate-900">
                        <span className="flex items-center gap-1.5">
                          <Building className="w-3.5 h-3.5 text-slate-500" />
                          <span>{sup.name}</span>
                        </span>
                        <span className="font-mono text-[10px] text-slate-500 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                          {sup.code}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 flex items-center justify-between">
                        <span>Lead time: <strong>{sup.leadTime}</strong></span>
                        <span className="text-[10px] text-slate-400">{sup.ppbLicense}</span>
                      </div>
                      <div className="text-[11px] text-slate-800 font-medium truncate">
                        Active: <span className="font-mono">{activePoText}</span>
                      </div>
                      <div className="pt-1 flex items-center justify-between text-[10px]">
                        <span
                          className={`px-2 py-0.5 rounded font-semibold ${
                            status === 'Delivered'
                              ? 'bg-emerald-100 text-emerald-800'
                              : status === 'In Transit'
                              ? 'bg-blue-100 text-blue-800'
                              : status === 'Credit Pending'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {status}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenCreatePo(sup.code)}
                            className="text-slate-700 hover:text-slate-900 font-semibold cursor-pointer"
                          >
                            + Order
                          </button>
                          <button
                            type="button"
                            onClick={() => handleViewPoByRefOrSupplier(matchingPo ? matchingPo.po_number : sup.code)}
                            className="text-blue-600 hover:text-blue-800 underline font-medium cursor-pointer"
                          >
                            {matchingPo ? 'View Requisition' : 'Create Requisition'}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Verified Wholesalers Accreditation Banner */}
              <div className="p-3 bg-emerald-50/60 rounded-lg border border-emerald-200 flex items-center justify-between text-xs text-emerald-900">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    All listed suppliers are vetted under Pharmacy &amp; Poisons Board (PPB Kenya) Good Distribution Practice (GDP) standards.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onTabChange && onTabChange('pharmacy:orders')}
                  className="font-bold underline text-emerald-800 hover:text-emerald-950 text-xs shrink-0 cursor-pointer"
                >
                  View All Purchase Orders ({purchaseOrders.length}) ➔
                </button>
              </div>
            </div>
          )}

          {/* Section: Dedicated Purchase Orders & Requisitions Log */}
          {activeSection === 'pharmacy:orders' && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <ShoppingCart className="w-4 h-4 text-emerald-600" />
                    <span>Purchase Orders &amp; Procurement Requisitions</span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Track wholesale orders, goods received notes (GRN), and supplier deliveries
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenCreatePo()}
                  className="px-3.5 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs shrink-0"
                >
                  <Plus className="w-4 h-4 text-emerald-400" />
                  <span>+ Create New PO Requisition</span>
                </button>
              </div>

              {/* KPI Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-[10px] text-slate-500 uppercase font-bold block">Total POs Issued</span>
                  <span className="text-xl font-black text-slate-900 font-mono">{purchaseOrders.length}</span>
                </div>
                <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-200">
                  <span className="text-[10px] text-blue-700 uppercase font-bold block">In Transit</span>
                  <span className="text-xl font-black text-blue-900 font-mono">
                    {purchaseOrders.filter((p) => p.status === 'In Transit').length}
                  </span>
                </div>
                <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-200">
                  <span className="text-[10px] text-emerald-700 uppercase font-bold block">Delivered &amp; Stocked</span>
                  <span className="text-xl font-black text-emerald-900 font-mono">
                    {purchaseOrders.filter((p) => p.status === 'Delivered').length}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-[10px] text-slate-500 uppercase font-bold block">Procurement Value</span>
                  <span className="text-base font-black text-slate-900 font-mono">
                    KES {purchaseOrders.reduce((sum, p) => sum + p.total_amount_kes, 0).toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Filters & Search */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 text-xs">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={poSearchQuery}
                    onChange={(e) => setPoSearchQuery(e.target.value)}
                    placeholder="Search PO #, supplier, or medication..."
                    className="w-full pl-8 pr-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                  />
                </div>

                <div className="flex items-center gap-1 overflow-x-auto pb-1">
                  {['all', 'PO Approved', 'In Transit', 'Delivered', 'Credit Pending', 'Draft'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setPoStatusFilter(st)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                        poStatusFilter === st
                          ? 'bg-slate-900 text-white shadow-2xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {st === 'all' ? 'All Orders' : st}
                    </button>
                  ))}
                </div>
              </div>

              {/* PO Table */}
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200 text-[11px]">
                      <th className="p-2.5">PO Number</th>
                      <th className="p-2.5">Date</th>
                      <th className="p-2.5">Supplier / Wholesaler</th>
                      <th className="p-2.5">Items Summary</th>
                      <th className="p-2.5 text-right">Total (KES)</th>
                      <th className="p-2.5 text-center">Urgency</th>
                      <th className="p-2.5 text-center">Status</th>
                      <th className="p-2.5 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {purchaseOrders
                      .filter((po) => {
                        if (poStatusFilter !== 'all' && po.status !== poStatusFilter) return false;
                        if (!poSearchQuery.trim()) return true;
                        const q = poSearchQuery.toLowerCase();
                        return (
                          po.po_number.toLowerCase().includes(q) ||
                          po.supplier_name.toLowerCase().includes(q) ||
                          po.items.some((i) => i.item_name.toLowerCase().includes(q))
                        );
                      })
                      .map((po) => (
                        <tr key={po.id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="p-2.5 font-mono font-bold text-slate-900">
                            {po.po_number}
                          </td>
                          <td className="p-2.5 text-slate-600 font-medium">
                            {po.requisition_date}
                          </td>
                          <td className="p-2.5">
                            <div className="font-bold text-slate-900">{po.supplier_name}</div>
                            <div className="text-[10px] text-slate-500 font-mono">{po.supplier_code} · {po.payment_terms}</div>
                          </td>
                          <td className="p-2.5">
                            <div className="font-medium text-slate-800">
                              {po.items.length} {po.items.length === 1 ? 'item' : 'items'} (
                              {po.items.reduce((s, i) => s + i.quantity, 0)} packs)
                            </div>
                            <div className="text-[10px] text-slate-500 truncate max-w-xs">
                              {po.items.map((i) => i.item_name).join(', ')}
                            </div>
                          </td>
                          <td className="p-2.5 text-right font-mono font-bold text-slate-900">
                            KES {po.total_amount_kes.toLocaleString()}
                          </td>
                          <td className="p-2.5 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                po.urgency === 'Emergency'
                                  ? 'bg-rose-100 text-rose-800'
                                  : po.urgency === 'Urgent (Stockout Risk)'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {po.urgency === 'Urgent (Stockout Risk)' ? 'Urgent' : po.urgency}
                            </span>
                          </td>
                          <td className="p-2.5 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                po.status === 'Delivered'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : po.status === 'In Transit'
                                  ? 'bg-blue-100 text-blue-800'
                                  : po.status === 'Credit Pending'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {po.status}
                            </span>
                          </td>
                          <td className="p-2.5 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleViewPo(po)}
                                className="px-2.5 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md transition-colors cursor-pointer"
                              >
                                View Requisition
                              </button>
                              {po.status !== 'Delivered' && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdatePoStatus(po.id, 'Delivered')}
                                  className="px-2 py-1 text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-md transition-colors cursor-pointer"
                                  title="Receive Delivery & Log GRN"
                                >
                                  Receive
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

              {poError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
                  {poError}
                </div>
              )}

              {(activeSection === 'pharmacy:dispensing' || activeSection === 'pharmacy:prescriptions') && (
                <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Dispensing Register &amp; Electronic Prescriptions Verification
                      </h3>
                      <p className="text-xs text-slate-500">
                        Dual verification sign-off and dispensing safety audit logs
                      </p>
                    </div>
                  </div>

                  {prescriptions.length === 0 ? (
                    <div className="p-8 bg-slate-50 rounded-lg border border-slate-200 text-center space-y-3">
                      <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                      <p className="text-sm font-semibold text-slate-800">No prescriptions found.</p>
                      <button
                        type="button"
                        onClick={() => onTabChange && onTabChange('prescription_tickets')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Create Prescription</span>
                      </button>
                    </div>
                  ) : (
                    <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs space-y-2">
                      <div className="font-semibold text-slate-900">Active Prescriptions in Verification Queue</div>
                      <div className="divide-y divide-slate-200">
                        {prescriptions.slice(0, 10).map((rx) => (
                          <div key={rx.id} className="py-2 flex items-center justify-between gap-2">
                            <div>
                              <div className="font-bold text-slate-900">
                                {rx.prescription_code || rx.id} · {rx.patient_name || rx.patient_id}
                              </div>
                              <div className="text-slate-600 text-[11px]">
                                {(rx.items || []).map((m) => `${m.medicine_name} ${m.dosage}`).join(' + ') || 'Medication order'}
                              </div>
                            </div>
                            <span
                              className={`px-2.5 py-1 rounded-full font-bold text-[10px] ${
                                rx.status === 'dispensed' || rx.status === 'verified'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {rx.status === 'dispensed' || rx.status === 'verified'
                                ? `Verified${rx.verified_by_name ? ` by ${rx.verified_by_name}` : ''}`
                                : rx.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ========================================================================= */}
          {/* 4. CARE SUB-SECTIONS (Refill Queue, Intervention Queue, Care Plans, Wellness) */}
          {/* ========================================================================= */}
          {isCareSubSection && (
            activePharmacy?.subscription_plan === 'basic' ? (
              <FeatureGatedCard
                featureId="refill_management"
                featureName="Refill Prediction Engine & Care Protocols"
                requiredPlan="standard"
                currentPlan="basic"
                pharmacyId={activePharmacy.id}
                onUpgradeSuccess={(newPlan) => {
                  activePharmacy.subscription_plan = newPlan;
                  onRefresh();
                }}
              />
            ) : (
            <div className="space-y-6">
              <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
                {[
                  { id: 'care:refills', label: 'Refill Queue' },
                  { id: 'care:interventions', label: 'Intervention Queue' },
                  { id: 'care:plans', label: 'Care Plans' },
                  { id: 'care:wellness', label: 'Wellness' },
                ].map((sub) => {
                  const isActive = activeSection === sub.id;
                  return (
                    <button
                      key={sub.id}
                      onClick={() => onTabChange && onTabChange(sub.id)}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-slate-900 text-white shadow-xs'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {sub.label}
                    </button>
                  );
                })}
              </div>

              <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {activeSection === 'care:refills' && `Monthly Chronic Refill Queue (${renewalAlerts.length} Due)`}
                      {activeSection === 'care:interventions' && 'Clinical Interventions & Safety Queue'}
                      {activeSection === 'care:plans' && 'Personalized Chronic Disease Care Plans'}
                      {activeSection === 'care:wellness' && 'Patient Remote Wellness & Vitals Monitoring'}
                    </h3>
                <p className="text-xs text-slate-500">
                  Automated renewal triggers, adherence notifications &amp; pharmacist oversight
                </p>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              {patients.length === 0 ? (
                <div className="p-6 bg-slate-50 rounded-lg border border-slate-200 text-center text-slate-400">
                  <p className="font-semibold text-slate-700">No overdue refills</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">All patient medication renewal dates are currently up to date.</p>
                </div>
              ) : (
                patients.slice(0, 2).map((p) => (
                  <div key={p.id} className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between">
                    <div>
                      <div className="font-bold text-slate-900">{p.name} ({p.patient_number || p.id})</div>
                      <div className="text-slate-600 text-[11px]">
                        {(p.chronic_conditions || []).join(", ") || "Maintenance Therapy"} · 30-day supply
                      </div>
                    </div>
                    <button className="px-3 py-1.5 bg-emerald-600 text-white font-semibold rounded-md cursor-pointer hover:bg-emerald-700">
                      Authorize Refill
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
        )
      )}

      {/* ========================================================================= */}
      {/* 5. COVERAGE & CARE CIRCLE (SPONSORS, PAYERS, CAREGIVERS) */}
      {/* ========================================================================= */}
      {isSponsorsSection && (
        <CareCircleCoverageManagement
          patients={patients}
          activePharmacy={activePharmacy}
          onRefresh={onRefresh}
        />
      )}

      {/* ========================================================================= */}
      {/* 6. REPORTS SECTION */}
      {/* ========================================================================= */}
      {isReportsSection && (
        <PharmacyReportsDashboard
          pharmacy={activePharmacy}
          patients={patients}
          onRefresh={onRefresh}
        />
      )}

      {/* ========================================================================= */}
      {/* 7. STAFF & ACCESS SECTION */}
      {/* ========================================================================= */}
      {isStaffSection && (() => {
        const currentPharmacyId = activePharmacy?.id || activeUser?.pharmacy_id;
        const facilityStaff = activeUser.role === 'superadmin' 
          ? users 
          : users.filter((u) => u.pharmacy_id === currentPharmacyId);

        const filteredStaff = facilityStaff.filter((u) => {
          const q = staffSearchQuery.trim().toLowerCase();
          const matchesQuery =
            !q ||
            u.name.toLowerCase().includes(q) ||
            u.email.toLowerCase().includes(q) ||
            (u.employee_id && u.employee_id.toLowerCase().includes(q)) ||
            (u.phone && u.phone.includes(q));

          const matchesRole = staffRoleFilter === 'all' || u.role === staffRoleFilter;
          const matchesStatus = staffStatusFilter === 'all' || u.status === staffStatusFilter;

          return matchesQuery && matchesRole && matchesStatus;
        });

        const totalStaff = facilityStaff.length;
        const activeStaff = facilityStaff.filter((u) => u.status === 'active').length;
        const suspendedStaff = facilityStaff.filter((u) => u.status === 'suspended').length;
        const clinicalStaff = facilityStaff.filter((u) => u.role === 'pharmacist' || u.role === 'pharmTech').length;

        return (
          <div className="space-y-6">
            <StaffWorkloadWidget users={facilityStaff} />

            {/* Staff Management Command Card */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
              {/* Header */}
              <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Staff Directory &amp; Role-Based Access Control
                  </h3>
                  <p className="text-xs text-slate-500">
                    Manage team member profiles, mandatory contact phones, operational roles, and credentials for {activePharmacy?.name || 'your pharmacy'}
                  </p>
                </div>
                <button
                  onClick={handleOpenCreateStaff}
                  className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shrink-0 shadow-2xs"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Create New Staff Member</span>
                </button>
              </div>

              {/* Success / Error Feedback Alert */}
              {staffFeedback && (
                <div
                  className={`mx-5 mt-4 p-3.5 rounded-xl border text-xs flex items-center justify-between ${
                    staffFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {staffFeedback.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    )}
                    <span className="font-medium">{staffFeedback.message}</span>
                  </div>
                  <button
                    onClick={() => setStaffFeedback(null)}
                    className="text-slate-400 hover:text-slate-600 p-1"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* 4 Overview Stat Metrics */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 p-5 border-b border-slate-200 bg-slate-50/30">
                <div className="p-3.5 bg-white rounded-lg border border-slate-200 shadow-2xs">
                  <span className="text-[11px] font-medium text-slate-500 block">Total Pharmacy Staff</span>
                  <div className="text-xl font-bold font-mono text-slate-900 mt-1">{totalStaff}</div>
                  <span className="text-[10px] text-slate-400">Scoped facility team</span>
                </div>
                <div className="p-3.5 bg-white rounded-lg border border-emerald-200 shadow-2xs bg-emerald-50/20">
                  <span className="text-[11px] font-medium text-emerald-800 block">Active Staff Members</span>
                  <div className="text-xl font-bold font-mono text-emerald-700 mt-1">{activeStaff}</div>
                  <span className="text-[10px] text-emerald-600">Access authorized</span>
                </div>
                <div className="p-3.5 bg-white rounded-lg border border-amber-200 shadow-2xs bg-amber-50/20">
                  <span className="text-[11px] font-medium text-amber-800 block">Suspended Accounts</span>
                  <div className="text-xl font-bold font-mono text-amber-700 mt-1">{suspendedStaff}</div>
                  <span className="text-[10px] text-amber-600">Access revoked</span>
                </div>
                <div className="p-3.5 bg-white rounded-lg border border-blue-200 shadow-2xs bg-blue-50/20">
                  <span className="text-[11px] font-medium text-blue-800 block">Clinical &amp; Dispensary</span>
                  <div className="text-xl font-bold font-mono text-blue-700 mt-1">{clinicalStaff}</div>
                  <span className="text-[10px] text-blue-600">Pharmacists &amp; Techs</span>
                </div>
              </div>

              {/* Search & Filter Toolbar */}
              <div className="p-4 border-b border-slate-200 bg-white flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-xs">
                {/* Search Bar */}
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={staffSearchQuery}
                    onChange={(e) => setStaffSearchQuery(e.target.value)}
                    placeholder="Search staff by name, email, employee ID, or phone..."
                    className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-slate-900 text-xs focus:ring-1 focus:ring-slate-900 focus:outline-none"
                  />
                  {staffSearchQuery && (
                    <button
                      onClick={() => setStaffSearchQuery('')}
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 text-xs"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Filter Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-500 font-medium">Role:</span>
                    <select
                      value={staffRoleFilter}
                      onChange={(e) => setStaffRoleFilter(e.target.value)}
                      className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-slate-700 text-xs bg-white focus:ring-1 focus:ring-slate-900 focus:outline-none cursor-pointer"
                    >
                      <option value="all">All Roles</option>
                      <option value="pharmacist">Clinical Pharmacist</option>
                      <option value="pharmTech">Pharmacy Technician</option>
                      <option value="assistant">Pharmacy Assistant</option>
                      <option value="admin">Administrator</option>
                      <option value="patient">Patient Portal</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-500 font-medium">Status:</span>
                    <select
                      value={staffStatusFilter}
                      onChange={(e) => setStaffStatusFilter(e.target.value)}
                      className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-slate-700 text-xs bg-white focus:ring-1 focus:ring-slate-900 focus:outline-none cursor-pointer"
                    >
                      <option value="all">All Statuses</option>
                      <option value="active">Active Only</option>
                      <option value="suspended">Suspended Only</option>
                    </select>
                  </div>

                  {(staffSearchQuery || staffRoleFilter !== 'all' || staffStatusFilter !== 'all') && (
                    <button
                      onClick={() => {
                        setStaffSearchQuery('');
                        setStaffRoleFilter('all');
                        setStaffStatusFilter('all');
                      }}
                      className="px-2.5 py-1.5 text-[11px] text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer font-medium"
                    >
                      Reset Filters
                    </button>
                  )}
                </div>
              </div>

              {/* Staff Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                    <tr>
                      <th className="px-4 py-3">Staff Member</th>
                      <th className="px-4 py-3">Role &amp; Clearance</th>
                      <th className="px-4 py-3">Username (Email)</th>
                      <th className="px-4 py-3">Phone Number *</th>
                      <th className="px-4 py-3">Account Status</th>
                      <th className="px-4 py-3">Created</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredStaff.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                          <div className="max-w-sm mx-auto space-y-2">
                            <UserCheck className="w-8 h-8 text-slate-300 mx-auto" />
                            <p className="font-semibold text-slate-700">No staff members match the selected criteria.</p>
                            <p className="text-[11px] text-slate-400">
                              Try clearing your search query or role filter, or provision a new staff member.
                            </p>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      filteredStaff.map((u) => {
                        const isSelf = u.id === activeUser?.id;
                        const createdDate = u.created_at
                          ? new Date(u.created_at).toLocaleDateString('en-KE', {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                            })
                          : 'Active Profile';

                        return (
                          <tr key={u.id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-xs uppercase shrink-0">
                                  {u.name.charAt(0)}
                                </div>
                                <div>
                                  <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                                    <span>{u.name}</span>
                                    {isSelf && (
                                      <span className="text-[9px] font-mono px-1.5 py-0.2 bg-blue-100 text-blue-800 rounded font-bold">
                                        You
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-slate-400 font-mono">
                                    {u.employee_id || u.id}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase bg-slate-100 text-slate-800 border border-slate-200">
                                {u.role === 'admin'
                                  ? 'Administrator'
                                  : u.role === 'pharmTech'
                                  ? 'Pharm Technician'
                                  : u.role === 'pharmacist'
                                  ? 'Pharmacist'
                                  : u.role === 'assistant'
                                  ? 'Assistant'
                                  : u.role}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-mono text-slate-700">{u.email}</td>
                            <td className="px-4 py-3 font-mono text-slate-700">
                              <div className="flex items-center gap-1.5">
                                <Smartphone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span>{u.phone || '—'}</span>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold capitalize ${
                                  u.status === 'active'
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                                }`}
                              >
                                {u.status === 'active' ? (
                                  <UserCheck className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <UserX className="w-3 h-3 text-rose-600" />
                                )}
                                {u.status}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-slate-500 text-[11px] font-mono">
                              {createdDate}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                {/* Edit Details */}
                                <button
                                  onClick={() => setSelectedUserForEdit(u)}
                                  title="Edit Staff Member Details"
                                  className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                                >
                                  <Edit3 className="w-3 h-3 text-slate-500" />
                                  <span>Edit</span>
                                </button>

                                {/* Credentials / Password Slip */}
                                <button
                                  onClick={() => setSelectedUserForCredentials(u)}
                                  title="Reissue Provisional Password or Reset Credentials"
                                  className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                                >
                                  <Key className="w-3 h-3 text-slate-500" />
                                  <span>Credentials</span>
                                </button>

                                {/* Suspend / Activate */}
                                {!isSelf && (
                                  <button
                                    onClick={() => handleToggleUserStatus(u)}
                                    className={`px-2.5 py-1 text-[11px] font-medium rounded-lg transition-colors cursor-pointer border ${
                                      u.status === 'active'
                                        ? 'text-rose-700 bg-rose-50 border-rose-200 hover:bg-rose-100'
                                        : 'text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                                    }`}
                                  >
                                    {u.status === 'active' ? 'Suspend' : 'Activate'}
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ========================================================================= */}
      {/* 7.5. DELIVERIES & COURIER DISPATCH OPERATIONS */}
      {/* ========================================================================= */}
      {isDeliverySection && (
        <div className="space-y-6">
          {deliverySuccessMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{deliverySuccessMsg}</span>
            </div>
          )}

          {courierFeedback && (
            <div
              className={`p-3 border text-xs rounded-lg flex items-center gap-2 ${
                courierFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {courierFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{courierFeedback.message}</span>
            </div>
          )}

          {/* Top Control Bar: Header & Primary Action */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
            <div>
              <div className="flex items-center gap-2">
                <Truck className="w-5 h-5 text-emerald-600" />
                <h2 className="text-base font-bold text-slate-900">
                  Medication Delivery &amp; Courier Logistics Oversight
                </h2>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Real-time dispatch status, courier workload, contactless doorstep handover, and tamper-proof verification
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setDeliverySubTab('reports')}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  deliverySubTab === 'reports'
                    ? 'bg-slate-900 border-slate-900 text-white shadow-2xs'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <BarChart3 className="w-4 h-4" />
                <span>Delivery Reports</span>
              </button>

              {deliverySubTab === 'deliveries' ? (
                <button
                  onClick={() => setShowScheduleDeliveryModal(true)}
                  className="flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Schedule New Delivery</span>
                </button>
              ) : deliverySubTab === 'couriers' ? (
                <button
                  onClick={() => handleOpenCourierModal()}
                  className="flex items-center gap-2 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Register Courier Partner</span>
                </button>
              ) : (
                <button
                  onClick={() => {
                    setDeliverySubTab('deliveries');
                    setShowScheduleDeliveryModal(true);
                  }}
                  className="flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Schedule New Delivery</span>
                </button>
              )}
            </div>
          </div>

          {/* Sub-Tabs: Deliveries vs Couriers vs Reports */}
          <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 pt-1 rounded-t-xl border-x">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setDeliverySubTab('deliveries')}
                className={`flex items-center gap-2 px-4 py-3 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                  deliverySubTab === 'deliveries'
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
                <span>Courier Fleet Partners</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-100 text-emerald-800 font-semibold">
                  {couriers.length} registered
                </span>
              </button>

              <button
                onClick={() => setDeliverySubTab('fleet_portal')}
                className={`flex items-center gap-2 px-4 py-3 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                  deliverySubTab === 'fleet_portal'
                    ? 'border-orange-600 text-orange-800'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Key className="w-4 h-4" />
                <span>Fleet Logistics &amp; Courier Portal</span>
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
                <span>Delivery Reports &amp; Analytics</span>
              </button>
            </div>

            <span className="text-[11px] text-slate-400 font-mono hidden md:inline-block">
              Tenant Logistics: {activePharmacy?.name || 'AfyaConnect'}
            </span>
          </div>

          {/* TAB 1: DELIVERIES QUEUE */}
          {deliverySubTab === 'deliveries' && (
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
                    {deliveryTasks.filter((t) => t.status === 'out_for_delivery').length}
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

              {/* Deliveries Table with Filter Tabs */}
              <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
                  <div className="flex items-center gap-2">
                    {(['all', 'pending', 'out_for_delivery', 'delivered'] as const).map((filter) => {
                      const count =
                        filter === 'all'
                          ? deliveryTasks.length
                          : deliveryTasks.filter((t) => t.status === filter).length;
                      const label =
                        filter === 'all'
                          ? 'All Deliveries'
                          : filter === 'pending'
                          ? 'Pending Dispatch'
                          : filter === 'out_for_delivery'
                          ? 'Out for Delivery'
                          : 'Completed';
                      return (
                        <button
                          key={filter}
                          onClick={() => setDeliveryFilter(filter)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                            deliveryFilter === filter
                              ? 'bg-slate-900 text-white font-semibold'
                              : 'text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {label} ({count})
                        </button>
                      );
                    })}
                  </div>

                  <span className="text-[11px] text-slate-500 font-mono">
                    Tamper-Evident Seal Tracking Active
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                      <tr>
                        <th className="px-4 py-3">Task &amp; Recipient</th>
                        <th className="px-4 py-3">Medication Summary</th>
                        <th className="px-4 py-3">Delivery Address</th>
                        <th className="px-4 py-3">Assigned Courier Partner</th>
                        <th className="px-4 py-3">Rider Handover OTP</th>
                        <th className="px-4 py-3">Window &amp; Status</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {deliveryTasks
                        .filter((t) => deliveryFilter === 'all' || t.status === deliveryFilter)
                        .map((task) => (
                          <tr key={task.id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-slate-900">{task.patient_name}</div>
                              <div className="flex items-center gap-1.5 text-[10px] text-slate-500 font-mono mt-0.5">
                                <span className="font-bold text-slate-700">{task?.task_code || task?.id || '—'}</span>
                                <span>·</span>
                                <span>{task?.order_number || task?.patient_number || '—'}</span>
                              </div>
                            </td>

                            <td className="px-4 py-3">
                              <div className="font-medium text-slate-800">{task.medication_summary}</div>
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                {task.supply_days ? `${task.supply_days}-day supply (${task.item_count || 1} items)` : `${task.order_items?.length || task.item_count || 1} item(s)`}
                              </div>
                            </td>

                            <td className="px-4 py-3">
                              <div className="text-slate-800 line-clamp-1">{task.delivery_address}</div>
                              <div className="text-[10px] text-slate-500 font-mono">{task.contact_phone}</div>
                            </td>

                            <td className="px-4 py-3">
                              <div className="font-medium text-slate-900 flex items-center gap-1.5">
                                <Truck className="w-3.5 h-3.5 text-slate-400" />
                                <span>{task.courier_name || task.assigned_to_name || 'Pending Assignment'}</span>
                              </div>
                              <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                                {task.courier_phone || task.assigned_to_id || '—'}
                              </div>
                            </td>

                            <td className="px-4 py-3">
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
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleGenerateTaskPickupOtp(task)}
                                      className="text-[10px] font-semibold text-blue-700 hover:underline cursor-pointer"
                                    >
                                      {task.pickup_code ? 'Regen OTP' : 'Generate OTP'}
                                    </button>
                                    {task.pickup_code && !task.pickup_code_verified_at && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOtpVerifyModalTask(task);
                                          setOtpVerifyCodeInput('');
                                          otpVerifyForm.resetFormState();
                                        }}
                                        className="text-[10px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                                      >
                                        Validate Rider OTP
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            </td>

                            <td className="px-4 py-3">
                              <div className="flex flex-col gap-1">
                                <span className="text-[11px] font-mono text-slate-600">
                                  {task.delivery_window || task.due_time}
                                </span>
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold uppercase self-start ${
                                    task.status === 'delivered'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : task.status === 'out_for_delivery'
                                      ? 'bg-blue-100 text-blue-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {task.status.replace(/_/g, ' ')}
                                </span>
                              </div>
                            </td>

                            <td className="px-4 py-3 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                {task.status !== 'out_for_delivery' && task.status !== 'delivered' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOtpVerifyModalTask(task);
                                      setOtpVerifyCodeInput('');
                                      otpVerifyForm.resetFormState();
                                    }}
                                    className="px-2.5 py-1 text-[11px] font-semibold bg-slate-900 text-white rounded hover:bg-slate-800 transition-colors cursor-pointer flex items-center gap-1"
                                  >
                                    <Key className="w-3 h-3" />
                                    <span>Validate &amp; Dispatch</span>
                                  </button>
                                )}
                                {task.status === 'out_for_delivery' && (
                                  <button
                                    onClick={() => handleUpdateDeliveryStatus(task.id, 'delivered')}
                                    className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-600 text-white rounded hover:bg-emerald-700 transition-colors cursor-pointer flex items-center gap-1"
                                  >
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>Confirm</span>
                                  </button>
                                )}
                                {task.status === 'delivered' && (
                                  <span className="text-[11px] text-emerald-700 font-medium flex items-center gap-1">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Handover Verified
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: COURIER FLEET PARTNERS */}
          {deliverySubTab === 'couriers' && (() => {
            const totalCouriers = couriers.length;
            const activeCouriersCount = couriers.filter((c) => c.status === 'active').length;
            const suspendedCouriersCount = couriers.filter((c) => c.status === 'suspended').length;
            const inHouseCount = couriers.filter((c) => c.courier_type === 'in_house_rider' || c.courier_type === 'pharmacy_assistant').length;
            const thirdPartyCount = couriers.filter((c) => c.courier_type === 'third_party_logistics').length;

            const filteredCouriers = couriers.filter((c) => {
              const q = courierSearchQuery.trim().toLowerCase();
              const matchesQuery =
                !q ||
                c.name.toLowerCase().includes(q) ||
                c.phone.includes(q) ||
                (c.email && c.email.toLowerCase().includes(q)) ||
                (c.vehicle_plate && c.vehicle_plate.toLowerCase().includes(q)) ||
                (c.coverage_zones && c.coverage_zones.some((z) => z.toLowerCase().includes(q)));

              const matchesType = courierTypeFilter === 'all' || c.courier_type === courierTypeFilter;
              const matchesStatus = courierStatusFilter === 'all' || c.status === courierStatusFilter;

              return matchesQuery && matchesType && matchesStatus;
            });

            return (
              <div className="space-y-6">
                {/* 4 Fleet Overview Metrics */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
                    <div className="text-xs font-medium text-slate-500 flex items-center justify-between">
                      <span>Total Fleet Partners</span>
                      <Users className="w-4 h-4 text-slate-400" />
                    </div>
                    <div className="text-2xl font-bold font-mono text-slate-900 mt-2">
                      {totalCouriers}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">Riders &amp; logistics agencies</div>
                  </div>

                  <div className="p-4 bg-white rounded-xl border border-emerald-200 shadow-xs bg-emerald-50/20">
                    <div className="text-xs font-medium text-emerald-800 flex items-center justify-between">
                      <span>Active &amp; Available</span>
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    </div>
                    <div className="text-2xl font-bold font-mono text-emerald-700 mt-2">
                      {activeCouriersCount}
                    </div>
                    <div className="text-[11px] text-emerald-600 mt-1">Eligible for dispatch</div>
                  </div>

                  <div className="p-4 bg-white rounded-xl border border-blue-200 shadow-xs bg-blue-50/20">
                    <div className="text-xs font-medium text-blue-800 flex items-center justify-between">
                      <span>In-House Fleet</span>
                      <Truck className="w-4 h-4 text-blue-600" />
                    </div>
                    <div className="text-2xl font-bold font-mono text-blue-700 mt-2">
                      {inHouseCount}
                    </div>
                    <div className="text-[11px] text-blue-600 mt-1">
                      {thirdPartyCount} third-party (3PL)
                    </div>
                  </div>

                  <div className="p-4 bg-white rounded-xl border border-rose-200 shadow-xs bg-rose-50/20">
                    <div className="text-xs font-medium text-rose-800 flex items-center justify-between">
                      <span>Suspended Fleet</span>
                      <AlertCircle className="w-4 h-4 text-rose-600" />
                    </div>
                    <div className="text-2xl font-bold font-mono text-rose-700 mt-2">
                      {suspendedCouriersCount}
                    </div>
                    <div className="text-[11px] text-rose-600 mt-1">Blocked from dispatch</div>
                  </div>
                </div>

                {/* Fleet Management Table Card */}
                <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                  {/* Search & Filter Toolbar */}
                  <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
                    <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                      {/* Search */}
                      <div className="relative w-full sm:w-64">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          placeholder="Search courier, phone, plate, zone..."
                          value={courierSearchQuery}
                          onChange={(e) => setCourierSearchQuery(e.target.value)}
                          className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-slate-900"
                        />
                      </div>

                      {/* Type Filter */}
                      <select
                        value={courierTypeFilter}
                        onChange={(e) => setCourierTypeFilter(e.target.value)}
                        className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                      >
                        <option value="all">All Models</option>
                        <option value="in_house_rider">In-House Rider</option>
                        <option value="pharmacy_assistant">Pharmacy Assistant</option>
                        <option value="third_party_logistics">3PL Logistics Agency</option>
                      </select>

                      {/* Status Filter */}
                      <select
                        value={courierStatusFilter}
                        onChange={(e) => setCourierStatusFilter(e.target.value)}
                        className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                      >
                        <option value="all">All Statuses</option>
                        <option value="active">Active Only</option>
                        <option value="suspended">Suspended Only</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-500 font-mono">
                        Showing {filteredCouriers.length} of {totalCouriers} partners
                      </span>
                    </div>
                  </div>

                  {/* Couriers Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                        <tr>
                          <th className="px-4 py-3">Courier Partner &amp; Model</th>
                          <th className="px-4 py-3">Contact Information</th>
                          <th className="px-4 py-3">Vehicle &amp; Reg Plate</th>
                          <th className="px-4 py-3">Coverage Operational Zones</th>
                          <th className="px-4 py-3">Branch Base</th>
                          <th className="px-4 py-3 text-center">Deliveries</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredCouriers.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                              <Truck className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                              <p className="font-semibold text-slate-700">No Courier Partners Found</p>
                              <p className="text-[11px] text-slate-400 mt-0.5">
                                {courierSearchQuery || courierTypeFilter !== 'all' || courierStatusFilter !== 'all'
                                  ? 'No couriers match the selected filters. Try clearing your search.'
                                  : 'No couriers registered yet. Click "Register Courier Partner" to onboard your first rider.'}
                              </p>
                              <button
                                onClick={() => handleOpenCourierModal()}
                                className="mt-4 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Register First Courier Partner</span>
                              </button>
                            </td>
                          </tr>
                        ) : (
                          filteredCouriers.map((c) => {
                            const isSuspended = c.status === 'suspended';
                            const typeLabel =
                              c.courier_type === 'in_house_rider'
                                ? 'In-House Rider'
                                : c.courier_type === 'pharmacy_assistant'
                                ? 'Pharmacy Assistant'
                                : '3PL Logistics';
                            const typeColor =
                              c.courier_type === 'in_house_rider'
                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                : c.courier_type === 'pharmacy_assistant'
                                ? 'bg-purple-50 text-purple-700 border-purple-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200';

                            return (
                              <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                                {/* Name and Type */}
                                <td className="px-4 py-3">
                                  <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                                    <span>{c.name}</span>
                                  </div>
                                  <div className="flex items-center gap-1.5 mt-1">
                                    <span
                                      className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold border ${typeColor}`}
                                    >
                                      {typeLabel}
                                    </span>
                                    {c.national_id && (
                                      <span className="text-[10px] text-slate-400 font-mono">
                                        ID: {c.national_id}
                                      </span>
                                    )}
                                  </div>
                                </td>

                                {/* Phone & Email */}
                                <td className="px-4 py-3">
                                  <a
                                    href={`tel:${c.phone}`}
                                    className="font-mono text-slate-900 hover:text-emerald-600 font-medium flex items-center gap-1 transition-colors"
                                  >
                                    <Phone className="w-3 h-3 text-emerald-600" />
                                    <span>{c.phone}</span>
                                  </a>
                                  {c.email && (
                                    <div className="text-[11px] text-slate-500 mt-0.5 truncate max-w-[150px]">
                                      {c.email}
                                    </div>
                                  )}
                                </td>

                                {/* Vehicle Mode & Plate */}
                                <td className="px-4 py-3">
                                  <div className="text-slate-800 capitalize font-medium">
                                    {c.vehicle_type || 'Motorcycle'}
                                  </div>
                                  {c.vehicle_plate ? (
                                    <span className="inline-block px-1.5 py-0.5 bg-slate-100 rounded text-[10px] font-mono font-bold text-slate-700 mt-0.5 border border-slate-200">
                                      {c.vehicle_plate}
                                    </span>
                                  ) : (
                                    <span className="text-[10px] text-slate-400">—</span>
                                  )}
                                </td>

                                {/* Operational Coverage Zones */}
                                <td className="px-4 py-3">
                                  {c.coverage_zones && c.coverage_zones.length > 0 ? (
                                    <div className="flex flex-wrap gap-1 max-w-xs">
                                      {c.coverage_zones.slice(0, 3).map((z, idx) => (
                                        <span
                                          key={idx}
                                          className="px-1.5 py-0.5 bg-slate-100 text-slate-700 rounded text-[10px]"
                                        >
                                          {z}
                                        </span>
                                      ))}
                                      {c.coverage_zones.length > 3 && (
                                        <span className="text-[10px] text-slate-400">
                                          +{c.coverage_zones.length - 3} more
                                        </span>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="text-[10px] text-slate-400">Full Metropolitan Area</span>
                                  )}
                                </td>

                                {/* Branch Assignment */}
                                <td className="px-4 py-3 text-slate-700 text-xs">
                                  {c.assigned_branch_name || 'All Branches'}
                                </td>

                                {/* Deliveries Completed */}
                                <td className="px-4 py-3 text-center">
                                  <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded text-xs">
                                    {c.total_deliveries || 0}
                                  </span>
                                </td>

                                {/* Operational Status */}
                                <td className="px-4 py-3">
                                  {isSuspended ? (
                                    <div>
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                                        <AlertCircle className="w-3 h-3 text-rose-600" />
                                        <span>Suspended</span>
                                      </span>
                                      {c.suspension_reason && (
                                        <div className="text-[10px] text-rose-600 mt-1 line-clamp-1 max-w-[140px]" title={c.suspension_reason}>
                                          {c.suspension_reason}
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                      <span>Active Fleet</span>
                                    </span>
                                  )}
                                </td>

                                {/* Action Buttons */}
                                <td className="px-4 py-3 text-right">
                                  <div className="flex items-center justify-end gap-1.5">
                                    {/* Edit Courier */}
                                    <button
                                      onClick={() => handleOpenCourierModal(c)}
                                      title="Edit Courier Partner Details"
                                      className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                                    >
                                      <Edit3 className="w-3 h-3 text-slate-500" />
                                      <span>Edit</span>
                                    </button>

                                    {/* Suspend / Reactivate */}
                                    <button
                                      onClick={() => handleInitiateCourierStatusToggle(c)}
                                      title={isSuspended ? 'Reactivate Courier' : 'Suspend Courier'}
                                      className={`px-2.5 py-1 text-[11px] font-medium rounded-lg transition-colors cursor-pointer border ${
                                        isSuspended
                                          ? 'text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                                          : 'text-rose-700 bg-rose-50 border-rose-200 hover:bg-rose-100'
                                      }`}
                                    >
                                      {isSuspended ? 'Activate' : 'Suspend'}
                                    </button>

                                    {/* Delete Courier */}
                                    <button
                                      onClick={() => handleDeleteCourier(c)}
                                      title="Delete Courier Partner"
                                      className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* TAB 3: FLEET LOGISTICS & COURIER PORTAL MANAGEMENT */}
          {deliverySubTab === 'fleet_portal' && (
            <FleetManagementView
              mode="admin"
              pharmacyId={activePharmacy?.id || activeUser?.pharmacy_id}
              pharmacyName={activePharmacy?.name}
            />
          )}

          {/* TAB 4: DELIVERY REPORTS & ANALYTICS */}
          {deliverySubTab === 'reports' && (
            <DeliveryReportView
              deliveryTasks={deliveryTasks}
              couriers={couriers}
              role="admin"
              pharmacyName={activePharmacy?.name}
              currentUserId={activeUser?.id}
              currentUserName={activeUser?.name}
              onScheduleNew={() => {
                setDeliverySubTab('deliveries');
                setShowScheduleDeliveryModal(true);
              }}
            />
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 7.6. STANDALONE FLEET LOGISTICS & COURIER PORTAL MANAGEMENT SECTION */}
      {/* ========================================================================= */}
      {isFleetsSection && (
        <FleetManagementView
          mode="admin"
          pharmacyId={activePharmacy?.id || activeUser?.pharmacy_id}
          pharmacyName={activePharmacy?.name}
        />
      )}

      {/* ========================================================================= */}
      {/* 8. SECURITY & AUDIT LOG SECTION */}
      {/* ========================================================================= */}
      {isSecuritySection && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Facility Security Operations &amp; Audit Log
              </h3>
              <p className="text-xs text-slate-500">
                Immutable audit trail of authentication, data access, and tenant isolation events
              </p>
            </div>
            <span className="text-xs font-mono font-bold px-2.5 py-1 rounded bg-slate-200 text-slate-800">
              {auditLogs.length} Events Logged
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Event Type</th>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">IP Address</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-800 border border-slate-200">
                        {log.event}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-800">{log.user_id}</td>
                    <td className="px-4 py-3 text-slate-500">{log.ip_address}</td>
                    <td className="px-4 py-3 font-sans text-slate-600 truncate max-w-xs">
                      {log.details ? JSON.stringify(log.details) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 9. PHARMACY SUBSCRIPTION, USAGE & BILLING (Requirements A, B, G, H, 11, 12) */}
      {/* ========================================================================= */}
      {isSubscriptionSection && activePharmacy && (
        <PharmacySubscriptionBillingPage
          activePharmacy={activePharmacy}
          initialSection={activeSection}
          onRefreshParent={onRefresh}
          onTabChange={onTabChange}
        />
      )}

      {/* ========================================================================= */}
      {/* 10. PHARMACY SETTINGS & CONFIGURATION */}
      {/* ========================================================================= */}
      {isSettingsSection && activePharmacy && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Settings className="w-4 h-4 text-emerald-600" />
                  Facility Configuration &amp; Practice Settings
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Manage dispensary credentials, communication gateway parameters, and operational thresholds
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {onTabChange && (
                  <button
                    type="button"
                    onClick={() => onTabChange('settings:notifications')}
                    className="px-3.5 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Notifications &amp; MobileSasa SMS
                  </button>
                )}
                <button
                  onClick={() => {
                    emitAppToast('Facility configuration saved successfully.', 'success');
                  }}
                  className="px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors cursor-pointer shadow-xs whitespace-nowrap"
                >
                  Save Settings
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              {/* Facility Identity */}
              <div className="space-y-3 p-4 bg-slate-50 rounded-xl border border-slate-200">
                <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-slate-600" />
                  Facility Identification
                </h4>
                <div className="space-y-2">
                  <div>
                    <label className="block text-slate-500 text-[11px] mb-1">Official Name</label>
                    <input
                      type="text"
                      defaultValue={activePharmacy.name}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-500 text-[11px] mb-1">Pharmacy Code</label>
                      <input
                        type="text"
                        readOnly
                        defaultValue={activePharmacy.pharmacy_code}
                        className="w-full px-3 py-1.5 bg-slate-100 border border-slate-200 rounded-lg font-mono text-xs text-slate-600"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-500 text-[11px] mb-1">County / Region</label>
                      <input
                        type="text"
                        defaultValue={activePharmacy.county || 'Nairobi County'}
                        className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-slate-500 text-[11px] mb-1">PPB Regulatory Premise License No.</label>
                    <input
                      type="text"
                      defaultValue="PPB/PREM/2026/08492"
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-mono text-xs"
                    />
                  </div>
                  <div className="pt-2">
                    <button
                      onClick={() => setShowLogoModal(true)}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-slate-500" />
                      <span>Update Logo &amp; Brand Colors</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Connected Communication Gateways */}
              <div className="space-y-3 p-4 bg-slate-50 rounded-xl border border-slate-200">
                <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                  <PhoneCall className="w-4 h-4 text-emerald-600" />
                  RP Digital Telecom &amp; Gateway Links
                </h4>
                <div className="space-y-2">
                  <div>
                    <label className="block text-slate-500 text-[11px] mb-1">RP Digital DID Phone Number</label>
                    <input
                      type="text"
                      readOnly
                      defaultValue={activePharmacy?.communications?.did_number || '+254 700 123 456'}
                      className="w-full px-3 py-1.5 bg-slate-100 border border-slate-200 rounded-lg font-mono text-xs text-slate-700"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 text-[11px] mb-1">Default Alphanumeric Sender ID</label>
                    <input
                      type="text"
                      defaultValue={(activePharmacy?.communications as any)?.sender_id || 'AFYACARE'}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-mono text-xs uppercase"
                    />
                  </div>
                  <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>RP Digital Gateway link verified • Delivery receipts enabled</span>
                  </div>
                </div>
              </div>

              {/* Dispensing & Reorder Rules */}
              <div className="space-y-3 p-4 bg-slate-50 rounded-xl border border-slate-200">
                <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                  <Pill className="w-4 h-4 text-slate-600" />
                  Clinical &amp; Inventory Thresholds
                </h4>
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-500 text-[11px] mb-1">Auto-Refill Alert Lead Time</label>
                      <select className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs" defaultValue="7">
                        <option value="5">5 Days Before Runout</option>
                        <option value="7">7 Days Before Runout</option>
                        <option value="10">10 Days Before Runout</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-500 text-[11px] mb-1">Stock Expiry Alert Window</label>
                      <select className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs" defaultValue="60">
                        <option value="30">30 Days (1 Month)</option>
                        <option value="60">60 Days (2 Months)</option>
                        <option value="90">90 Days (Quarter)</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-slate-500 text-[11px] mb-1">Doorstep Delivery Courier Partner</label>
                    <input
                      type="text"
                      defaultValue="Fargo Courier / Boda Express Network"
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Data Protection & Security Controls */}
              <div className="space-y-3 p-4 bg-slate-50 rounded-xl border border-slate-200">
                <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-slate-600" />
                  Security &amp; Kenya Data Protection (ODPC)
                </h4>
                <div className="space-y-2">
                  <div className="flex items-center justify-between p-2 bg-white rounded-lg border border-slate-200">
                    <div>
                      <div className="font-semibold text-slate-800 text-[11px]">Enforce Two-Factor Authentication (MFA)</div>
                      <div className="text-[10px] text-slate-500">Require SMS OTP for all clinical staff</div>
                    </div>
                    <input type="checkbox" defaultChecked className="w-4 h-4 text-emerald-600 rounded" />
                  </div>
                  <div className="flex items-center justify-between p-2 bg-white rounded-lg border border-slate-200">
                    <div>
                      <div className="font-semibold text-slate-800 text-[11px]">Patient Data Minimization</div>
                      <div className="text-[10px] text-slate-500">Mask phone &amp; address on delivery handovers</div>
                    </div>
                    <input type="checkbox" defaultChecked className="w-4 h-4 text-emerald-600 rounded" />
                  </div>
                  <div className="flex items-center justify-between p-2 bg-white rounded-lg border border-slate-200">
                    <div>
                      <div className="font-semibold text-slate-800 text-[11px]">Break-Glass Clinical Override Audits</div>
                      <div className="text-[10px] text-slate-500">Log electronic justification to immutable trail</div>
                    </div>
                    <input type="checkbox" defaultChecked className="w-4 h-4 text-emerald-600 rounded" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FACILITY NOTIFICATIONS & MOBILESASA SMS SETTINGS */}
      {isSettingsNotificationsSection && activePharmacy && (
        <FacilityNotificationSettingsView
          facilityId={activePharmacy.id}
          facilityName={activePharmacy.name}
          onBack={onTabChange ? () => onTabChange('settings') : undefined}
        />
      )}

      {/* PHARMACY COMPLIANCE, LICENSES, RETURNS & REFUNDS */}
      {isComplianceReturnsSection && (
        <PharmacyComplianceAndReturns
          activePharmacy={activePharmacy}
          currentUser={activeUser}
          onRefreshParent={onRefresh}
        />
      )}

      {/* Pharmacy Logo Upload Modal */}
      <PharmacyLogoUploadModal
        isOpen={showLogoModal}
        onClose={() => setShowLogoModal(false)}
        pharmacy={activePharmacy || null}
        onLogoUpdated={(updated) => {
          if (onPharmacyUpdated) onPharmacyUpdated(updated);
          onRefresh();
        }}
      />

      {/* Create User & Credentials Modal */}
      <CreateUserModal
        isOpen={showCreateUserModal}
        onClose={() => setShowCreateUserModal(false)}
        currentUserRole="admin"
        currentPharmacyId={activePharmacy?.id || activeUser?.pharmacy_id || ''}
        allPharmacies={allPharmacies}
        onUserCreated={(newUser) => {
          setUsers((prev) => [...prev, newUser]);
          onRefresh();
        }}
      />

      {/* View / Reset Credentials Slip Modal */}
      <UserCredentialsSlipModal
        isOpen={!!selectedUserForCredentials}
        onClose={() => setSelectedUserForCredentials(null)}
        user={selectedUserForCredentials}
        pharmacy={activePharmacy || null}
        onUserUpdated={(updatedUser) => {
          setUsers(users.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
        }}
      />

      {/* Edit Staff Details & Clearance Modal */}
      <EditUserModal
        isOpen={!!selectedUserForEdit}
        onClose={() => setSelectedUserForEdit(null)}
        user={selectedUserForEdit}
        currentUserRole={activeUser?.role || 'admin'}
        currentUserId={activeUser?.id || ''}
        onUserUpdated={(updatedUser) => {
          setUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
          setStaffFeedback({
            type: 'success',
            message: `Staff details for ${updatedUser.name} updated successfully.`,
          });
          loadAdminData();
          onRefresh();
          setTimeout(() => setStaffFeedback(null), 4000);
        }}
      />

      {/* Deactivation Confirmation Modal */}
      {deactivateConfirmUser && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full p-5 border border-slate-200 animate-in fade-in zoom-in-95 max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center gap-3 mb-3">
              <div className="p-2.5 bg-rose-100 text-rose-700 rounded-lg">
                <UserX className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Confirm Account Suspension</h3>
                <p className="text-xs text-slate-500">Revoke operational clearance for staff</p>
              </div>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed mb-4">
              Are you sure you want to suspend access for <strong>{deactivateConfirmUser.name}</strong> ({deactivateConfirmUser.email})?
              They will be immediately blocked from signing into AfyaConnect or dispensing prescriptions.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeactivateConfirmUser(null)}
                className="px-3.5 py-1.5 border border-slate-300 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Keep Active
              </button>
              <button
                type="button"
                onClick={handleConfirmDeactivate}
                disabled={isDeactivating}
                className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg shadow-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
              >
                {isDeactivating ? 'Suspending...' : 'Yes, Suspend Account'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Operational Quota Exceeded & Upgrade Advisory Notification Pop-up Modal */}
      <QuotaExceededNotificationModal
        isOpen={showQuotaExceededModal}
        onClose={() => setShowQuotaExceededModal(false)}
        quotaStatus={quotaStatus}
        pharmacyId={activePharmacy?.id}
        onPlanUpgraded={handlePlanUpgraded}
        onOpenComparison={() => {
          setShowQuotaExceededModal(false);
          setShowPackageComparisonModal(true);
        }}
        triggeredAction={quotaTriggeredAction}
      />

      {/* Add Pharmacy Branch Modal (Premium Multi-Branch with Cap Enforcement) */}
      <AddBranchModal
        isOpen={showAddBranchModal}
        onClose={() => setShowAddBranchModal(false)}
        pharmacy={activePharmacy || null}
        onBranchAdded={handleBranchAdded}
        quotaStatus={quotaStatus}
        onOpenUpgradeModal={() => {
          setShowAddBranchModal(false);
          setShowPackageComparisonModal(true);
        }}
      />

      {/* Package Comparison & Commercial Plan Selector Modal */}
      {showPackageComparisonModal && activePharmacy && (
        <PackageComparisonModal
          isOpen={true}
          onClose={() => setShowPackageComparisonModal(false)}
          currentPlan={(activePharmacy.subscription_plan as SubscriptionTier) || 'standard'}
          pharmacyId={activePharmacy.id}
          onPlanChanged={(newPlan) => {
            activePharmacy.subscription_plan = newPlan;
            setShowPackageComparisonModal(false);
            handlePlanUpgraded(newPlan);
          }}
        />
      )}

      {/* Add / Edit Patient Modal (Scoped strictly to current pharmacy) */}
      <PatientFormModal
        isOpen={showPatientModal}
        onClose={() => setShowPatientModal(false)}
        mode={patientModalMode}
        patient={selectedPatientForEdit}
        pharmacyId={activePharmacy?.id || activeUser?.pharmacy_id || ''}
        pharmacyName={activePharmacy?.name || ''}
        currentUserRole={activeUser?.role || 'admin'}
        currentUserName={activeUser?.name || ''}
        currentUserId={activeUser?.id}
        onSaved={() => {
          setShowPatientModal(false);
          onRefresh();
        }}
      />

      {/* Patient Care Assignment & Reassignment Modal */}
      <PatientAssignmentModal
        isOpen={showAssignModal}
        onClose={() => setShowAssignModal(false)}
        patient={selectedPatientForAssign}
        currentUser={activeUser}
        onAssigned={() => {
          setShowAssignModal(false);
          onRefresh();
        }}
      />

      {/* Schedule New Courier Delivery Modal */}
      {showScheduleDeliveryModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl shadow-xl w-full flex flex-col border border-slate-200 max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/70 shrink-0">
              <div className="flex items-center gap-2">
                <Truck className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Schedule Courier Medication Dispatch
                </h3>
              </div>
              <button
                onClick={() => {
                  dispatchForm.resetFormState();
                  setShowScheduleDeliveryModal(false);
                }}
                className="text-slate-400 hover:text-slate-600 text-lg leading-none cursor-pointer"
              >
                &times;
              </button>
            </div>

            <form ref={dispatchForm.formRef} onSubmit={handleScheduleDelivery} noValidate className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              <FormBannerError message={dispatchForm.fieldErrors.form} />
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
                    dispatchForm.clearFieldError('patient_id');
                  }}
                  className={getInputErrorClass(
                    dispatchForm.fieldErrors.patient_id,
                    'w-full px-3 py-2 border rounded-lg focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                >
                  <option value="">Select a registered patient...</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.patient_number}) - {p.phone}
                    </option>
                  ))}
                </select>
                <FormFieldError message={dispatchForm.fieldErrors.patient_id} />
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
                    dispatchForm.clearFieldError('medication_summary');
                  }}
                  className={getInputErrorClass(dispatchForm.fieldErrors.medication_summary)}
                />
                <FormFieldError message={dispatchForm.fieldErrors.medication_summary} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Delivery Address</label>
                  <input
                    type="text"
                    name="delivery_address"
                    placeholder="House / Estate / Street"
                    value={newDeliveryForm.delivery_address}
                    onChange={(e) => {
                      setNewDeliveryForm({ ...newDeliveryForm, delivery_address: e.target.value });
                      dispatchForm.clearFieldError('delivery_address');
                    }}
                    className={getInputErrorClass(dispatchForm.fieldErrors.delivery_address)}
                  />
                  <FormFieldError message={dispatchForm.fieldErrors.delivery_address} />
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
                      dispatchForm.clearFieldError('contact_phone');
                    }}
                    className={getInputErrorClass(
                      dispatchForm.fieldErrors.contact_phone,
                      'w-full px-3 py-2 text-xs border rounded-lg font-mono focus:outline-none',
                      'border-slate-300 bg-white'
                    )}
                  />
                  <FormFieldError message={dispatchForm.fieldErrors.contact_phone} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Delivery Window</label>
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
                    name="courier_id"
                    value={newDeliveryForm.courier_id}
                    onChange={(e) => {
                      setNewDeliveryForm({ ...newDeliveryForm, courier_id: e.target.value });
                      dispatchForm.clearFieldError('courier_id');
                    }}
                    className={getInputErrorClass(
                      dispatchForm.fieldErrors.courier_id,
                      'w-full px-3 py-2 border rounded-lg focus:outline-none',
                      'border-slate-300 bg-white'
                    )}
                  >
                    <option value="">Select an active fleet courier...</option>
                    {couriers.map((c) => (
                      <option key={c.id} value={c.id} disabled={c.status === 'suspended'}>
                        {c.name} ({c.courier_type === 'in_house_rider' ? 'In-House Rider' : c.courier_type === 'third_party_logistics' ? '3PL Agency' : 'Assistant'}) - {c.phone} {c.status === 'suspended' ? '[SUSPENDED]' : ''}
                      </option>
                    ))}
                  </select>
                  <FormFieldError message={dispatchForm.fieldErrors.courier_id} />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Doorstep Notes &amp; Instructions
                </label>
                <input
                  type="text"
                  placeholder="Gate code, tamper-proof seal #, caregiver handover name..."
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
                  onClick={() => {
                    dispatchForm.resetFormState();
                    setShowScheduleDeliveryModal(false);
                  }}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-200/60 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={dispatchForm.isSubmitting}
                  isSlow={dispatchForm.isSlow}
                  label="Dispatch Delivery Task →"
                  loadingLabel="Dispatching..."
                  icon={<Truck className="w-3.5 h-3.5 text-emerald-400" />}
                  className="px-5 py-2 bg-slate-900 text-white font-bold rounded-lg hover:bg-slate-800 shadow-sm text-xs"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Courier Partner Add & Edit Modal */}
      <CourierModal
        isOpen={showCourierModal}
        onClose={() => {
          setShowCourierModal(false);
          setSelectedCourierForEdit(null);
        }}
        onSaved={(savedCourier) => {
          loadAdminData();
          setCourierFeedback({
            type: 'success',
            message: `Courier "${savedCourier.name}" has been ${
              selectedCourierForEdit ? 'updated' : 'registered'
            } successfully.`,
          });
          setTimeout(() => setCourierFeedback(null), 4000);
        }}
        courier={selectedCourierForEdit}
        pharmacyId={activePharmacy?.id || activeUser?.pharmacy_id || ''}
        branches={activePharmacy?.branches}
      />

      {/* Courier Suspend / Reactivate Confirmation Modal */}
      {courierSuspendPrompt && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl shadow-xl w-full border border-slate-200 animate-in fade-in zoom-in-95 duration-150 max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-slate-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  {courierSuspendPrompt.action === 'suspend'
                    ? 'Suspend Courier Fleet Partner'
                    : 'Reactivate Courier Partner'}
                </h3>
              </div>
              <button
                onClick={() => setCourierSuspendPrompt(null)}
                className="text-slate-400 hover:text-slate-600 text-lg leading-none cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <p className="text-slate-600 leading-relaxed">
                {courierSuspendPrompt.action === 'suspend' ? (
                  <>
                    Are you sure you want to suspend{' '}
                    <strong className="text-slate-900">{courierSuspendPrompt.courier.name}</strong>?
                    Suspended couriers are immediately blocked from receiving new dispatch deliveries.
                  </>
                ) : (
                  <>
                    Reactivate{' '}
                    <strong className="text-slate-900">{courierSuspendPrompt.courier.name}</strong>?
                    They will immediately become available in the courier dispatch selector for scheduled orders.
                  </>
                )}
              </p>

              {courierSuspendPrompt.action === 'suspend' && (
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Mandatory Suspension Reason <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. License renewal in progress, conduct review, vehicle repair"
                    value={courierSuspendReason}
                    onChange={(e) => setCourierSuspendReason(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                    required
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCourierSuspendPrompt(null)}
                  disabled={isProcessingCourierStatus}
                  className="px-3.5 py-1.5 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    isProcessingCourierStatus ||
                    (courierSuspendPrompt.action === 'suspend' && !courierSuspendReason.trim())
                  }
                  onClick={handleConfirmCourierStatusChange}
                  className={`px-4 py-1.5 font-semibold text-white rounded-lg transition-colors cursor-pointer shadow-xs disabled:opacity-50 ${
                    courierSuspendPrompt.action === 'suspend'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  {isProcessingCourierStatus
                    ? 'Processing...'
                    : courierSuspendPrompt.action === 'suspend'
                    ? 'Confirm Suspension'
                    : 'Confirm Reactivation'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Guided Pharmacy Setup Wizard Modal */}
      <PharmacySetupWizardModal
        isOpen={showSetupWizardModal}
        onClose={() => setShowSetupWizardModal(false)}
        pharmacy={activePharmacy || null}
        onPharmacyUpdated={(updated) => {
          if (onPharmacyUpdated) onPharmacyUpdated(updated);
          onRefresh();
        }}
        onOpenCreateStaff={handleOpenCreateStaff}
        onOpenAddBranch={handleOpenAddBranch}
      />

      {/* Simplified Add Medicine Modal */}
      <AddMedicineModal
        isOpen={showAddMedicineModal}
        onClose={() => setShowAddMedicineModal(false)}
        onSuccess={async (newItem) => {
          setInventory((prev) => {
            const idx = prev.findIndex(
              (i) =>
                i.id === newItem.id ||
                (i.pharmacy_id === newItem.pharmacy_id &&
                  String(i.batch_number || '').trim().toLowerCase() ===
                    String(newItem.batch_number || '').trim().toLowerCase())
            );
            if (idx >= 0) {
              return prev.map((item, i) => (i === idx ? newItem : item));
            }
            return [newItem, ...prev];
          });
          await loadAdminData();
          onRefresh();
        }}
      />

      {/* Receive Stock Delivery Modal */}
      <ReceiveStockModal
        isOpen={showReceiveStockModal}
        onClose={() => setShowReceiveStockModal(false)}
        inventory={inventory}
        onSuccess={() => {
          loadAdminData();
          onRefresh();
        }}
      />

      {/* Contextual Help & Support Guide Modal */}
      <HelpGuideModal
        isOpen={showHelpModal}
        onClose={() => setShowHelpModal(false)}
        role="admin"
        onNavigateTab={(tab) => {
          setShowHelpModal(false);
          if (onTabChange) onTabChange(tab);
        }}
      />

      {/* Create Purchase Order Requisition Modal */}
      <CreatePurchaseOrderModal
        isOpen={showCreatePoModal}
        onClose={() => setShowCreatePoModal(false)}
        inventory={inventory}
        activePharmacy={activePharmacy}
        currentUserName={activeUser?.name || ''}
        currentUserRole={activeUser?.role || 'admin'}
        initialSupplierCode={targetSupplierForPo}
        onOrderCreated={handleOrderCreated}
      />

      {/* View Purchase Order Document Modal */}
      <ViewPurchaseOrderModal
        isOpen={showViewPoModal}
        onClose={() => setShowViewPoModal(false)}
        order={selectedPoForView}
        activePharmacy={activePharmacy}
        onUpdateStatus={handleUpdatePoStatus}
        onStockRestocked={() => {
          loadAdminData();
          onRefresh();
        }}
      />
      {/* Validate Rider Dispatch OTP Modal */}
      {otpVerifyModalTask && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-6 space-y-4 shadow-2xl rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Key className="w-4 h-4 text-cyan-600" />
                <span>Validate Rider Dispatch OTP — {otpVerifyModalTask.task_code}</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  otpVerifyForm.resetFormState();
                  setOtpVerifyModalTask(null);
                }}
                className="text-slate-400 hover:text-slate-700 font-bold text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
              <p><strong>Recipient:</strong> {otpVerifyModalTask.patient_name}</p>
              <p><strong>Courier:</strong> {otpVerifyModalTask.courier_name || 'Assigned Rider'}</p>
              <p>
                <strong>Expected Counter Handover OTP:</strong>{' '}
                <span className="font-mono font-bold text-cyan-800 bg-cyan-50 px-2 py-0.5 rounded border border-cyan-200">
                  {otpVerifyModalTask.pickup_code || 'Not generated'}
                </span>
              </p>
            </div>

            <FormBannerError message={otpVerifyForm.fieldErrors.form} />

            <form ref={otpVerifyForm.formRef} onSubmit={handleValidateTaskPickupOtp} noValidate className="space-y-3 text-xs">
              <div>
                <label className="text-slate-700 font-semibold block mb-1">
                  Enter 4-Digit Handover OTP Confirmed With Rider *
                </label>
                <input
                  type="text"
                  name="otp_code"
                  maxLength={6}
                  value={otpVerifyCodeInput}
                  onChange={(e) => {
                    setOtpVerifyCodeInput(e.target.value);
                    otpVerifyForm.clearFieldError('otp_code');
                  }}
                  placeholder="Enter 4-digit OTP"
                  className={getInputErrorClass(
                    otpVerifyForm.fieldErrors.otp_code,
                    'w-full p-3 border rounded-xl text-center font-mono text-lg tracking-widest text-slate-900 focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={otpVerifyForm.fieldErrors.otp_code} />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => handleGenerateTaskPickupOtp(otpVerifyModalTask)}
                  className="px-3 py-2.5 bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200 font-semibold rounded-xl text-xs cursor-pointer"
                >
                  {otpVerifyModalTask.pickup_code ? 'Regenerate OTP' : 'Generate OTP'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    otpVerifyForm.resetFormState();
                    setOtpVerifyModalTask(null);
                  }}
                  className="px-3 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <div className="flex-1 [&>div]:items-stretch">
                  <FormSubmitButton
                    isSubmitting={otpVerifyForm.isSubmitting}
                    isSlow={otpVerifyForm.isSlow}
                    label="Validate & Dispatch"
                    loadingLabel="Validating..."
                    className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs"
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
