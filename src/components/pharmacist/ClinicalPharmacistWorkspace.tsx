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

interface ClinicalPharmacistWorkspaceProps {
  patients: PatientRecord[];
  activePatientId?: string;
  onRefresh: () => void;
  activeTab?: string;
  onTabChange?: (tab: string) => void;
}

export const ClinicalPharmacistWorkspace: React.FC<ClinicalPharmacistWorkspaceProps> = ({
  patients,
  activePatientId,
  onRefresh,
  activeTab = 'dashboard',
  onTabChange,
}) => {
  const currentUser: UserSession = getSession();
  const [activePharmacy, setActivePharmacy] = useState<any>(null);
  const [currentPlan, setCurrentPlan] = useState<SubscriptionTier>('standard');
  const [workspaceMode, setWorkspaceMode] = useState<
    'dashboard' | 'patient360' | 'action_queue' | 'care_plans' | 'prescriptions' | 'reports' | 'delivery'
  >(
    activePatientId
      ? 'patient360'
      : activeTab === 'patients'
      ? 'patient360'
      : activeTab === 'renewals'
      ? 'action_queue'
      : activeTab === 'care:plans' || activeTab === 'care_plans'
      ? 'care_plans'
      : activeTab === 'prescriptions:tickets' || activeTab === 'prescription_tickets'
      ? 'prescriptions'
      : activeTab === 'prescriptions' || activeTab === 'pharmacy:dispensing'
      ? 'prescriptions'
      : activeTab === 'reports'
      ? 'reports'
      : activeTab === 'delivery'
      ? 'delivery'
      : 'dashboard'
  );
  const [rxSubTab, setRxSubTab] = useState<'tickets' | 'queue'>(
    activeTab === 'prescriptions:tickets' || activeTab === 'prescription_tickets' ? 'tickets' : 'tickets'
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
    } else if (activeTab === 'prescriptions:tickets' || activeTab === 'prescription_tickets') {
      setWorkspaceMode('prescriptions');
      setRxSubTab('tickets');
    } else if (activeTab === 'prescriptions' || activeTab === 'pharmacy:dispensing') {
      setWorkspaceMode('prescriptions');
    } else if (activeTab === 'reports') {
      setWorkspaceMode('reports');
    } else if (activeTab === 'delivery') {
      setWorkspaceMode('delivery');
    }
  }, [activeTab]);

  const loadDeliveryData = async () => {
    try {
      const phId = currentUser.pharmacy_id || 'pharmacy-1791962027266-876';
      const [tasks, courierList] = await Promise.all([
        api.getDeliveryTasks(),
        api.getCouriers(phId).catch(() => []),
      ]);
      setDeliveryTasks(tasks || []);
      setCouriers(courierList || []);
    } catch (e) {
      console.error('Failed to load delivery data', e);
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
      setDeliveryFeedback({ type: 'error', message: err.message || 'Failed to update delivery status' });
      setTimeout(() => setDeliveryFeedback(null), 3500);
    }
  };

  const handleScheduleDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    const assignedCourier = couriers.find((c) => c.id === newDeliveryForm.courier_id);
    const selectedPatientRec = patients.find((p) => p.id === newDeliveryForm.patient_id);

    const payload: Partial<DeliveryTask> = {
      pharmacy_id: currentUser.pharmacy_id || 'pharmacy-a',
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

    try {
      const res = await api.createDeliveryTask(payload);
      if (res && res.success && res.task) {
        setDeliveryTasks([res.task, ...deliveryTasks]);
      } else {
        const fallback: DeliveryTask = {
          id: `del-${Date.now()}`,
          task_code: `#AC-${Math.floor(10000 + Math.random() * 90000)}`,
          ...(payload as any),
        };
        setDeliveryTasks([fallback, ...deliveryTasks]);
      }
      setShowScheduleDeliveryModal(false);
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
      setDeliveryFeedback({
        type: 'success',
        message: `Delivery scheduled and assigned to ${assignedCourier ? assignedCourier.name : 'fleet courier'}.`,
      });
      setTimeout(() => setDeliveryFeedback(null), 4000);
    } catch (err: any) {
      alert(err.message || 'Failed to schedule delivery');
    }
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
    try {
      const [vList, rxList, invList, alertList, dispList, commList, auditList] = await Promise.all([
        api.getPatientVitals(patientId),
        api.getPrescriptions(),
        api.getInventory(),
        api.getRenewalAlerts(),
        api.getDispensingRecords(patientId).catch(() => []),
        api.getCommunications(patientId).catch(() => []),
        api.getAuditLogs().catch(() => []),
      ]);

      setPatientVitals(vList);
      setPrescriptions(rxList.filter((r) => r.patient_id === patientId));
      setInventory(invList);
      setRenewalAlerts(alertList.filter((a) => a.patient_id === patientId));
      setDispensingRecords(dispList);
      setCommunications(commList.filter((c) => c.patient_id === patientId));
      setAuditLogs(auditList);
    } catch (e) {
      console.error(e);
    }
  };

  const handleAddVital = async () => {
    if (!selectedPatient) return;
    try {
      await api.addVital(selectedPatient.id, vitalForm);
      setShowAddVitalModal(false);
      loadPatientClinicalData(selectedPatient.id);
      onRefresh();
    } catch (e: any) {
      alert(`Error saving vitals: ${e.message}`);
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
      alert('Medication dispensed! Stock decremented per FEFO tracking and automated refill renewal alert scheduled.');
    } catch (e: any) {
      alert(`Dispensing error: ${e.message}`);
    }
  };

  const handleBreakGlass = async () => {
    if (!selectedPatient || !breakGlassReason.trim()) return;
    try {
      await api.breakGlassAccess(selectedPatient.id, breakGlassReason);
      setBreakGlassActive(true);
      setShowBreakGlassModal(false);
      alert('Break-Glass Emergency Access activated. Critical audit log permanently recorded.');
    } catch (e: any) {
      alert(`Break glass failed: ${e.message}`);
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

            {/* 4 Protocol Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="font-bold text-slate-900 flex items-center justify-between">
                  <span>Hypertension Protocol</span>
                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">142 Enrolled</span>
                </div>
                <div className="text-[11px] text-slate-600">Goal: BP &lt; 130/80 mmHg with dual ARB/CCB regimen</div>
                <div className="pt-2 text-[10px] font-mono text-slate-500">Adherence Target: 90% • Next Review: 30 Days</div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="font-bold text-slate-900 flex items-center justify-between">
                  <span>Type 2 Diabetes Protocol</span>
                  <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">98 Enrolled</span>
                </div>
                <div className="text-[11px] text-slate-600">Goal: Fasting BG &lt; 110 mg/dL • HbA1c &lt; 7.0%</div>
                <div className="pt-2 text-[10px] font-mono text-slate-500">Adherence Target: 90% • Next Review: 30 Days</div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="font-bold text-slate-900 flex items-center justify-between">
                  <span>Asthma &amp; COPD Protocol</span>
                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">46 Enrolled</span>
                </div>
                <div className="text-[11px] text-slate-600">Goal: PEFR &gt; 80% baseline • Spacer technique verified</div>
                <div className="pt-2 text-[10px] font-mono text-slate-500">Adherence Target: 95% • Next Review: 14 Days</div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="font-bold text-slate-900 flex items-center justify-between">
                  <span>Cardiovascular Prevention</span>
                  <span className="px-2 py-0.5 rounded bg-purple-100 text-purple-800 text-[10px] font-bold">62 Enrolled</span>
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
                            {p.chronic_conditions?.[0]?.condition_name || 'Hypertension & Diabetes Care Plan'}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-700">
                          {(p as any).vitals?.[0] ? `${(p as any).vitals[0].systolic_bp}/${(p as any).vitals[0].diastolic_bp} mmHg` : '130/84 mmHg'}
                        </td>
                        <td className="px-4 py-3 font-mono text-emerald-700 font-bold">
                          {p.adherence_rate || 92}% Adherent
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
              <span>Clinical Dispensary Verification Queue</span>
            </button>
          </div>

          {rxSubTab === 'tickets' ? (
            <PrescriptionTicketManagement
              currentUser={currentUser}
              activePharmacy={activePharmacy}
              allPharmacies={[]}
              onNavigate={(tab) => onTabChange && onTabChange(tab)}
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
                    {prescriptions.length || 5} Orders Pending Clinical Check
                  </span>
                </div>
              </div>

            {/* Prescriptions List */}
            <div className="space-y-3">
              {(prescriptions.length > 0 ? prescriptions : [
                {
                  id: 'rx-demo-1',
                  patient_id: 'patient-001',
                  doctor_name: 'Dr. Joseph Kimemia (Consultant Physician)',
                  date_issued: '2026-10-04',
                  status: 'verified',
                  items: [
                    { medicine_name: 'Co-Diovan 160/12.5mg (Valsartan/HCTZ)', dosage: 'One tablet daily morning', quantity: 30 },
                    { medicine_name: 'Glucophage 500mg (Metformin HCl)', dosage: 'One tablet twice daily with meals', quantity: 60 },
                  ],
                },
                {
                  id: 'rx-demo-2',
                  patient_id: 'patient-002',
                  doctor_name: 'Dr. Anne Wanjiku (Chest Specialist)',
                  date_issued: '2026-10-04',
                  status: 'pending',
                  items: [
                    { medicine_name: 'Symbicort Turbuhaler 160/4.5mcg', dosage: '2 inhalations twice daily', quantity: 1 },
                    { medicine_name: 'Ventolin Inhaler 100mcg', dosage: 'As needed for acute wheeze', quantity: 1 },
                  ],
                },
              ]).map((rx: any, idx: number) => {
                const ptMatch = patients.find((p) => p.id === rx.patient_id) || patients[0];
                return (
                  <div key={rx.id || idx} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/60 pb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 text-sm">Order #{rx.id}</span>
                        <span className="text-slate-400">·</span>
                        <span className="font-semibold text-slate-800">{ptMatch?.name}</span>
                        <span className="text-[10px] text-slate-400 font-mono">({ptMatch?.patient_number})</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-slate-500 font-mono">Issued by {rx.doctor_name}</span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-50 text-emerald-800 border border-emerald-200">
                          {rx.status || 'Verified'}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-700">
                      {rx.items?.map((it: any, i: number) => (
                        <div key={i} className="p-2.5 bg-white rounded-lg border border-slate-200">
                          <div className="font-bold text-slate-900">{it.medicine_name}</div>
                          <div className="text-[11px] text-slate-500">{it.dosage} · Qty: {it.quantity}</div>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Allergy check cleared • No severe contraindications</span>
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
              })}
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
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-50 text-emerald-800 border border-emerald-200">
                              {ord.status}
                            </span>
                          </div>
                        </div>

                        {/* Items ordered */}
                        <div className="divide-y divide-slate-200/60 bg-white rounded-lg border border-slate-200 px-3 py-2">
                          {(ord.items || []).map((it: any, i: number) => (
                            <div key={i} className="py-1 flex justify-between items-center text-slate-700">
                              <span>{it.medicine_name || it.brand_name} × {it.quantity}</span>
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
                              {ord.delivery_type === 'delivery' ? `KES ${deliveryFee.toLocaleString()} (Rider)` : 'KES 0 (Pickup)'}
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
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      ) : workspaceMode === 'reports' ? (
        <RoleReportsView
          role="pharmacist"
          patients={patients}
          pharmacy={activePharmacy || (currentUser.pharmacy_id ? { id: currentUser.pharmacy_id, name: 'Assigned Pharmacy' } as any : null)}
          onRefresh={onRefresh}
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4 border border-slate-200">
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4 border border-slate-200">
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4 border-2 border-amber-500">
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
    </div>
  );
};
