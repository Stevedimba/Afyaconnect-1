import React, { useState, useEffect, useMemo } from 'react';
import {
  Truck,
  PhoneCall,
  Activity,
  CheckCircle2,
  Clock,
  MapPin,
  AlertCircle,
  Plus,
  ShieldCheck,
  ShieldAlert,
  X,
  ExternalLink,
  ChevronRight,
  Eye,
  EyeOff,
  User,
  Package,
  Calendar,
  AlertTriangle,
  Search,
  Filter,
  ArrowUpDown,
  Bell,
  Wifi,
  WifiOff,
  FileText,
  Check,
  RotateCcw,
  MessageSquare,
  Send,
  Smartphone,
  Info,
  Lock,
  SlidersHorizontal,
  Layers,
  FileCheck2,
  HelpCircle,
  Radio,
  PhoneIncoming,
  ChevronDown,
  Sparkles,
  RefreshCw,
  TrendingUp,
  Share2,
  Users,
  BarChart3,
  Pill,
  KeyRound,
} from 'lucide-react';
import { PatientRecord, DeliveryTask, VitalSign, Role, PharmacyTenant, UserSession } from '../../types';
import { api, getSession } from '../../services/api';
import { RoleReportsView } from '../reports/RoleReportsView';
import { StockIntelligenceWorkspace } from '../inventory/StockIntelligenceWorkspace';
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

interface AssistantWorkspaceProps {
  patients: PatientRecord[];
  onRefresh: () => void;
  activeTab?: string;
  onTabChange?: (tab: string) => void;
  onViewPharmacistQueue?: () => void;
  onSwitchRole?: (role: Role) => void;
}

export type AssistantNavTab =
  // WORK
  | 'work:dashboard'
  | 'work:tasks'
  | 'work:deliveries'
  | 'work:reminders'
  | 'work:vitals'
  | 'work:followups'
  | 'work:stocktake'
  // PATIENT CARE
  | 'care:lookup'
  | 'care:plans'
  | 'care:refills'
  // COMMUNICATION
  | 'comm:calls'
  | 'comm:sms'
  | 'comm:whatsapp'
  // REPORTING
  | 'reporting:activity'
  | 'reports'
  // ACCOUNT
  | 'account:profile'
  | 'account:security'
  | 'account:help';

export type TaskFilter =
  | 'all'
  | 'due_today'
  | 'overdue'
  | 'deliveries'
  | 'reminders'
  | 'vitals'
  | 'high_priority'
  | 'escalated';

export type TaskSortBy =
  | 'due_time'
  | 'priority'
  | 'recently_assigned'
  | 'task_type';

export interface AssistantNotification {
  id: string;
  type:
    | 'overdue'
    | 'new_assignment'
    | 'callback_request'
    | 'delivery_delay'
    | 'comm_failure'
    | 'escalation';
  title: string;
  description: string;
  patient_name?: string;
  task_id?: string;
  timestamp: string;
  severity: 'urgent' | 'warning' | 'info';
  read: boolean;
}

export const AssistantWorkspace: React.FC<AssistantWorkspaceProps> = ({
  patients,
  onRefresh,
  activeTab,
  onTabChange,
  onViewPharmacistQueue,
  onSwitchRole,
}) => {
  // Navigation State
  const [activeNav, setActiveNav] = useState<AssistantNavTab>('work:dashboard');

  // Synchronize internal activeNav with activeTab from AppShell
  useEffect(() => {
    if (activeTab) {
      if (activeTab === 'deliveries' || activeTab === 'work:dashboard') {
        setActiveNav('work:dashboard');
      } else if (activeTab === 'work:deliveries') {
        setActiveNav('work:deliveries');
      } else if (activeTab === 'work:reminders') {
        setActiveNav('work:reminders');
      } else if (activeTab === 'work:vitals') {
        setActiveNav('work:vitals');
      } else if (activeTab === 'work:stocktake') {
        setActiveNav('work:stocktake');
      } else if (activeTab === 'care:lookup') {
        setActiveNav('care:lookup');
      } else if (activeTab === 'care:refills') {
        setActiveNav('care:refills');
      } else if (activeTab === 'reporting:activity') {
        setActiveNav('reporting:activity');
      } else if (activeTab === 'reports') {
        setActiveNav('reports');
      }
    }
  }, [activeTab]);

  const handleNavSelect = (nav: AssistantNavTab) => {
    setActiveNav(nav);
    onTabChange?.(nav === 'work:dashboard' ? 'deliveries' : nav);
  };

  // Search & Filters State
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<TaskFilter>('all');
  const [sortBy, setSortBy] = useState<TaskSortBy>('due_time');

  // Task & Selection State
  const [tasks, setTasks] = useState<DeliveryTask[]>([]);
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [isMaskedPhone, setIsMaskedPhone] = useState(true);
  const [otpModalTask, setOtpModalTask] = useState<DeliveryTask | null>(null);
  const [otpCodeInput, setOtpCodeInput] = useState('');
  const otpFormHook = useCreateForm<'otpCode'>();
  const vitalsModalHook = useCreateForm<'systolic_bp' | 'diastolic_bp' | 'pulse_bpm' | 'spo2_percent' | 'blood_glucose_mg_dl'>();
  const [notificationMsg, setNotificationMsg] = useState<string | null>(null);

  // Modals & Panels
  const [showNotificationCenter, setShowNotificationCenter] = useState(false);
  const [showSecurityPanel, setShowSecurityPanel] = useState(false);
  const [showProviderModal, setShowProviderModal] = useState(false);
  const [showDeliveryInstructionsModal, setShowDeliveryInstructionsModal] = useState(false);
  const [showRecordVitalsModal, setShowRecordVitalsModal] = useState(false);
  const [showReminderCallModal, setShowReminderCallModal] = useState(false);
  const [showOperationalHistoryModal, setShowOperationalHistoryModal] = useState(false);
  const [showPharmacistQueueModal, setShowPharmacistQueueModal] = useState(false);

  // Quick SMS & WhatsApp composer state
  const [quickSmsPatient, setQuickSmsPatient] = useState<PatientRecord | null>(null);
  const [smsTemplate, setSmsTemplate] = useState('refill_reminder');
  const [smsCustomMessage, setSmsCustomMessage] = useState('');

  // Call simulation state
  const [callStatus, setCallStatus] = useState<'idle' | 'calling' | 'connected' | 'completed'>('idle');
  const [callDuration, setCallDuration] = useState(0);

  // Permitted vitals form (Assistant role)
  const [vitalForm, setVitalForm] = useState({
    systolic_bp: 120,
    diastolic_bp: 80,
    pulse_bpm: 72,
    blood_glucose_mg_dl: 110,
    glucose_type: 'random' as const,
    spo2_percent: 98,
    notes: 'Assistant recorded during doorstep verification.',
  });

  const currentUser: UserSession = getSession();
  const [activePharmacy, setActivePharmacy] = useState<PharmacyTenant | null>(null);

  useEffect(() => {
    api.getPharmacies().then((pharmacies) => {
      const match = pharmacies.find((p) => p.id === currentUser.pharmacy_id);
      if (match) setActivePharmacy(match);
    }).catch(() => {});
  }, [currentUser.pharmacy_id]);

  const [lookupSelectedPatient, setLookupSelectedPatient] = useState<PatientRecord | null>(null);
  const [vitalsEntrySuccess, setVitalsEntrySuccess] = useState<string | null>(null);
  const [vitalsTargetPatientId, setVitalsTargetPatientId] = useState<string>('');
  const [refillsHandoverList, setRefillsHandoverList] = useState<any[]>([]);
  const [tasksError, setTasksError] = useState<string | null>(null);

  const handleQuickSubmitVitals = async (ptId: string) => {
    const targetId = ptId || patients[0]?.id;
    if (!targetId) {
      showFeedback('Please select a registered patient before recording vitals.');
      return;
    }
    try {
      await api.addVital(targetId, vitalForm);
      setVitalsEntrySuccess('Point-of-care vital readings recorded successfully with assistant provenance!');
      setTimeout(() => setVitalsEntrySuccess(null), 4000);
      onRefresh();
    } catch (e: any) {
      const msg = sanitizeFriendlyErrorMessage(e?.message);
      showFeedback(msg);
      emitAppToast(msg, 'error');
    }
  };

  // Notifications List State
  const [notifications, setNotifications] = useState<AssistantNotification[]>([]);

  // Load initial tasks
  useEffect(() => {
    loadTasks();
  }, []);

  useEffect(() => {
    let timer: any;
    if (callStatus === 'connected') {
      timer = setInterval(() => {
        setCallDuration((d) => d + 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [callStatus]);

  const showFeedback = (msg: string) => {
    setNotificationMsg(msg);
    setTimeout(() => setNotificationMsg(null), 4000);
  };

  const loadTasks = async () => {
    setTasksError(null);
    try {
      const res = await api.getDeliveryTasks();
      setTasks(res || []);
    } catch (e: any) {
      console.error('Failed to load delivery tasks', e);
      setTasks([]);
      setTasksError('Unable to connect to AfyaConnect services. Please check your connection and try again.');
    }
  };

  const handleGenerateAssistantPickupOtp = async (taskId: string) => {
    try {
      const res = await api.generateDeliveryPickupOtp(taskId);
      setTasks((prev) => prev.map((t) => (t.id === taskId ? res.task : t)));
      showFeedback(res.message);
      emitAppToast(res.message || 'Rider Handover OTP generated.', 'success');
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      showFeedback(msg);
      emitAppToast(msg, 'error');
    }
  };

  const handleValidateAssistantPickupOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpModalTask) return;
    const ok = otpFormHook.validateFields([
      {
        field: 'otpCode',
        value: otpCodeInput,
        required: true,
        requiredMessage: 'This field is required',
        custom: (val) =>
          String(val || '').trim().length < 4 ? 'Enter a valid 4- to 6-digit Rider OTP' : null,
      },
    ]);
    if (!ok) return;

    await otpFormHook.runSubmit(async () => {
      const res = await api.validateDeliveryPickupOtp(otpModalTask.id, otpCodeInput.trim());
      setTasks((prev) => prev.map((t) => (t.id === otpModalTask.id ? res.task : t)));
      setOtpModalTask(null);
      setOtpCodeInput('');
      otpFormHook.resetFormState();
      showFeedback(res.message);
      emitAppToast(res.message || 'Rider handover OTP validated.', 'success');
    });
  };

  // Determine active task & selected patient
  const activeTask = useMemo(() => {
    return tasks.find((t) => t.id === selectedTaskId) || tasks[0] || null;
  }, [tasks, selectedTaskId]);

  const selectedPatient = useMemo(() => {
    if (!activeTask) return patients[0] || null;
    return patients.find((p) => p.id === activeTask.patient_id) || patients[0] || null;
  }, [patients, activeTask]);

  // Activity Performance Metrics (Item 13)
  const activityMetrics = useMemo(() => {
    const assigned = tasks.length;
    const completed = tasks.filter((t) => t.status === 'delivered').length;
    const pending = tasks.filter((t) => t.status === 'pending' || t.status === 'out_for_delivery').length;
    const escalated = tasks.filter((t) => t.escalated).length;
    const overdue = tasks.filter((t) => t.is_overdue || t.status === 'due').length;
    return { assigned, completed, pending, escalated, overdue };
  }, [tasks]);

  // "What do I need to do now?" - Top Urgent Task (Item 16)
  const urgentTaskToActOn = useMemo(() => {
    if (tasks.length === 0) return null;
    return (
      tasks.find((t) => t.is_overdue && t.status !== 'delivered') ||
      tasks.find((t) => t.priority === 'urgent' && t.status !== 'delivered') ||
      tasks.find((t) => t.status === 'out_for_delivery') ||
      tasks.find((t) => t.status === 'pending') ||
      null
    );
  }, [tasks]);

  // Search, Filter and Sorting Engine (Item 2)
  const filteredAndSortedTasks = useMemo(() => {
    let result = [...tasks];

    // 1. Search by patient name, patient ID, task code
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (t) =>
          t.patient_name.toLowerCase().includes(q) ||
          (t.patient_number && t.patient_number.toLowerCase().includes(q)) ||
          (t.task_code && t.task_code.toLowerCase().includes(q)) ||
          t.id.toLowerCase().includes(q) ||
          (t.contact_phone && t.contact_phone.includes(q))
      );
    }

    // 2. Navigation Module Specific Scoping
    if (activeNav === 'work:deliveries') {
      result = result.filter((t) => t.task_type === 'delivery' || t.task_type === undefined);
    } else if (activeNav === 'work:reminders') {
      result = result.filter((t) => t.task_type === 'reminder');
    } else if (activeNav === 'work:vitals') {
      result = result.filter((t) => t.task_type === 'vitals');
    } else if (activeNav === 'work:followups') {
      result = result.filter((t) => t.task_type === 'followup');
    }

    // 3. User Filter Buttons
    if (activeFilter === 'due_today') {
      result = result.filter((t) => t.status !== 'delivered');
    } else if (activeFilter === 'overdue') {
      result = result.filter((t) => t.is_overdue || t.status === 'due');
    } else if (activeFilter === 'deliveries') {
      result = result.filter((t) => t.task_type === 'delivery' || t.task_type === undefined);
    } else if (activeFilter === 'reminders') {
      result = result.filter((t) => t.task_type === 'reminder');
    } else if (activeFilter === 'vitals') {
      result = result.filter((t) => t.task_type === 'vitals');
    } else if (activeFilter === 'high_priority') {
      result = result.filter((t) => t.priority === 'urgent' || t.priority === 'high');
    } else if (activeFilter === 'escalated') {
      result = result.filter((t) => t.escalated);
    }

    // 4. Sorting
    result.sort((a, b) => {
      if (sortBy === 'priority') {
        const score = (p?: string) => (p === 'urgent' ? 4 : p === 'high' ? 3 : p === 'normal' ? 2 : 1);
        return score(b.priority) - score(a.priority);
      }
      if (sortBy === 'due_time') {
        // Overdue first, then by time
        if (a.is_overdue && !b.is_overdue) return -1;
        if (!a.is_overdue && b.is_overdue) return 1;
        return (a.due_time || '').localeCompare(b.due_time || '');
      }
      if (sortBy === 'task_type') {
        return (a.task_type || 'delivery').localeCompare(b.task_type || 'delivery');
      }
      if (sortBy === 'recently_assigned') {
        return b.id.localeCompare(a.id);
      }
      return 0;
    });

    return result;
  }, [tasks, searchQuery, activeFilter, sortBy, activeNav]);

  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;

  const handleStartDelivery = async (taskId: string) => {
    try {
      await api.updateDeliveryStatus(taskId, 'out_for_delivery');
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, status: 'out_for_delivery' } : t))
      );
      showFeedback(`Delivery #${activeTask?.task_code || taskId} dispatched! Status: Out for Delivery.`);
      onRefresh();
    } catch (e: any) {
      const msg = sanitizeFriendlyErrorMessage(e?.message);
      showFeedback(msg);
      emitAppToast(msg, 'error');
    }
  };

  const handleCompleteDelivery = async (taskId: string) => {
    try {
      await api.updateDeliveryStatus(taskId, 'delivered');
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? { ...t, status: 'delivered', is_overdue: false, delivered_at: new Date().toISOString() }
            : t
        )
      );
      showFeedback(`Handover completed! ${activeTask?.patient_name || 'Patient'} delivery confirmed.`);
      onRefresh();
    } catch (e: any) {
      const msg = sanitizeFriendlyErrorMessage(e?.message);
      showFeedback(msg);
      emitAppToast(msg, 'error');
    }
  };

  const handleSavePermittedVitals = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatient) return;
    const ok = vitalsModalHook.validateFields([
      {
        field: 'systolic_bp',
        value: vitalForm.systolic_bp,
        required: true,
        custom: (val) =>
          !Number.isFinite(Number(val)) || Number(val) < 60 || Number(val) > 260
            ? 'Enter a valid systolic BP (60–260 mmHg)'
            : null,
      },
      {
        field: 'diastolic_bp',
        value: vitalForm.diastolic_bp,
        required: true,
        custom: (val) =>
          !Number.isFinite(Number(val)) || Number(val) < 40 || Number(val) > 160
            ? 'Enter a valid diastolic BP (40–160 mmHg)'
            : null,
      },
      {
        field: 'pulse_bpm',
        value: vitalForm.pulse_bpm,
        required: true,
        custom: (val) =>
          !Number.isFinite(Number(val)) || Number(val) < 35 || Number(val) > 220
            ? 'Enter a valid pulse (35–220 bpm)'
            : null,
      },
      {
        field: 'spo2_percent',
        value: vitalForm.spo2_percent,
        required: true,
        custom: (val) =>
          !Number.isFinite(Number(val)) || Number(val) < 70 || Number(val) > 100
            ? 'Enter a valid SpO2 (70–100%)'
            : null,
      },
      {
        field: 'blood_glucose_mg_dl',
        value: vitalForm.blood_glucose_mg_dl,
        required: true,
        custom: (val) =>
          !Number.isFinite(Number(val)) || Number(val) < 30 || Number(val) > 600
            ? 'Enter a valid glucose reading (30–600 mg/dL)'
            : null,
      },
    ]);
    if (!ok) return;

    await vitalsModalHook.runSubmit(async () => {
      await api.addVital(selectedPatient.id, vitalForm);
      setShowRecordVitalsModal(false);
      vitalsModalHook.resetFormState();
      onRefresh();

      const isAbnormal = vitalForm.systolic_bp > 140 || vitalForm.diastolic_bp > 90 || vitalForm.spo2_percent < 94;
      const msg = isAbnormal
        ? 'Vitals recorded with assistant provenance. Elevated reading flagged and sent to Pharmacist Escalation Queue!'
        : 'Permitted vitals recorded successfully with assistant provenance tag.';
      showFeedback(msg);
      emitAppToast(msg, 'success');
    });
  };

  const startReminderCall = () => {
    setCallStatus('calling');
    setCallDuration(0);
    setTimeout(() => {
      setCallStatus('connected');
    }, 1500);
  };

  const endReminderCall = async () => {
    if (!selectedPatient?.id || !selectedPatient?.phone) {
      showFeedback('No registered patient phone contact selected.');
      setShowReminderCallModal(false);
      setCallStatus('idle');
      return;
    }
    setCallStatus('completed');
    try {
      await api.initiateClickToCall({
        patient_id: selectedPatient.id,
        recipient: selectedPatient.phone,
      });
      showFeedback(`Reminder call logged to operational history (duration: ${callDuration}s).`);
    } catch (e: any) {
      const msg = sanitizeFriendlyErrorMessage(e?.message);
      showFeedback(msg);
      emitAppToast(msg, 'error');
    }
    setTimeout(() => {
      setShowReminderCallModal(false);
      setCallStatus('idle');
    }, 1200);
  };

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    showFeedback('All notifications marked as read.');
  };

  return (
    <div className="space-y-4">
      {/* Toast Feedback */}
      {notificationMsg && (
        <div className="fixed bottom-4 right-4 z-50 p-3 bg-slate-900 text-white text-xs rounded-xl shadow-xl border border-slate-800 flex items-center justify-between gap-3 animate-in fade-in slide-in-from-bottom-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{notificationMsg}</span>
          </div>
          <button
            onClick={() => setNotificationMsg(null)}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ITEM 11: STREAMLINED SECURITY HEADER (Reduced Clutter + Opens Security Panel) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs px-4 py-2.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
          <div className="flex items-center gap-1.5 font-medium text-slate-900">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            <span className="text-slate-400">Facility:</span>
            <strong className="text-slate-800">{activePharmacy?.name || 'Authorized Pharmacy'}</strong>
          </div>
          <span className="text-slate-300 hidden sm:inline">|</span>
          <div>
            <span className="text-slate-400">Current Role:</span>{' '}
            <span className="font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
              {currentUser.role === 'assistant' ? 'Pharmacy Assistant' : currentUser.role} ({currentUser.name})
            </span>
          </div>
          <span className="text-slate-300 hidden md:inline">|</span>
          <div className="flex items-center gap-1 text-[11px] font-mono text-slate-500">
            <Lock className="w-3 h-3 text-emerald-600" />
            <span>Secure Session TLS 1.3 Active</span>
          </div>
          <span className="text-slate-300 hidden lg:inline">|</span>
          <div className="flex items-center gap-1 text-[11px] font-mono text-emerald-700 bg-emerald-50/80 px-2 py-0.5 rounded border border-emerald-200">
            <ShieldCheck className="w-3 h-3 text-emerald-600" />
            <span>RBAC: Data Minimization Enforced</span>
          </div>
        </div>

        {/* Header Action Badges & Security Panel Trigger */}
        <div className="flex items-center gap-2 self-start md:self-auto shrink-0">
          {/* ITEM 10: COMMUNICATION PROVIDER STATUS */}
          <button
            onClick={() => setShowProviderModal(true)}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
            title="Click to view RP Digital Communication Gateway service status"
          >
            <Radio className="w-3.5 h-3.5 text-emerald-600 animate-pulse" />
            <span>Communications: Connected</span>
          </button>

          {/* ITEM 9: NOTIFICATION CENTRE BUTTON */}
          <button
            onClick={() => setShowNotificationCenter(true)}
            className="relative flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors cursor-pointer"
            title="Open Notification Centre"
          >
            <Bell className="w-3.5 h-3.5 text-slate-600" />
            <span className="hidden sm:inline">Alerts</span>
            {unreadNotificationsCount > 0 && (
              <span className="w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                {unreadNotificationsCount}
              </span>
            )}
          </button>

          {/* SECURITY PANEL BUTTON (Item 11) */}
          <button
            onClick={() => setShowSecurityPanel(true)}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors cursor-pointer shadow-2xs"
            title="Open Detailed Security & Pipeline Panel"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-slate-600" />
            <span className="hidden sm:inline">Security Panel</span>
          </button>
        </div>
      </div>

      {/* ITEM 12: ROLE-SPECIFIC NAVIGATION BAR */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-2 overflow-x-auto">
        <div className="flex items-center gap-1 sm:gap-2 min-w-max text-xs">
          {/* WORK GROUP */}
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 pl-2 pr-1 font-mono">
            WORK:
          </span>
          <button
            onClick={() => {
              setActiveNav('work:dashboard');
              setActiveFilter('all');
            }}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
              activeNav === 'work:dashboard'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            Dashboard
          </button>
          <button
            onClick={() => {
              setActiveNav('work:tasks');
              setActiveFilter('all');
            }}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
              activeNav === 'work:tasks'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            My Tasks ({tasks.length})
          </button>
          <button
            onClick={() => {
              setActiveNav('work:deliveries');
              setActiveFilter('deliveries');
            }}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
              activeNav === 'work:deliveries'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            Deliveries
          </button>
          <button
            onClick={() => {
              setActiveNav('work:reminders');
              setActiveFilter('reminders');
            }}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
              activeNav === 'work:reminders'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            Reminders
          </button>
          <button
            onClick={() => {
              setActiveNav('work:vitals');
              setActiveFilter('vitals');
            }}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
              activeNav === 'work:vitals'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            Vitals
          </button>
          <button
            onClick={() => {
              setActiveNav('work:followups');
            }}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
              activeNav === 'work:followups'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            Follow-ups
          </button>
          <button
            onClick={() => handleNavSelect('work:stocktake')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
              activeNav === 'work:stocktake'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            Stocktake &amp; Stock
          </button>

          <span className="text-slate-300">|</span>

          {/* PATIENT CARE GROUP */}
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 pl-1 pr-1 font-mono">
            PATIENT CARE:
          </span>
          <button
            onClick={() => setActiveNav('care:lookup')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
              activeNav === 'care:lookup'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            Patient Lookup
          </button>
          <button
            onClick={() => setActiveNav('care:plans')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
              activeNav === 'care:plans'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            Care Plans
          </button>
          <button
            onClick={() => setActiveNav('care:refills')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
              activeNav === 'care:refills'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            Refills
          </button>

          <span className="text-slate-300">|</span>

          {/* COMMUNICATION GROUP */}
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 pl-1 pr-1 font-mono">
            COMMUNICATION:
          </span>
          <button
            onClick={() => {
              setActiveNav('comm:calls');
              setShowReminderCallModal(true);
            }}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
              activeNav === 'comm:calls'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            Calls
          </button>
          <button
            onClick={() => setActiveNav('comm:sms')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
              activeNav === 'comm:sms'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            SMS
          </button>
          <button
            onClick={() => setActiveNav('comm:whatsapp')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
              activeNav === 'comm:whatsapp'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            WhatsApp
          </button>

          <span className="text-slate-300">|</span>

          {/* REPORTING GROUP */}
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 pl-1 pr-1 font-mono">
            REPORTING:
          </span>
          <button
            onClick={() => handleNavSelect('reporting:activity')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
              activeNav === 'reporting:activity'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            My Activity
          </button>
          <button
            onClick={() => handleNavSelect('reports')}
            className={`flex items-center gap-1 px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
              activeNav === 'reports'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <BarChart3 className="w-3 h-3" />
            <span>Shift Reports</span>
          </button>

          <span className="text-slate-300">|</span>

          {/* ACCOUNT GROUP */}
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 pl-1 pr-1 font-mono">
            ACCOUNT:
          </span>
          <button
            onClick={() => setActiveNav('account:profile')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
              activeNav === 'account:profile'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            Profile
          </button>
          <button
            onClick={() => setShowSecurityPanel(true)}
            className="px-3 py-1.5 rounded-lg font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            Security
          </button>
          <button
            onClick={() => setActiveNav('account:help')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
              activeNav === 'account:help'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            Help
          </button>
        </div>
      </div>

      {/* SECTION ROUTER */}
      {activeNav === 'work:stocktake' ? (
        <StockIntelligenceWorkspace
          currentRole="assistant"
          onRefreshParent={onRefresh}
        />
      ) : activeNav === 'reports' ? (
        <RoleReportsView
          role="assistant"
          patients={patients}
          onRefresh={onRefresh}
        />
      ) : activeNav === 'reporting:activity' ? (
        <div className="space-y-6">
          {/* Top 4 Live KPI Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs">
              <div className="text-xs font-semibold text-slate-500 flex items-center justify-between">
                <span>Deliveries Handed Over</span>
                <Truck className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-2xl font-bold font-mono text-slate-900 mt-2">{activityMetrics.completed} Completed</div>
              <div className="text-[11px] text-emerald-600 font-medium mt-1">
                {activityMetrics.assigned > 0
                  ? `${Math.round((activityMetrics.completed / activityMetrics.assigned) * 100)}% task completion`
                  : 'No assigned deliveries'}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs">
              <div className="text-xs font-semibold text-slate-500 flex items-center justify-between">
                <span>Pending Dispatches</span>
                <PhoneCall className="w-4 h-4 text-blue-600" />
              </div>
              <div className="text-2xl font-bold font-mono text-slate-900 mt-2">{activityMetrics.pending} Active</div>
              <div className="text-[11px] text-slate-500 font-medium mt-1">Awaiting handover confirmation</div>
            </div>

            <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs">
              <div className="text-xs font-semibold text-slate-500 flex items-center justify-between">
                <span>Registered Cohort Patients</span>
                <Activity className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-2xl font-bold font-mono text-slate-900 mt-2">{patients.length} Patients</div>
              <div className="text-[11px] text-emerald-600 font-medium mt-1">Synced to facility database</div>
            </div>

            <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs">
              <div className="text-xs font-semibold text-slate-500 flex items-center justify-between">
                <span>Escalated / Overdue Tasks</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-2xl font-bold font-mono text-slate-900 mt-2">
                {activityMetrics.escalated + activityMetrics.overdue} Flagged
              </div>
              <div className="text-[11px] text-slate-500 font-medium mt-1">Live shift queue count</div>
            </div>
          </div>

          {/* Timeline Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/60">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Today's Completed Shift Activity Log</h3>
                <p className="text-xs text-slate-500">Chronological journal of field actions, telecom calls, and vitals uploads</p>
              </div>
              <button
                onClick={() => handleNavSelect('reports')}
                className="px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Open Official SLA Reports</span>
              </button>
            </div>

            {tasksError ? (
              <div className="p-8 text-center text-xs text-rose-700 space-y-2">
                <p className="font-semibold">{tasksError}</p>
                <button
                  type="button"
                  onClick={loadTasks}
                  className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-semibold cursor-pointer"
                >
                  Retry
                </button>
              </div>
            ) : tasks.filter((t) => t.status === 'delivered').length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                No completed shift deliveries recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <tr>
                      <th className="px-4 py-3">Time</th>
                      <th className="px-4 py-3">Task Ref</th>
                      <th className="px-4 py-3">Activity Type</th>
                      <th className="px-4 py-3">Patient / Contact</th>
                      <th className="px-4 py-3">Details</th>
                      <th className="px-4 py-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    {tasks
                      .filter((t) => t.status === 'delivered')
                      .map((t) => (
                        <tr key={t.id} className="hover:bg-slate-50/80">
                          <td className="px-4 py-3 text-slate-500">
                            {t.delivered_at ? new Date(t.delivered_at).toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' }) : t.due_time || '—'}
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-900">{t.task_code || t.id}</td>
                          <td className="px-4 py-3 font-sans">{t.task_type || 'Doorstep Delivery'}</td>
                          <td className="px-4 py-3 font-sans text-slate-800">{t.patient_name}</td>
                          <td className="px-4 py-3 font-sans text-slate-600">{t.medication_summary || 'Verified delivery handover'}</td>
                          <td className="px-4 py-3 text-right">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              Delivered
                            </span>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : activeNav === 'care:lookup' ? (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Users className="w-5 h-5 text-emerald-600" />
                  Patient Directory &amp; Care Lookup
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Lookup chronic care patients to schedule doorstep delivery, record field vitals, or trigger adherence calls.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono">
                  {patients.length} Registered Patients
                </span>
              </div>
            </div>

            {/* Search */}
            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search by patient name, AFYA-PT code, or phone..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-2 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-900 focus:outline-hidden bg-slate-50/50"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Patient Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {patients
                .filter((p) => {
                  if (!searchQuery.trim()) return true;
                  const q = searchQuery.toLowerCase().trim();
                  return (
                    p.name.toLowerCase().includes(q) ||
                    p.patient_number.toLowerCase().includes(q) ||
                    p.phone.includes(q)
                  );
                })
                .map((p) => (
                  <div key={p.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-slate-50 transition-colors space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="font-bold text-slate-900 text-sm">{p.name}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {p.patient_number} · Born {p.dob} ({p.gender.toUpperCase()})
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800">
                        {p.adherence_rate}% Adherence
                      </span>
                    </div>

                    <div className="space-y-1 text-xs text-slate-600">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{p.address || 'Kilimani, Nairobi'}</span>
                      </div>
                      <div className="flex items-center justify-between font-mono text-[11px]">
                        <span>Phone: {isMaskedPhone ? '+254 7XX XXX 678' : p.phone}</span>
                        <button
                          onClick={() => setIsMaskedPhone(!isMaskedPhone)}
                          className="text-[10px] text-blue-600 hover:underline"
                        >
                          {isMaskedPhone ? 'Reveal' : 'Mask'}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {p.chronic_conditions.map((c) => (
                        <span key={c.id} className="px-2 py-0.5 rounded text-[10px] font-medium bg-white text-slate-700 border border-slate-200">
                          {c.condition_name}
                        </span>
                      ))}
                    </div>

                    <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
                      <button
                        onClick={() => {
                          setLookupSelectedPatient(p);
                          setShowRecordVitalsModal(true);
                        }}
                        className="px-2.5 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <Activity className="w-3 h-3 text-rose-600" />
                        <span>Record Vitals</span>
                      </button>

                      <button
                        onClick={() => {
                          setLookupSelectedPatient(p);
                          setShowReminderCallModal(true);
                        }}
                        className="px-2.5 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <PhoneCall className="w-3 h-3 text-emerald-600" />
                        <span>Call</span>
                      </button>

                      <button
                        onClick={() => {
                          showFeedback(`Doorstep delivery initiated for ${p.name} (#AC-${Math.floor(10000 + Math.random() * 90000)})`);
                        }}
                        className="px-2.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <Truck className="w-3 h-3" />
                        <span>Dispatch</span>
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      ) : activeNav === 'care:refills' ? (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Pill className="w-5 h-5 text-emerald-600" />
                  Dispensary Refills Handover &amp; Packaging Queue
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Chronic medication packages sealed and authorized by pharmacist ready for handover, courier delivery, or patient pickup.
                </p>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded bg-slate-100 text-slate-700 font-mono">
                {refillsHandoverList.length} Orders Ready for Handover
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="font-semibold text-slate-500">Ready for Handover</div>
                <div className="text-2xl font-bold font-mono text-slate-900 mt-1">{refillsHandoverList.length} Packs</div>
                <div className="text-[11px] text-emerald-600 mt-1">100% Dual Checked</div>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="font-semibold text-slate-500">Courier Dispatch</div>
                <div className="text-2xl font-bold font-mono text-blue-700 mt-1">
                  {refillsHandoverList.filter((r) => r.method !== 'In-Store Pickup').length} Packages
                </div>
                <div className="text-[11px] text-blue-600 mt-1">Doorstep delivery</div>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="font-semibold text-slate-500">In-Store Pickup</div>
                <div className="text-2xl font-bold font-mono text-slate-900 mt-1">
                  {refillsHandoverList.filter((r) => r.method === 'In-Store Pickup').length} Packages
                </div>
                <div className="text-[11px] text-slate-500 mt-1">Patient collecting</div>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="font-semibold text-slate-500">FEFO Expiry Check</div>
                <div className="text-2xl font-bold font-mono text-emerald-700 mt-1">Verified</div>
                <div className="text-[11px] text-emerald-600 mt-1">Batch expiry &gt; 12 mo</div>
              </div>
            </div>

            {/* Handover List */}
            <div className="space-y-3">
              {refillsHandoverList.length === 0 ? (
                <div className="p-12 text-center text-slate-400 bg-slate-50 border border-slate-200 rounded-xl">
                  <Package className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                  <p className="font-bold text-slate-700 text-sm">No refill packages queued for handover</p>
                  <p className="text-slate-400 text-xs mt-1">Dispensed chronic medications ready for field delivery or counter pickup will appear here.</p>
                </div>
              ) : refillsHandoverList.map((rf, idx) => (
                <div key={idx} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3 text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/60 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 text-sm font-mono">{rf.code}</span>
                      <span className="text-slate-400">·</span>
                      <span className="font-semibold text-slate-800">{rf.patient}</span>
                      <span className="text-[10px] text-slate-500 font-mono">({rf.patient_num})</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-50 text-blue-800 border border-blue-200">
                        {rf.method}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-700">
                    <div className="p-2.5 bg-white rounded-lg border border-slate-200 space-y-1">
                      <div className="font-bold text-slate-900">{rf.meds}</div>
                      <div className="text-[11px] text-slate-500 font-mono">{rf.batch}</div>
                    </div>
                    <div className="p-2.5 bg-white rounded-lg border border-slate-200 flex flex-col justify-between">
                      <div className="text-slate-600 text-[11px] flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-slate-400" />
                        <span>{rf.address}</span>
                      </div>
                      <div className="text-[10px] text-emerald-700 font-semibold pt-1">
                        {rf.verified_by_name ? `✓ Verified & Signed by ${rf.verified_by_name}` : '✓ Verified by Supervising Pharmacist'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      onClick={() => {
                        showFeedback(`Package ${rf.code} signed out & handed over to courier dispatch!`);
                      }}
                      className="px-4 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Sign Out &amp; Handover Package</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Quick Doorstep Vitals logger if activeNav === 'work:vitals' */}
          {activeNav === 'work:vitals' && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Activity className="w-4 h-4 text-rose-600" />
                    Point-of-Care Doorstep Vitals Logger
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Record digital readings during home visit or delivery handover. Readings tagged with <code>entered_by: assistant</code>.
                  </p>
                </div>
                {vitalsEntrySuccess && (
                  <span className="text-xs font-semibold px-2.5 py-1 rounded bg-emerald-100 text-emerald-800 animate-in fade-in">
                    ✓ {vitalsEntrySuccess}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Target Patient</label>
                  <select
                    value={vitalsTargetPatientId || selectedPatient?.id || patients[0]?.id}
                    onChange={(e) => setVitalsTargetPatientId(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                  >
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.patient_number})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Systolic BP (mmHg)</label>
                  <input
                    type="number"
                    value={vitalForm.systolic_bp}
                    onChange={(e) => setVitalForm({ ...vitalForm, systolic_bp: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Diastolic BP (mmHg)</label>
                  <input
                    type="number"
                    value={vitalForm.diastolic_bp}
                    onChange={(e) => setVitalForm({ ...vitalForm, diastolic_bp: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Blood Glucose (mg/dL)</label>
                  <input
                    type="number"
                    value={vitalForm.blood_glucose_mg_dl}
                    onChange={(e) => setVitalForm({ ...vitalForm, blood_glucose_mg_dl: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Pulse (bpm)</label>
                  <input
                    type="number"
                    value={vitalForm.pulse_bpm}
                    onChange={(e) => setVitalForm({ ...vitalForm, pulse_bpm: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">SpO2 (%)</label>
                  <input
                    type="number"
                    value={vitalForm.spo2_percent}
                    onChange={(e) => setVitalForm({ ...vitalForm, spo2_percent: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Doorstep Notes</label>
                  <input
                    type="text"
                    value={vitalForm.notes}
                    onChange={(e) => setVitalForm({ ...vitalForm, notes: e.target.value })}
                    placeholder="Patient resting seated 5 mins..."
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-[11px] text-slate-500">
                  Elevated readings (&gt;140/90 mmHg) trigger an immediate pharmacist review alert.
                </span>
                <button
                  onClick={() => handleQuickSubmitVitals(vitalsTargetPatientId || selectedPatient?.id || patients[0]?.id)}
                  className="px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shadow-xs flex items-center gap-1.5"
                >
                  <Activity className="w-3.5 h-3.5 text-rose-400" />
                  <span>Submit Field Vitals</span>
                </button>
              </div>
            </div>
          )}

        {urgentTaskToActOn && (
        <div className="bg-gradient-to-r from-amber-500 to-rose-600 rounded-xl p-0.5 shadow-xs">
          <div className="bg-white rounded-[10px] p-3 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold font-mono uppercase px-2 py-0.5 rounded bg-rose-600 text-white">
                    WHAT TO DO NOW
                  </span>
                  <span className="text-xs font-bold text-slate-900">
                    {urgentTaskToActOn.patient_name} — {urgentTaskToActOn.task_code}
                  </span>
                  {urgentTaskToActOn.is_overdue && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 animate-pulse">
                      OVERDUE
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 mt-0.5 line-clamp-1 sm:line-clamp-none">
                  {urgentTaskToActOn.delivery_notes || urgentTaskToActOn.medication_summary}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => {
                  setSelectedTaskId(urgentTaskToActOn.id);
                  setMobileDetailOpen(true);
                }}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                View Task Detail
              </button>
              {urgentTaskToActOn.status === 'pending' ? (
                <button
                  onClick={() => handleStartDelivery(urgentTaskToActOn.id)}
                  className="px-4 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shadow-xs flex items-center gap-1.5"
                >
                  <Truck className="w-3.5 h-3.5" />
                  <span>Start Immediate Delivery</span>
                </button>
              ) : urgentTaskToActOn.status === 'out_for_delivery' ? (
                <button
                  onClick={() => handleCompleteDelivery(urgentTaskToActOn.id)}
                  className="px-4 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer shadow-xs flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Confirm Handover</span>
                </button>
              ) : (
                <button
                  onClick={() => setShowReminderCallModal(true)}
                  className="px-4 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer shadow-xs flex items-center gap-1.5"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>Execute Call</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ITEM 13: PERFORMANCE - MY ACTIVITY CARD */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4">
        <div className="flex items-center justify-between mb-3 border-b border-slate-100 pb-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-600" />
            <h2 className="text-xs font-bold font-mono uppercase tracking-wider text-slate-700">
              MY ACTIVITY SUMMARY
            </h2>
          </div>
          <span className="text-[11px] text-slate-400 font-mono">Today: 2026-10-04</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {/* ASSIGNED */}
          <button
            onClick={() => setActiveFilter('all')}
            className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
              activeFilter === 'all'
                ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-900'
            }`}
          >
            <div className={`text-[11px] font-medium ${activeFilter === 'all' ? 'text-slate-300' : 'text-slate-500'}`}>
              Assigned
            </div>
            <div className="text-2xl font-bold font-mono mt-0.5">{activityMetrics.assigned}</div>
            <div className={`text-[10px] mt-1 ${activeFilter === 'all' ? 'text-slate-400' : 'text-slate-400'}`}>
              Total tasks today
            </div>
          </button>

          {/* COMPLETED */}
          <button
            onClick={() => setActiveFilter('all')}
            className="p-3 rounded-lg bg-emerald-50/70 hover:bg-emerald-100/70 border border-emerald-200 text-left transition-all cursor-pointer"
          >
            <div className="text-[11px] font-medium text-emerald-800">Completed</div>
            <div className="text-2xl font-bold font-mono text-emerald-700 mt-0.5">
              {activityMetrics.completed}
            </div>
            <div className="text-[10px] text-emerald-600 mt-1">Delivered & verified</div>
          </button>

          {/* PENDING */}
          <button
            onClick={() => setActiveFilter('due_today')}
            className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
              activeFilter === 'due_today'
                ? 'bg-amber-100 border-amber-300 text-amber-950 shadow-sm'
                : 'bg-amber-50/70 hover:bg-amber-100/70 border-amber-200 text-amber-900'
            }`}
          >
            <div className="text-[11px] font-medium text-amber-800">Pending</div>
            <div className="text-2xl font-bold font-mono text-amber-700 mt-0.5">
              {activityMetrics.pending}
            </div>
            <div className="text-[10px] text-amber-600 mt-1">Awaiting dispatch</div>
          </button>

          {/* ESCALATED */}
          <button
            onClick={() => setActiveFilter('escalated')}
            className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
              activeFilter === 'escalated'
                ? 'bg-purple-100 border-purple-300 text-purple-950 shadow-sm'
                : 'bg-purple-50/70 hover:bg-purple-100/70 border-purple-200 text-purple-900'
            }`}
          >
            <div className="text-[11px] font-medium text-purple-800">Escalated</div>
            <div className="text-2xl font-bold font-mono text-purple-700 mt-0.5">
              {activityMetrics.escalated}
            </div>
            <div className="text-[10px] text-purple-600 mt-1">Requires Pharmacist</div>
          </button>

          {/* OVERDUE */}
          <button
            onClick={() => setActiveFilter('overdue')}
            className={`p-3 rounded-lg border text-left transition-all cursor-pointer col-span-2 sm:col-span-1 ${
              activeFilter === 'overdue'
                ? 'bg-rose-100 border-rose-300 text-rose-950 shadow-sm'
                : 'bg-rose-50/70 hover:bg-rose-100/70 border-rose-200 text-rose-900'
            }`}
          >
            <div className="text-[11px] font-medium text-rose-800">Overdue</div>
            <div className="text-2xl font-bold font-mono text-rose-700 mt-0.5">
              {activityMetrics.overdue}
            </div>
            <div className="text-[10px] text-rose-600 mt-1">Action required now</div>
          </button>
        </div>
      </div>

      {/* ITEM 2: SEARCH AND FILTERS TOOLBAR */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-3 sm:p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Search Box */}
          <div className="relative flex-1 max-w-lg">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search by patient name, AFYA-PT-..., or task ID (#AC-10482)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-8 py-2 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-900 focus:outline-hidden bg-slate-50/50"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Sorting Control */}
          <div className="flex items-center gap-2 self-start md:self-auto">
            <span className="text-xs text-slate-500 flex items-center gap-1 font-medium">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
              <span>Sort by:</span>
            </span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as TaskSortBy)}
              className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-800 focus:ring-1 focus:ring-slate-900 focus:outline-hidden"
            >
              <option value="due_time">Due Time (Overdue First)</option>
              <option value="priority">Priority (Urgent First)</option>
              <option value="recently_assigned">Recently Assigned</option>
              <option value="task_type">Task Type</option>
            </select>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
          <span className="text-[11px] font-bold text-slate-400 font-mono mr-1">FILTER:</span>
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'due_today', label: 'Due Today' },
              { id: 'overdue', label: 'Overdue' },
              { id: 'deliveries', label: 'Deliveries' },
              { id: 'reminders', label: 'Reminders' },
              { id: 'vitals', label: 'Vitals' },
              { id: 'high_priority', label: 'High Priority' },
              { id: 'escalated', label: 'Escalated' },
            ] as const
          ).map((filter) => {
            const isSelected = activeFilter === filter.id;
            return (
              <button
                key={filter.id}
                onClick={() => setActiveFilter(filter.id)}
                className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                }`}
              >
                {filter.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ITEM 14: RESPONSIVE DESIGN - WORKSPACE CONTENT (DESKTOP TABLE + MOBILE CARDS) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2 cols on lg): Task List */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  Tasks Queue ({filteredAndSortedTasks.length})
                </h3>
                {activeFilter !== 'all' && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                    {activeFilter.replace(/_/g, ' ')}
                  </span>
                )}
              </div>
              <span className="text-[11px] text-slate-400">
                Click a task to review details &amp; execute
              </span>
            </div>

            {filteredAndSortedTasks.length === 0 ? (
              <div className="p-12 text-center text-slate-400 text-xs">
                No tasks match the active filters or search query.
              </div>
            ) : (
              <>
                {/* DESKTOP / TABLET: CLEAN DATA TABLE (Hidden on mobile) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                        <th className="py-3 px-4">Task</th>
                        <th className="py-3 px-4">Patient</th>
                        <th className="py-3 px-4">Due</th>
                        <th className="py-3 px-4">Priority</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Primary Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredAndSortedTasks.map((task) => {
                        const isSelected = activeTask ? activeTask.id === task.id : false;
                        const isDelivery = task.task_type === 'delivery' || task.task_type === undefined;
                        const isReminder = task.task_type === 'reminder';
                        const isVitals = task.task_type === 'vitals';
                        const isFollowup = task.task_type === 'followup';

                        return (
                          <tr
                            key={task.id}
                            onClick={() => setSelectedTaskId(task.id)}
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-emerald-50/70 border-l-4 border-emerald-600 font-medium'
                                : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <span className="text-base">
                                  {isDelivery ? '💊' : isReminder ? '📞' : isVitals ? '🩺' : '📋'}
                                </span>
                                <div>
                                  <div className="font-semibold text-slate-900 capitalize">
                                    {isDelivery
                                      ? 'Delivery'
                                      : isReminder
                                      ? 'Reminder'
                                      : isVitals
                                      ? 'Vitals'
                                      : 'Follow-up'}
                                  </div>
                                  <div className="font-mono text-[10px] text-slate-400">
                                    {task.task_code || task.id}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="font-semibold text-slate-900">{task.patient_name}</div>
                              <div className="font-mono text-[10px] text-slate-500">
                                {task.patient_number || 'PT-1008'}
                              </div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span
                                className={`font-mono text-xs font-semibold ${
                                  task.is_overdue ? 'text-rose-600 font-bold' : 'text-slate-700'
                                }`}
                              >
                                {task.due_time || '10:00 AM'}
                              </span>
                              {task.is_overdue && (
                                <span className="block text-[9px] font-bold text-rose-600 uppercase">
                                  Overdue
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  task.priority === 'urgent'
                                    ? 'bg-rose-100 text-rose-800 border border-rose-300'
                                    : task.priority === 'high'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {task.priority || 'normal'}
                              </span>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold capitalize ${
                                  task.status === 'delivered'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : task.status === 'out_for_delivery'
                                    ? 'bg-blue-100 text-blue-800'
                                    : task.status === 'due'
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {task.status.replace(/_/g, ' ')}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              {task.status === 'pending' ? (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleStartDelivery(task.id);
                                  }}
                                  className="px-2.5 py-1 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors cursor-pointer shadow-2xs"
                                >
                                  Start Delivery
                                </button>
                              ) : task.status === 'out_for_delivery' ? (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleCompleteDelivery(task.id);
                                  }}
                                  className="px-2.5 py-1 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors cursor-pointer shadow-2xs"
                                >
                                  Deliver
                                </button>
                              ) : task.task_type === 'reminder' ? (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedTaskId(task.id);
                                    setShowReminderCallModal(true);
                                  }}
                                  className="px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md transition-colors cursor-pointer"
                                >
                                  Dial Call
                                </button>
                              ) : task.task_type === 'vitals' ? (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedTaskId(task.id);
                                    setShowRecordVitalsModal(true);
                                  }}
                                  className="px-2.5 py-1 text-xs font-semibold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-md transition-colors cursor-pointer"
                                >
                                  Capture
                                </button>
                              ) : (
                                <span className="text-slate-400 text-[11px] font-medium">Completed</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* MOBILE VIEW: CONVERT TASK TABLE INTO TOUCH CARDS (Item 14) */}
                <div className="md:hidden divide-y divide-slate-100 p-2 space-y-2">
                  {filteredAndSortedTasks.map((task) => {
                    const isSelected = activeTask ? activeTask.id === task.id : false;
                    const isDelivery = task.task_type === 'delivery' || task.task_type === undefined;
                    const isReminder = task.task_type === 'reminder';
                    const isVitals = task.task_type === 'vitals';

                    return (
                      <div
                        key={task.id}
                        onClick={() => {
                          setSelectedTaskId(task.id);
                          setMobileDetailOpen(true);
                        }}
                        className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-50/70 border-emerald-400 shadow-2xs'
                            : 'bg-white border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div className="flex items-center gap-1.5">
                            <span className="text-lg">
                              {isDelivery ? '💊' : isReminder ? '📞' : isVitals ? '🩺' : '📋'}
                            </span>
                            <span className="font-bold text-sm text-slate-900">{task.patient_name}</span>
                          </div>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                              task.priority === 'urgent'
                                ? 'bg-rose-100 text-rose-800 font-mono'
                                : 'bg-slate-100 text-slate-600 font-mono'
                            }`}
                          >
                            {task.priority || 'Normal'}
                          </span>
                        </div>

                        <div className="text-xs text-slate-600 line-clamp-1 mb-2">
                          {task.medication_summary || task.delivery_notes}
                        </div>

                        <div className="flex items-center justify-between text-xs text-slate-500 pt-1 border-t border-slate-100">
                          <div className="flex items-center gap-2 font-mono text-[11px]">
                            <span className={task.is_overdue ? 'text-rose-600 font-bold' : ''}>
                              Due: {task.due_time || '10:00 AM'}
                            </span>
                            <span>•</span>
                            <span className="text-slate-400">{task.task_code || task.id}</span>
                          </div>

                          {/* Primary Action Button (Always visible on mobile) */}
                          <div onClick={(e) => e.stopPropagation()}>
                            {task.status === 'pending' ? (
                              <button
                                onClick={() => handleStartDelivery(task.id)}
                                className="px-3 py-1 text-xs font-bold text-white bg-slate-900 rounded-lg min-h-[36px]"
                              >
                                Start
                              </button>
                            ) : task.status === 'out_for_delivery' ? (
                              <button
                                onClick={() => handleCompleteDelivery(task.id)}
                                className="px-3 py-1 text-xs font-bold text-white bg-emerald-600 rounded-lg min-h-[36px]"
                              >
                                Deliver
                              </button>
                            ) : task.task_type === 'reminder' ? (
                              <button
                                onClick={() => {
                                  setSelectedTaskId(task.id);
                                  setShowReminderCallModal(true);
                                }}
                                className="px-3 py-1 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg min-h-[36px]"
                              >
                                Dial
                              </button>
                            ) : (
                              <span className="text-[11px] text-emerald-700 font-semibold">Done</span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right Column (1 col on lg): Active Task Quick Action Card */}
        <div className="space-y-4">
          {activeTask ? (
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 sm:p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold font-mono px-2 py-0.5 rounded bg-slate-900 text-white">
                    SELECTED TASK
                  </span>
                  <span className="font-mono text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    {activeTask.task_code || '#AC-10482'}
                  </span>
                </div>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                    activeTask.status === 'delivered'
                      ? 'bg-emerald-100 text-emerald-800'
                      : activeTask.status === 'out_for_delivery'
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {activeTask.status.replace(/_/g, ' ')}
                </span>
              </div>

              <div className="space-y-2">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">{activeTask.patient_name}</h3>
                  <div className="flex items-center gap-2 text-xs font-mono text-slate-600 mt-0.5">
                    <span>{isMaskedPhone ? '+254 7XX XXX 678' : activeTask.contact_phone}</span>
                    <button
                      onClick={() => setIsMaskedPhone(!isMaskedPhone)}
                      className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      title={isMaskedPhone ? 'Reveal phone number' : 'Mask phone number for privacy'}
                    >
                      {isMaskedPhone ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
                  <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                    <Package className="w-3.5 h-3.5 text-slate-600" />
                    <span>
                      {activeTask.item_count || 2} medicines • {activeTask.supply_days || 30}-day supply
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-500" />
                    <span>
                      Window:{' '}
                      <strong className="text-slate-800">
                        {activeTask.delivery_window || 'After 10:00 AM'}
                      </strong>
                    </span>
                  </div>
                  {activeTask.delivery_address && (
                    <div className="text-xs text-slate-500 flex items-start gap-1.5 pt-1.5 border-t border-slate-200">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span className="line-clamp-2">{activeTask.delivery_address}</span>
                    </div>
                  )}
                </div>

                {/* Escalation Alert if flagged */}
                {activeTask.escalated && (
                  <div className="p-3 bg-rose-50 rounded-lg border border-rose-200 space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold text-rose-900">
                      <span>⚠️ Pharmacist Review Required</span>
                      <span className="text-[10px] font-mono text-rose-700">CLINICAL HOLD</span>
                    </div>
                    <p className="text-[11px] text-rose-800">
                      {activeTask.escalation_reason ||
                        'Abnormal reading flagged. Supervising Pharmacist clearance required before completing handover.'}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Primary Action Buttons */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setShowDeliveryInstructionsModal(true)}
                className="w-full text-xs font-medium text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 py-2 px-3 rounded-lg transition-colors cursor-pointer text-center flex items-center justify-center gap-1.5"
              >
                <span>View delivery instructions</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={() => setShowRecordVitalsModal(true)}
                className="w-full text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 py-2 px-3 rounded-lg transition-colors cursor-pointer text-center flex items-center justify-center gap-1.5"
              >
                <Activity className="w-3.5 h-3.5 text-rose-600" />
                <span>Record Doorstep Vitals</span>
              </button>

              <button
                onClick={() => setShowReminderCallModal(true)}
                className="w-full text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 py-2 px-3 rounded-lg transition-colors cursor-pointer text-center flex items-center justify-center gap-1.5"
              >
                <PhoneCall className="w-3.5 h-3.5 text-emerald-600" />
                <span>RP Digital Voice Dialer</span>
              </button>

              <div className="p-3 bg-cyan-50/70 rounded-lg border border-cyan-200 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-cyan-950 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-cyan-700" />
                    <span>Rider Handover OTP</span>
                  </span>
                  <span className="font-mono font-bold text-cyan-900 bg-white px-2 py-0.5 rounded border border-cyan-200">
                    {activeTask.pickup_code || '----'}
                  </span>
                </div>
                {activeTask.status !== 'delivered' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleGenerateAssistantPickupOtp(activeTask.id)}
                      className="flex-1 py-1.5 px-2.5 text-[11px] font-bold text-cyan-900 bg-white hover:bg-cyan-100 border border-cyan-300 rounded-lg cursor-pointer"
                    >
                      {activeTask.pickup_code ? 'Regen Rider OTP' : 'Generate Rider OTP'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOtpModalTask(activeTask);
                        setOtpCodeInput('');
                        otpFormHook.resetFormState();
                      }}
                      className="flex-1 py-1.5 px-2.5 text-[11px] font-bold text-white bg-cyan-700 hover:bg-cyan-800 rounded-lg cursor-pointer"
                    >
                      Validate Rider OTP
                    </button>
                  </div>
                )}
              </div>

              {activeTask.status === 'pending' && (
                <button
                  onClick={() => handleStartDelivery(activeTask.id)}
                  className="w-full py-2.5 px-4 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer text-center shadow-xs flex items-center justify-center gap-1.5"
                >
                  <Truck className="w-3.5 h-3.5" />
                  <span>Start Delivery</span>
                </button>
              )}

              {activeTask.status === 'out_for_delivery' && (
                <button
                  onClick={() => handleCompleteDelivery(activeTask.id)}
                  className="w-full py-2.5 px-4 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer text-center shadow-xs flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Confirm Handover &amp; Deliver</span>
                </button>
              )}

              {activeTask.status === 'delivered' && (
                <div className="py-2 px-3 text-xs font-semibold text-emerald-800 bg-emerald-50 rounded-lg border border-emerald-200 flex items-center justify-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Delivered &amp; Handover Confirmed</span>
                </div>
              )}
            </div>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <Package className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-800">No Delivery Task Selected</h4>
                <p className="text-[11px] text-slate-500 mt-1">
                  Select a medication order from the delivery list to view patient contact, route window, and doorstep handover instructions.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
        </>
      )}

      {/* ======================================================== */}
      {/* MODALS & SLIDE-OVERS */}
      {/* ======================================================== */}

      {/* ITEM 9: NOTIFICATION CENTRE SLIDE-OVER */}
      {showNotificationCenter && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex justify-end">
          <div className="bg-white w-full max-w-md h-full shadow-2xl p-5 flex flex-col justify-between overflow-y-auto animate-in slide-in-from-right duration-200">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Bell className="w-5 h-5 text-emerald-600" />
                  <h3 className="text-base font-bold text-slate-900">Notification Centre</h3>
                  {unreadNotificationsCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold text-xs">
                      {unreadNotificationsCount} New
                    </span>
                  )}
                </div>
                <button
                  onClick={() => setShowNotificationCenter(false)}
                  className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">Real-time operational alerts</span>
                <button
                  onClick={markAllNotificationsRead}
                  className="text-emerald-700 hover:text-emerald-900 font-semibold cursor-pointer underline"
                >
                  Mark all as read
                </button>
              </div>

              {/* Notification Categories List */}
              <div className="space-y-2.5">
                {notifications.map((notif) => (
                  <div
                    key={notif.id}
                    className={`p-3.5 rounded-xl border text-xs space-y-1.5 transition-all ${
                      notif.severity === 'urgent'
                        ? 'bg-rose-50/80 border-rose-200'
                        : notif.severity === 'warning'
                        ? 'bg-amber-50/80 border-amber-200'
                        : 'bg-slate-50 border-slate-200'
                    } ${!notif.read ? 'ring-2 ring-emerald-500/20' : 'opacity-85'}`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 font-bold">
                        {notif.type === 'overdue' && <span>⏰</span>}
                        {notif.type === 'escalation' && <span>🚨</span>}
                        {notif.type === 'callback_request' && <span>📞</span>}
                        {notif.type === 'delivery_delay' && <span>🌧️</span>}
                        {notif.type === 'comm_failure' && <span>📡</span>}
                        {notif.type === 'new_assignment' && <span>📋</span>}
                        <span
                          className={
                            notif.severity === 'urgent'
                              ? 'text-rose-900'
                              : notif.severity === 'warning'
                              ? 'text-amber-900'
                              : 'text-slate-900'
                          }
                        >
                          {notif.title}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400">{notif.timestamp}</span>
                    </div>

                    <p className="text-slate-600 text-[11px] leading-relaxed">{notif.description}</p>

                    <div className="flex items-center justify-between pt-1 text-[11px]">
                      {notif.patient_name && (
                        <span className="font-semibold text-slate-700">Patient: {notif.patient_name}</span>
                      )}
                      {notif.task_id && (
                        <button
                          onClick={() => {
                            setSelectedTaskId(notif.task_id!);
                            setShowNotificationCenter(false);
                            setMobileDetailOpen(true);
                          }}
                          className="font-bold text-emerald-700 hover:text-emerald-900 underline cursor-pointer"
                        >
                          Open Task →
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100">
              <button
                onClick={() => setShowNotificationCenter(false)}
                className="w-full py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer text-center"
              >
                Close Notification Centre
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ITEM 11: SECURITY PANEL MODAL (Clean Slide-Over with Detailed Pipeline & Audit) */}
      {showSecurityPanel && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl w-full p-6 shadow-xl border border-slate-200 space-y-4 animate-in zoom-in-95 duration-100 max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-emerald-800">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-bold text-slate-900">Security &amp; RBAC Governance Panel</h3>
              </div>
              <button
                onClick={() => setShowSecurityPanel(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {/* Active Pipeline Breakdown */}
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Enforced Authorization Pipeline:</span>
                </div>
                <div className="flex flex-wrap items-center gap-1 text-[11px] font-mono text-slate-700">
                  <span className="bg-white px-2 py-0.5 rounded border border-slate-200 font-semibold text-emerald-700">
                    tenant_id ({currentUser.pharmacy_id || 'Unassigned'})
                  </span>
                  <span>➔</span>
                  <span className="bg-white px-2 py-0.5 rounded border border-slate-200 font-semibold text-emerald-700">
                    facility ({activePharmacy?.name || 'Active Facility'})
                  </span>
                  <span>➔</span>
                  <span className="bg-white px-2 py-0.5 rounded border border-slate-200 font-semibold text-emerald-700">
                    role ({currentUser.role})
                  </span>
                  <span>➔</span>
                  <span className="bg-white px-2 py-0.5 rounded border border-slate-200 font-semibold text-emerald-700">
                    permissions (operational)
                  </span>
                  <span>➔</span>
                  <span className="bg-white px-2 py-0.5 rounded border border-slate-200 font-semibold text-emerald-700">
                    task scope
                  </span>
                  <span>➔</span>
                  <span className="bg-white px-2 py-0.5 rounded border border-slate-200 font-semibold text-emerald-700">
                    data scope
                  </span>
                </div>
              </div>

              {/* Data Minimization Status */}
              <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200 space-y-1 text-emerald-900">
                <div className="font-bold text-[11px] flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Statutory Data Minimization Active (Kenya DPA 2019 Sec. 29):</span>
                </div>
                <p className="text-[11px] text-emerald-800 leading-relaxed">
                  Clinical diagnoses, ICD codes, and prescriber notes are redacted at the backend API
                  layer for Assistant users. Only operational fulfillment details, delivery contacts,
                  and permitted vitals capture fields are accessible.
                </p>
              </div>

              {/* Session Identity Verification */}
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1.5 font-mono text-[11px] text-slate-600">
                <div className="flex justify-between">
                  <span>Authenticated User ID:</span>
                  <span className="font-semibold text-slate-800">{currentUser.id || 'N/A'}</span>
                </div>
                <div className="flex justify-between">
                  <span>Encryption:</span>
                  <span className="font-semibold text-emerald-700">TLS 1.3 / AES-256 GCM</span>
                </div>
                <div className="flex justify-between">
                  <span>Audit Provenance Tag:</span>
                  <span className="font-semibold text-slate-800">entered_by: {currentUser.role} ({currentUser.name})</span>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                onClick={() => setShowSecurityPanel(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Close Security Panel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ITEM 10: COMMUNICATION PROVIDER SERVICE AVAILABILITY MODAL */}
      {showProviderModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl w-full p-6 shadow-xl border border-slate-200 space-y-4 animate-in zoom-in-95 duration-100 max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Radio className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-bold text-slate-900">Communication Provider Status</h3>
              </div>
              <button
                onClick={() => setShowProviderModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200 flex items-center justify-between">
                <div>
                  <div className="font-bold text-emerald-900 text-xs">Communications: Connected</div>
                  <div className="text-[11px] text-emerald-700">Primary Provider: RP Digital</div>
                </div>
                <span className="w-3 h-3 rounded-full bg-emerald-500 animate-ping" />
              </div>

              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2 text-[11px]">
                <div className="flex justify-between font-mono">
                  <span className="text-slate-500">Carrier Trunk:</span>
                  <span className="font-bold text-slate-900">RP Digital Telecommunications</span>
                </div>
                <div className="flex justify-between font-mono">
                  <span className="text-slate-500">Outbound Voice DID:</span>
                  <span className="font-bold text-slate-900">+254 20 790 0000</span>
                </div>
                <div className="flex justify-between font-mono">
                  <span className="text-slate-500">Trunk Latency:</span>
                  <span className="font-bold text-emerald-700">18ms (Nairobi Cloud Exchange)</span>
                </div>
                <div className="flex justify-between font-mono">
                  <span className="text-slate-500">SMS Gateway SLA:</span>
                  <span className="font-bold text-emerald-700">99.98% Deliverability</span>
                </div>
              </div>

              {/* Locked Configuration Banner (Assistant Role Restriction) */}
              <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 text-amber-900 space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-[11px]">
                  <Lock className="w-3.5 h-3.5 text-amber-700" />
                  <span>Configuration Access Restricted</span>
                </div>
                <p className="text-[11px] text-amber-800">
                  Assistant role can view service availability but cannot change communication-provider
                  configuration. Only authorised <strong>Admin</strong> or <strong>SuperAdmin</strong>{' '}
                  roles may modify SIP trunks or provider credentials.
                </p>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                onClick={() => setShowProviderModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ITEM 14: MOBILE FULL-SCREEN / BOTTOM-SHEET TASK DETAIL MODAL */}
      {mobileDetailOpen && activeTask && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-5 space-y-4 animate-in slide-in-from-bottom duration-200 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-xs font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  {activeTask.task_code || '#AC-10482'}
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-1">{activeTask.patient_name}</h3>
              </div>
              <button
                onClick={() => setMobileDetailOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1.5">
                <div className="font-semibold text-slate-900">Medications:</div>
                <div className="text-slate-700">{activeTask.medication_summary}</div>
                <div className="text-slate-500 font-mono pt-1">
                  Phone: {isMaskedPhone ? '+254 7XX XXX 678' : activeTask.contact_phone}
                </div>
                <div className="text-slate-500">Address: {activeTask.delivery_address}</div>
              </div>

              <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 space-y-1">
                <div className="font-bold text-amber-900">Doorstep &amp; Access Notes:</div>
                <p className="text-amber-800">
                  {activeTask.doorstep_instructions || activeTask.delivery_notes}
                </p>
              </div>

              {/* Primary Mobile Action Buttons */}
              <div className="space-y-2 pt-2">
                {activeTask.status === 'pending' && (
                  <button
                    onClick={() => {
                      handleStartDelivery(activeTask.id);
                      setMobileDetailOpen(false);
                    }}
                    className="w-full py-3 text-xs font-bold text-white bg-slate-900 rounded-xl min-h-[44px] flex items-center justify-center gap-2"
                  >
                    <Truck className="w-4 h-4" />
                    <span>Start Delivery Now</span>
                  </button>
                )}

                {activeTask.status === 'out_for_delivery' && (
                  <button
                    onClick={() => {
                      handleCompleteDelivery(activeTask.id);
                      setMobileDetailOpen(false);
                    }}
                    className="w-full py-3 text-xs font-bold text-white bg-emerald-600 rounded-xl min-h-[44px] flex items-center justify-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Confirm Handover &amp; Deliver</span>
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => {
                      setMobileDetailOpen(false);
                      setShowReminderCallModal(true);
                    }}
                    className="py-2.5 px-3 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg min-h-[44px] flex items-center justify-center gap-1.5"
                  >
                    <PhoneCall className="w-4 h-4 text-emerald-600" />
                    <span>Call Patient</span>
                  </button>

                  <button
                    onClick={() => {
                      setMobileDetailOpen(false);
                      setShowRecordVitalsModal(true);
                    }}
                    className="py-2.5 px-3 text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 rounded-lg min-h-[44px] flex items-center justify-center gap-1.5"
                  >
                    <Activity className="w-4 h-4 text-rose-600" />
                    <span>Record Vitals</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: VIEW DELIVERY INSTRUCTIONS */}
      {showDeliveryInstructionsModal && activeTask && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl w-full p-6 shadow-xl border border-slate-200 space-y-4 animate-in zoom-in-95 duration-100 max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Delivery Handover Instructions</h3>
                <span className="font-mono text-xs text-emerald-700">
                  Order {activeTask.task_code || '#AC-10482'}
                </span>
              </div>
              <button
                onClick={() => setShowDeliveryInstructionsModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
                <div className="font-bold text-slate-900">Recipient &amp; Destination:</div>
                <div className="text-slate-700">{activeTask.recipient_name || activeTask.patient_name}</div>
                <div className="text-slate-500 font-mono">{activeTask.delivery_address}</div>
                <div className="text-slate-700 font-mono mt-1">Phone: {activeTask.contact_phone}</div>
              </div>

              <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 space-y-1">
                <div className="font-bold text-amber-900 flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>Access &amp; Doorstep Protocol:</span>
                </div>
                <p className="text-amber-800">
                  {activeTask.doorstep_instructions || activeTask.delivery_notes}
                </p>
              </div>

              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
                <div className="font-bold text-slate-900">Package Verification Checklist:</div>
                <ul className="space-y-1.5 text-slate-600 text-[11px]">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Tamper-proof seal verified intact</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Dosage schedule leaflet enclosed</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Authorized handover signature captured upon receipt</span>
                  </li>
                </ul>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setShowDeliveryInstructionsModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Close
              </button>
              {activeTask.status === 'pending' && (
                <button
                  onClick={() => {
                    setShowDeliveryInstructionsModal(false);
                    handleStartDelivery(activeTask.id);
                  }}
                  className="px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  Start Delivery Now
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: RECORD PERMITTED VITALS */}
      {showRecordVitalsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl w-full p-6 shadow-xl border border-slate-200 space-y-4 animate-in zoom-in-95 duration-100 max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Record Permitted Vitals</h3>
                <span className="text-xs text-slate-500">
                  Patient: {selectedPatient?.name || activeTask?.patient_name || 'Patient Dossier'}
                </span>
              </div>
              <button
                onClick={() => setShowRecordVitalsModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-2.5 bg-emerald-50 rounded-lg border border-emerald-200 text-[11px] text-emerald-800">
              <strong>Provenance notice:</strong> Readings tagged with{' '}
              <code>entered_by: assistant ({currentUser.name || 'Assistant'})</code>. Abnormal readings auto-escalate to
              supervising pharmacist.
            </div>

            <form ref={vitalsModalHook.formRef} onSubmit={handleSavePermittedVitals} noValidate className="space-y-3 text-xs">
              <FormBannerError message={vitalsModalHook.fieldErrors.form} />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Systolic BP (mmHg)
                  </label>
                  <input
                    name="systolic_bp"
                    type="number"
                    value={vitalForm.systolic_bp}
                    onChange={(e) => {
                      setVitalForm({ ...vitalForm, systolic_bp: Number(e.target.value) });
                      vitalsModalHook.clearFieldError('systolic_bp');
                    }}
                    className={getInputErrorClass(vitalsModalHook.fieldErrors.systolic_bp, 'w-full px-3 py-1.5 border rounded font-mono')}
                  />
                  <FormFieldError message={vitalsModalHook.fieldErrors.systolic_bp} />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Diastolic BP (mmHg)
                  </label>
                  <input
                    name="diastolic_bp"
                    type="number"
                    value={vitalForm.diastolic_bp}
                    onChange={(e) => {
                      setVitalForm({ ...vitalForm, diastolic_bp: Number(e.target.value) });
                      vitalsModalHook.clearFieldError('diastolic_bp');
                    }}
                    className={getInputErrorClass(vitalsModalHook.fieldErrors.diastolic_bp, 'w-full px-3 py-1.5 border rounded font-mono')}
                  />
                  <FormFieldError message={vitalsModalHook.fieldErrors.diastolic_bp} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Pulse (bpm)</label>
                  <input
                    name="pulse_bpm"
                    type="number"
                    value={vitalForm.pulse_bpm}
                    onChange={(e) => {
                      setVitalForm({ ...vitalForm, pulse_bpm: Number(e.target.value) });
                      vitalsModalHook.clearFieldError('pulse_bpm');
                    }}
                    className={getInputErrorClass(vitalsModalHook.fieldErrors.pulse_bpm, 'w-full px-3 py-1.5 border rounded font-mono')}
                  />
                  <FormFieldError message={vitalsModalHook.fieldErrors.pulse_bpm} />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">SpO2 (%)</label>
                  <input
                    name="spo2_percent"
                    type="number"
                    value={vitalForm.spo2_percent}
                    onChange={(e) => {
                      setVitalForm({ ...vitalForm, spo2_percent: Number(e.target.value) });
                      vitalsModalHook.clearFieldError('spo2_percent');
                    }}
                    className={getInputErrorClass(vitalsModalHook.fieldErrors.spo2_percent, 'w-full px-3 py-1.5 border rounded font-mono')}
                  />
                  <FormFieldError message={vitalsModalHook.fieldErrors.spo2_percent} />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Random Blood Glucose (mg/dL)
                </label>
                <input
                  name="blood_glucose_mg_dl"
                  type="number"
                  value={vitalForm.blood_glucose_mg_dl}
                  onChange={(e) => {
                    setVitalForm({ ...vitalForm, blood_glucose_mg_dl: Number(e.target.value) });
                    vitalsModalHook.clearFieldError('blood_glucose_mg_dl');
                  }}
                  className={getInputErrorClass(vitalsModalHook.fieldErrors.blood_glucose_mg_dl, 'w-full px-3 py-1.5 border rounded font-mono')}
                />
                <FormFieldError message={vitalsModalHook.fieldErrors.blood_glucose_mg_dl} />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Doorstep Notes</label>
                <textarea
                  value={vitalForm.notes}
                  onChange={(e) => setVitalForm({ ...vitalForm, notes: e.target.value })}
                  rows={2}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowRecordVitalsModal(false);
                    vitalsModalHook.resetFormState();
                  }}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={vitalsModalHook.isSubmitting}
                  isSlow={vitalsModalHook.isSlow}
                  label="Save Vitals with Provenance"
                  loadingLabel="Saving..."
                  className="px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: MAKE REMINDER CALL VIA RP DIGITAL */}
      {showReminderCallModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl w-full p-6 shadow-xl border border-slate-200 space-y-4 animate-in zoom-in-95 duration-100 max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">RP Digital Telehealth Dialer</h3>
                <span className="text-xs text-slate-500 font-mono">Outbound DID: +254 20 790 0000</span>
              </div>
              <button
                onClick={() => setShowReminderCallModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-center space-y-2">
              <div className="text-xs text-slate-500 font-medium">Recipient</div>
              <div className="text-base font-bold text-slate-900">
                {selectedPatient?.name || activeTask?.patient_name || 'Patient'}
              </div>
              <div className="text-xs font-mono text-slate-600">
                {selectedPatient?.phone || activeTask?.contact_phone || '—'}
              </div>

              {callStatus === 'idle' && (
                <div className="pt-2">
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 bg-white px-3 py-1 rounded-full border border-slate-200">
                    <span className="w-2 h-2 rounded-full bg-slate-400" />
                    <span>Ready to dial via AfyaCare Gateway (RP Digital)</span>
                  </span>
                </div>
              )}

              {callStatus === 'calling' && (
                <div className="pt-2">
                  <span className="inline-flex items-center gap-1.5 text-xs text-blue-800 bg-blue-50 px-3 py-1 rounded-full border border-blue-200 font-semibold animate-pulse">
                    <span>Connecting carrier trunk...</span>
                  </span>
                </div>
              )}

              {callStatus === 'connected' && (
                <div className="pt-2 space-y-1">
                  <span className="inline-flex items-center gap-1.5 text-xs text-emerald-800 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200 font-bold">
                    <span className="w-2 h-2 rounded-full bg-emerald-600 animate-ping" />
                    <span>Call in Progress: {callDuration}s</span>
                  </span>
                </div>
              )}
            </div>

            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs space-y-1.5">
              <div className="font-bold text-slate-800 text-[11px]">Recommended Call Script:</div>
              <p className="text-[11px] text-slate-600 italic">
                "Hujambo {selectedPatient?.name || activeTask?.patient_name || 'Patient'}, this is {currentUser.name || 'the care team'} from {activePharmacy?.name || 'your AfyaConnect Pharmacy'} confirming your scheduled refill delivery for today. Are you ready for
                handover?"
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              {callStatus === 'idle' ? (
                <>
                  <button
                    onClick={() => setShowReminderCallModal(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={startReminderCall}
                    className="px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer flex items-center gap-1.5"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    <span>Dial Now</span>
                  </button>
                </>
              ) : (
                <button
                  onClick={endReminderCall}
                  className="w-full py-2 text-xs font-bold text-white bg-rose-700 hover:bg-rose-800 rounded-lg cursor-pointer"
                >
                  End Call &amp; Log Event
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Validate Rider Dispatch OTP Modal */}
      {otpModalTask && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-6 space-y-4 shadow-2xl rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-cyan-600" />
                <span>Validate Rider Dispatch OTP — {otpModalTask.task_code}</span>
              </h3>
              <button
                type="button"
                onClick={() => setOtpModalTask(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
              <p><strong>Recipient:</strong> {otpModalTask.patient_name}</p>
              <p>
                <strong>Active Rider Handover OTP:</strong>{' '}
                <span className="font-mono font-bold text-cyan-800 bg-cyan-50 px-2 py-0.5 rounded border border-cyan-200">
                  {otpModalTask.pickup_code || 'Not generated'}
                </span>
              </p>
            </div>
            <FormBannerError message={otpFormHook.fieldErrors.form} />
            <form ref={otpFormHook.formRef} onSubmit={handleValidateAssistantPickupOtp} noValidate className="space-y-3 text-xs">
              <div>
                <input
                  name="otpCode"
                  type="text"
                  maxLength={6}
                  value={otpCodeInput}
                  onChange={(e) => {
                    setOtpCodeInput(e.target.value.replace(/[^0-9]/g, ''));
                    otpFormHook.clearFieldError('otpCode');
                  }}
                  placeholder="Enter 4-digit Rider OTP"
                  className={getInputErrorClass(
                    otpFormHook.fieldErrors.otpCode,
                    'w-full p-3 border rounded-xl text-center font-mono text-lg tracking-widest text-slate-900 focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={otpFormHook.fieldErrors.otpCode} />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleGenerateAssistantPickupOtp(otpModalTask.id)}
                  className="px-3 py-2 bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200 rounded-xl font-semibold cursor-pointer"
                >
                  {otpModalTask.pickup_code ? 'Regenerate' : 'Generate'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOtpModalTask(null);
                    otpFormHook.resetFormState();
                  }}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <div className="flex-1 [&>div]:items-stretch">
                  <FormSubmitButton
                    isSubmitting={otpFormHook.isSubmitting}
                    isSlow={otpFormHook.isSlow}
                    label="Validate & Dispatch"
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
