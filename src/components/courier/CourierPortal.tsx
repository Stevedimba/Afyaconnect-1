import React, { useState, useEffect, useRef } from 'react';
import {
  Truck,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Phone,
  Navigation,
  ShieldCheck,
  DollarSign,
  Bell,
  User,
  Power,
  ChevronRight,
  MapPin,
  Package,
  Key,
  Lock,
  Volume2,
  VolumeX,
  AlertCircle,
  HelpCircle,
  RotateCcw,
  Sparkles,
  Star,
  ExternalLink,
  X,
  FileText,
  Calendar,
  Building2,
  ArrowRight,
  ShieldAlert,
  LogOut,
} from 'lucide-react';
import {
  UserSession,
  DeliveryTask,
  CourierProfile,
  CourierEarning,
  CourierNotification,
  CourierDashboardSummary,
  DeliveryException,
  DeliveryIncidentType,
} from '../../types';
import { api } from '../../services/api';
import { RiderWalletView } from '../finance/RiderWalletView';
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

interface CourierPortalProps {
  currentUser: UserSession;
  onRefresh?: () => void;
  activeTab?: string;
  onTabChange?: (tab: string) => void;
  onLogout?: () => void;
}

export const CourierPortal: React.FC<CourierPortalProps> = ({
  currentUser,
  onRefresh,
  activeTab = 'courier:home',
  onTabChange,
  onLogout,
}) => {
  // Navigation: 'home' | 'requests' | 'active' | 'history' | 'earnings' | 'notifications' | 'profile' | 'help'
  const [currentSection, setCurrentSection] = useState<string>(
    activeTab && activeTab.startsWith('courier:') ? activeTab.replace('courier:', '') : 'home'
  );

  const [courierProfile, setCourierProfile] = useState<CourierProfile | null>(null);
  const [summary, setSummary] = useState<CourierDashboardSummary>({
    available_requests_count: 0,
    accepted_deliveries_count: 0,
    pickups_pending_count: 0,
    out_for_delivery_count: 0,
    completed_today_count: 0,
    today_earnings_kes: 0,
    week_earnings_kes: 0,
    month_earnings_kes: 0,
    total_completed_count: 0,
    pending_payment_kes: 0,
    paid_deliveries_kes: 0,
    acceptance_rate_pct: 0,
    completion_rate_pct: 0,
    avg_rating: 0,
    ratings_count: 0,
  });

  const [availableRequests, setAvailableRequests] = useState<DeliveryTask[]>([]);
  const [activeDeliveries, setActiveDeliveries] = useState<DeliveryTask[]>([]);
  const [deliveryHistory, setDeliveryHistory] = useState<DeliveryTask[]>([]);
  const [earnings, setEarnings] = useState<CourierEarning[]>([]);
  const [notifications, setNotifications] = useState<CourierNotification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Audio Chime State
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const prevRequestsCount = useRef(0);

  // Action Modals State
  const [selectedTaskForAction, setSelectedTaskForAction] = useState<DeliveryTask | null>(null);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectReason, setRejectReason] = useState('Too far from pickup');
  const [showPickupVerifyModal, setShowPickupVerifyModal] = useState(false);
  const [pickupCodeInput, setPickupCodeInput] = useState('');
  const [showPodModal, setShowPodModal] = useState(false);
  const [podVerificationMode, setPodVerificationMode] = useState<'customer_otp' | 'admin_override'>('customer_otp');
  const [otpInput, setOtpInput] = useState('');
  const [overrideSupervisorName, setOverrideSupervisorName] = useState('');
  const [overrideReason, setOverrideReason] = useState('Customer mobile network unavailable');
  const [recipientNameInput, setRecipientNameInput] = useState('');
  const [podNotes, setPodNotes] = useState('');
  const [showExceptionModal, setShowExceptionModal] = useState(false);
  const [exceptionReason, setExceptionReason] = useState<DeliveryIncidentType>('customer_unavailable');
  const [exceptionNotes, setExceptionNotes] = useState('');
  const [exceptionEvidenceUrl, setExceptionEvidenceUrl] = useState<string>('');
  const [exceptionEvidenceName, setExceptionEvidenceName] = useState<string>('');
  const [exceptionEvidenceMime, setExceptionEvidenceMime] = useState<string>('');

  // Password Reset Modal (First Login Enforcement)
  const [showPasswordModal, setShowPasswordModal] = useState(currentUser.must_change_password || false);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const passwordForm = useCreateForm<'new_password' | 'confirm_password'>();

  // Submitting state
  const [isActionPending, setIsActionPending] = useState(false);

  // Synthesize Web Audio Chime on New Request
  const playChime = () => {
    if (isAudioMuted || typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      // Two-tone bell alert (880Hz -> 1046Hz)
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1046.5, ctx.currentTime + 0.15);

      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.6);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.65);
    } catch (e) {
      // audio context may require user interaction
    }
  };

  const loadData = async () => {
    setLoadError(null);
    try {
      const [summaryRes, requestsData, activeData, historyData, earningsRes, notifsData] = await Promise.all([
        api.getCourierDashboardSummary(),
        api.getCourierRequests(),
        api.getCourierActiveDeliveries(),
        api.getCourierHistory(),
        api.getCourierEarnings(),
        api.getCourierNotifications(),
      ]);

      if (summaryRes?.summary) {
        setSummary(summaryRes.summary);
      }
      if (summaryRes?.courier) {
        setCourierProfile(summaryRes.courier);
      }
      setAvailableRequests(requestsData || []);
      setActiveDeliveries(activeData || []);
      setDeliveryHistory(historyData || []);
      setEarnings(earningsRes?.earnings || []);
      setNotifications(notifsData || []);

      // Sound alert if new requests appeared
      if (requestsData && requestsData.length > prevRequestsCount.current) {
        playChime();
      }
      prevRequestsCount.current = requestsData ? requestsData.length : 0;
    } catch (err) {
      console.error('Error loading courier portal data:', err);
      setLoadError('Unable to connect to AfyaConnect services. Please check your connection and try again.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 12000); // 12-second polling for live assignments
    return () => clearInterval(interval);
  }, []);

  const handleNavClick = (section: string) => {
    setCurrentSection(section);
    if (onTabChange) {
      onTabChange(`courier:${section}`);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Toggle Online/Offline
  const handleToggleOnline = async () => {
    const targetId = courierProfile?.id || currentUser?.id;
    if (!targetId) return;
    try {
      const currentOnline = courierProfile?.is_online !== false;
      const newStatus = !currentOnline;
      await api.updateFleetCourierAvailability(targetId, newStatus);
      setCourierProfile((prev) => (prev ? { ...prev, is_online: newStatus } : prev));
      setFeedbackMessage({
        type: 'success',
        message: newStatus ? 'You are now ONLINE and eligible for new delivery dispatches.' : 'You are now OFFLINE. New assignments paused.',
      });
      setTimeout(() => setFeedbackMessage(null), 3500);
    } catch (e: any) {
      setFeedbackMessage({ type: 'error', message: e.message || 'Failed to update availability status' });
    }
  };

  // Accept Delivery
  const handleAcceptDelivery = async (task: DeliveryTask) => {
    setIsActionPending(true);
    try {
      const res = await api.acceptCourierDelivery(task.id);
      setFeedbackMessage({ type: 'success', message: res.message || 'Delivery accepted! Proceed to pickup.' });
      setTimeout(() => setFeedbackMessage(null), 4000);
      await loadData();
      setCurrentSection('active');
    } catch (e: any) {
      setFeedbackMessage({ type: 'error', message: e.message || 'Could not accept delivery.' });
    } finally {
      setIsActionPending(false);
    }
  };

  // Reject Delivery
  const handleConfirmReject = async () => {
    if (!selectedTaskForAction) return;
    setIsActionPending(true);
    try {
      await api.rejectCourierDelivery(selectedTaskForAction.id, rejectReason);
      setFeedbackMessage({ type: 'success', message: 'Delivery offer rejected. Reassignment queued.' });
      setShowRejectModal(false);
      setSelectedTaskForAction(null);
      setTimeout(() => setFeedbackMessage(null), 3500);
      await loadData();
    } catch (e: any) {
      setFeedbackMessage({ type: 'error', message: e.message || 'Rejection failed.' });
    } finally {
      setIsActionPending(false);
    }
  };

  // Arrived at Pickup
  const handleArrivedAtPickup = async (task: DeliveryTask) => {
    setIsActionPending(true);
    try {
      const res = await api.courierArrivedAtPickup(task.id);
      setFeedbackMessage({ type: 'success', message: res.message || 'Dispensary staff notified of your arrival.' });
      setTimeout(() => setFeedbackMessage(null), 3500);
      await loadData();
    } catch (e: any) {
      setFeedbackMessage({ type: 'error', message: e.message || 'Failed to record arrival.' });
    } finally {
      setIsActionPending(false);
    }
  };

  // Verify Pickup (Handover)
  const handleConfirmPickup = async () => {
    if (!selectedTaskForAction) return;
    if (!pickupCodeInput.trim()) {
      setFeedbackMessage({ type: 'error', message: 'Please enter the 4-digit code given by the pharmacist.' });
      return;
    }
    setIsActionPending(true);
    try {
      const res = await api.courierVerifyPickup(selectedTaskForAction.id, pickupCodeInput.trim());
      setFeedbackMessage({ type: 'success', message: res.message || 'Package pickup verified! Safe travels on route.' });
      setShowPickupVerifyModal(false);
      setSelectedTaskForAction(null);
      setPickupCodeInput('');
      setTimeout(() => setFeedbackMessage(null), 3500);
      await loadData();
    } catch (e: any) {
      setFeedbackMessage({ type: 'error', message: e.message || 'Invalid handover code.' });
    } finally {
      setIsActionPending(false);
    }
  };

  // Direct Mark Picked Up (accepted / arrived_at_pickup -> picked_up)
  const handleMarkPickedUp = async (task: DeliveryTask) => {
    setIsActionPending(true);
    try {
      const res = await api.courierMarkPickedUp(task.id);
      setFeedbackMessage({ type: 'success', message: res.message || 'Order marked as Picked Up! Proceed to customer drop-off.' });
      setTimeout(() => setFeedbackMessage(null), 3500);
      await loadData();
    } catch (e: any) {
      setFeedbackMessage({ type: 'error', message: e.message || 'Failed to mark order as picked up.' });
    } finally {
      setIsActionPending(false);
    }
  };

  // Arrived at Customer
  const handleArrivedAtCustomer = async (task: DeliveryTask) => {
    setIsActionPending(true);
    try {
      const res = await api.courierArrivedAtCustomer(task.id);
      setFeedbackMessage({ type: 'success', message: res.message || 'Arrived at customer doorstep.' });
      setTimeout(() => setFeedbackMessage(null), 3500);
      await loadData();
    } catch (e: any) {
      setFeedbackMessage({ type: 'error', message: e.message || 'Failed to update location status.' });
    } finally {
      setIsActionPending(false);
    }
  };

  // Controlled Masked Call Bridge (No personal customer phone number exposed to courier UI)
  const handleMaskedCallRecipient = async (task: DeliveryTask) => {
    setIsActionPending(true);
    try {
      const res = await api.initiateMaskedCourierCall(task.id);
      setFeedbackMessage({
        type: 'success',
        message: res.message || `Masked relay ${res.bridge_reference} initiated (${res.masked_recipient}).`,
      });
      setTimeout(() => setFeedbackMessage(null), 5000);
    } catch (e: any) {
      setFeedbackMessage({ type: 'error', message: e.message || 'Could not initiate masked call relay.' });
    } finally {
      setIsActionPending(false);
    }
  };

  // Proof of Delivery Verification (Customer OTP or Supervisor Override)
  const handleConfirmPod = async () => {
    if (!selectedTaskForAction) return;
    if (podVerificationMode === 'customer_otp' && !otpInput.trim()) {
      setFeedbackMessage({ type: 'error', message: 'Please request the 6-digit delivery OTP from the customer.' });
      return;
    }
    if (podVerificationMode === 'admin_override' && !overrideSupervisorName.trim()) {
      setFeedbackMessage({ type: 'error', message: 'Supervisor authorizer name is required for override verification.' });
      return;
    }

    setIsActionPending(true);
    try {
      const res = await api.courierVerifyPod(selectedTaskForAction.id, {
        verification_method: podVerificationMode,
        otp_code: otpInput.trim(),
        override_authorizer_name: overrideSupervisorName.trim(),
        override_reason: overrideReason,
        recipient_name: recipientNameInput.trim() || selectedTaskForAction.recipient_name,
        notes: podNotes,
      });

      setFeedbackMessage({
        type: 'success',
        message: `Delivery successfully closed! KES ${res.earning?.net_courier_earnings_kes || 150} credited to your earnings.`,
      });
      setShowPodModal(false);
      setSelectedTaskForAction(null);
      setOtpInput('');
      setRecipientNameInput('');
      setPodNotes('');
      setTimeout(() => setFeedbackMessage(null), 4500);
      await loadData();
    } catch (e: any) {
      setFeedbackMessage({ type: 'error', message: sanitizeFriendlyErrorMessage(e?.message) });
    } finally {
      setIsActionPending(false);
    }
  };

  // Report Delivery Exception
  const handleConfirmException = async () => {
    if (!selectedTaskForAction) return;
    setIsActionPending(true);
    try {
      const [res] = await Promise.all([
        api.courierReportException(selectedTaskForAction.id, {
          reason: exceptionReason,
          notes: exceptionNotes,
        }),
        api.reportCourierDeliveryIncident({
          delivery_task_id: selectedTaskForAction.id,
          order_id: selectedTaskForAction.order_id,
          order_code: selectedTaskForAction.task_code,
          pharmacy_id: selectedTaskForAction.pharmacy_id,
          incident_type: exceptionReason,
          description: exceptionNotes.trim() || `Courier reported ${exceptionReason.replace(/_/g, ' ')}`,
          evidence_url: exceptionEvidenceUrl || undefined,
          evidence_name: exceptionEvidenceName || undefined,
          evidence_mime_type: exceptionEvidenceMime || undefined,
        }),
      ]);
      setFeedbackMessage({ type: 'success', message: res.message || 'Delivery incident logged. Pharmacy & SuperAdmin alerted.' });
      setShowExceptionModal(false);
      setSelectedTaskForAction(null);
      setExceptionNotes('');
      setExceptionEvidenceUrl('');
      setExceptionEvidenceName('');
      setExceptionEvidenceMime('');
      setTimeout(() => setFeedbackMessage(null), 4000);
      await loadData();
    } catch (e: any) {
      setFeedbackMessage({ type: 'error', message: sanitizeFriendlyErrorMessage(e?.message) });
    } finally {
      setIsActionPending(false);
    }
  };

  // Change Password (First Login)
  const handleSaveNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const isValid = passwordForm.validateFields([
      { field: 'new_password', value: newPasswordInput, required: true, type: 'password', minLength: 6 },
      {
        field: 'confirm_password',
        value: confirmPasswordInput,
        required: true,
        custom: (val) => (val !== newPasswordInput ? 'Passwords do not match. Please re-enter.' : null),
      },
    ]);
    if (!isValid) return;

    await passwordForm.runSubmit(async () => {
      await api.changeCourierPassword(newPasswordInput);
      setShowPasswordModal(false);
      setNewPasswordInput('');
      setConfirmPasswordInput('');
      passwordForm.resetFormState();
      emitAppToast('Password updated successfully! Welcome to AfyaConnect Courier Portal.', 'success');
      setFeedbackMessage({ type: 'success', message: 'Password updated successfully! Welcome to AfyaConnect Courier Portal.' });
      setTimeout(() => setFeedbackMessage(null), 4000);
    });
  };

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col font-sans pb-20 md:pb-10">
      {/* ========================================================================= */}
      {/* 1. TOP MOBILE-FIRST COURIER HEADER (UBER EATS / GLOVO STYLE) */}
      {/* ========================================================================= */}
      <header className="sticky top-0 z-40 bg-slate-950/95 backdrop-blur-md border-b border-slate-800 px-4 py-3 sm:px-6">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          {/* Left: Branding & Courier Profile Identity */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-orange-500/15 border border-orange-500/30 text-orange-400 flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-white truncate">
                  {courierProfile?.full_name || currentUser.name}
                </span>
                <span className="font-mono text-[10px] text-orange-300 font-semibold bg-orange-950/80 px-2 py-0.5 rounded border border-orange-800/60">
                  {courierProfile?.courier_id_code || currentUser.employee_id || 'Courier'}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-400 truncate">
                <span className="truncate">{courierProfile?.fleet_partner_name || 'Verified Courier'}</span>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-400 font-medium">
                  {courierProfile?.avg_rating ? `⭐ ${courierProfile.avg_rating}` : 'No ratings yet'}
                </span>
              </div>
            </div>
          </div>

          {/* Right: Audio Chime Toggle & Online/Offline Switch */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsAudioMuted(!isAudioMuted)}
              title={isAudioMuted ? 'Unmute Sound Alerts' : 'Mute Sound Alerts'}
              className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 transition-colors cursor-pointer"
            >
              {isAudioMuted ? <VolumeX className="w-4 h-4 text-slate-500" /> : <Volume2 className="w-4 h-4 text-orange-400" />}
            </button>

            {/* Online / Offline Toggle Button */}
            <button
              type="button"
              onClick={handleToggleOnline}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl font-bold text-xs transition-all shadow-md cursor-pointer ${
                courierProfile?.is_online !== false
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-950/40'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-400 border border-slate-700'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  courierProfile?.is_online !== false ? 'bg-white animate-pulse' : 'bg-slate-500'
                }`}
              />
              <span>{courierProfile?.is_online !== false ? 'ONLINE' : 'OFFLINE'}</span>
            </button>

            {/* Logout Button */}
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                title="Log Out of Courier Portal"
                className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-rose-400 border border-slate-800 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      {loadError && (
        <div className="max-w-5xl mx-auto w-full px-4 pt-3">
          <div className="p-3.5 rounded-xl border bg-rose-950/80 border-rose-800 text-rose-200 text-xs font-medium flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              onClick={loadData}
              className="px-3 py-1 bg-rose-700 hover:bg-rose-600 text-white rounded-lg font-semibold cursor-pointer shrink-0"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Floating Feedback Banner */}
      {feedbackMessage && (
        <div className="max-w-5xl mx-auto w-full px-4 pt-3">
          <div
            className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 ${
              feedbackMessage.type === 'success'
                ? 'bg-emerald-950/80 border-emerald-800 text-emerald-200'
                : 'bg-rose-950/80 border-rose-800 text-rose-200'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {feedbackMessage.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              )}
              <span>{feedbackMessage.message}</span>
            </div>
            <button
              onClick={() => setFeedbackMessage(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Desktop / Tablet Sub-Navigation Strip */}
      <nav className="hidden md:block bg-slate-950/50 border-b border-slate-800/80 px-4">
        <div className="max-w-5xl mx-auto flex items-center gap-1 overflow-x-auto py-2 text-xs">
          {[
            { id: 'home', label: 'Dashboard Home' },
            { id: 'requests', label: `New Requests (${availableRequests.length})`, highlight: availableRequests.length > 0 },
            { id: 'active', label: `Active Deliveries (${activeDeliveries.length})`, highlight: activeDeliveries.length > 0 },
            { id: 'history', label: 'Delivery History' },
            { id: 'earnings', label: `Earnings & Fees (KES ${summary.today_earnings_kes.toLocaleString()})` },
            { id: 'notifications', label: `Notifications (${notifications.filter((n) => !n.is_read).length})` },
            { id: 'profile', label: 'Rider Profile' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => handleNavClick(item.id)}
              className={`px-3.5 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                currentSection === item.id
                  ? 'bg-orange-500 text-white font-bold shadow-xs'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <span>{item.label}</span>
              {item.highlight && (
                <span className="w-2 h-2 rounded-full bg-orange-300 animate-ping" />
              )}
            </button>
          ))}
        </div>
      </nav>

      {/* Main Body Container */}
      <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-5 flex-1 space-y-6">
        {/* ========================================================================= */}
        {/* 2. SUMMARY METRIC CARDS (REQUIREMENT 3) */}
        {/* ========================================================================= */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {/* 1. Available Requests */}
          <button
            onClick={() => handleNavClick('requests')}
            className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
              availableRequests.length > 0
                ? 'bg-gradient-to-br from-blue-950/80 to-slate-900 border-blue-500/50 hover:border-blue-400 shadow-lg shadow-blue-950/30'
                : 'bg-slate-950/80 border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="text-[11px] font-medium text-blue-400 flex items-center justify-between">
              <span>New Requests</span>
              {availableRequests.length > 0 && <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" />}
            </div>
            <div className="text-2xl font-bold font-mono text-white mt-1">
              {availableRequests.length}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">Ready for offer</div>
          </button>

          {/* 2. Accepted Deliveries */}
          <button
            onClick={() => handleNavClick('active')}
            className="p-3.5 rounded-xl border bg-slate-950/80 border-slate-800 hover:border-slate-700 text-left transition-all cursor-pointer"
          >
            <div className="text-[11px] font-medium text-purple-400">Accepted</div>
            <div className="text-2xl font-bold font-mono text-white mt-1">
              {activeDeliveries.length}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">On active queue</div>
          </button>

          {/* 3. Pickups Pending */}
          <button
            onClick={() => handleNavClick('active')}
            className="p-3.5 rounded-xl border bg-slate-950/80 border-slate-800 hover:border-slate-700 text-left transition-all cursor-pointer"
          >
            <div className="text-[11px] font-medium text-cyan-400">Pickups Pending</div>
            <div className="text-2xl font-bold font-mono text-white mt-1">
              {summary.pickups_pending_count}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">At pharmacy counter</div>
          </button>

          {/* 4. Out for Delivery */}
          <button
            onClick={() => handleNavClick('active')}
            className="p-3.5 rounded-xl border bg-slate-950/80 border-slate-800 hover:border-slate-700 text-left transition-all cursor-pointer"
          >
            <div className="text-[11px] font-medium text-orange-400">Out for Delivery</div>
            <div className="text-2xl font-bold font-mono text-white mt-1">
              {summary.out_for_delivery_count}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">In transit on route</div>
          </button>

          {/* 5. Completed Today */}
          <button
            onClick={() => handleNavClick('history')}
            className="p-3.5 rounded-xl border bg-slate-950/80 border-slate-800 hover:border-slate-700 text-left transition-all cursor-pointer"
          >
            <div className="text-[11px] font-medium text-emerald-400">Completed Today</div>
            <div className="text-2xl font-bold font-mono text-white mt-1">
              {summary.completed_today_count}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">POD verified</div>
          </button>

          {/* 6. Today's Delivery Earnings */}
          <button
            onClick={() => handleNavClick('earnings')}
            className="p-3.5 rounded-xl border bg-gradient-to-br from-emerald-950/60 to-slate-900 border-emerald-500/40 hover:border-emerald-400 text-left transition-all cursor-pointer shadow-md"
          >
            <div className="text-[11px] font-medium text-emerald-400">Today's Earnings</div>
            <div className="text-xl font-bold font-mono text-emerald-300 mt-1">
              KES {summary.today_earnings_kes.toLocaleString()}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">Net rider payout</div>
          </button>
        </section>

        {/* ========================================================================= */}
        {/* VIEW A: NEW DELIVERY REQUESTS (REQUIREMENT 4) */}
        {/* ========================================================================= */}
        {(currentSection === 'requests' || (currentSection === 'home' && availableRequests.length > 0)) && (
          <section className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-blue-400 animate-bounce" />
                <h2 className="text-base font-bold text-white">
                  Available Delivery Requests ({availableRequests.length})
                </h2>
              </div>
              <span className="text-xs text-slate-400 font-mono">Real-Time Dispatch Offers</span>
            </div>

            {availableRequests.length === 0 ? (
              <div className="p-8 bg-slate-950/60 rounded-2xl border border-slate-800 text-center space-y-2">
                <Package className="w-8 h-8 mx-auto text-slate-500" />
                <h3 className="text-sm font-semibold text-slate-300">No New Delivery Requests Right Now</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Keep your status set to <strong>ONLINE</strong>. You will automatically receive audible and visual alerts whenever a partner pharmacy packages an order for dispatch.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {availableRequests.map((task) => {
                  const feePayable = task.courier_fee_kes || Math.round((task.delivery_fee_kes || 150) * 0.85);
                  return (
                    <div
                      key={task.id}
                      className="p-5 rounded-2xl border-2 border-blue-500/60 bg-gradient-to-r from-slate-950 via-slate-900 to-blue-950/30 shadow-xl space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-1 rounded bg-blue-600 text-white font-mono font-bold text-xs uppercase tracking-wide">
                            {task.task_code || '#AC-ORDER'}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 font-mono font-semibold text-[11px] border border-slate-700">
                            {task.generic_package_ref || `PKG-${(task.task_code || task.id.slice(-6)).replace(/^#/, '')}`}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-800/80 text-cyan-300 border border-slate-700 text-[10px] font-bold uppercase">
                            Sealed Pharmacy Package
                          </span>
                          {task.tamper_seal_number && (
                            <span className="px-2 py-0.5 rounded bg-amber-950/80 text-amber-300 border border-amber-800/70 font-mono text-[10px] font-semibold">
                              Seal: {task.tamper_seal_number}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs text-slate-400">Payable Fee:</span>
                          <span className="text-lg font-bold font-mono tabular-nums text-emerald-400 bg-emerald-950/80 px-2.5 py-0.5 rounded border border-emerald-800/80">
                            KES {feePayable.toLocaleString()}
                          </span>
                        </div>
                      </div>

                      {/* Pickup & Drop-Off Itinerary + Generic Package Logistics */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                        {/* Step A: Pickup Pharmacy */}
                        <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1">
                              <Building2 className="w-3.5 h-3.5" />
                              <span>1. Pickup Pharmacy</span>
                            </span>
                            {task.pharmacy_code && (
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-800/60">
                                {task.pharmacy_code}
                              </span>
                            )}
                          </div>
                          <p className="font-bold text-slate-100 text-sm">{task.pharmacy_name || 'AfyaConnect Dispensary'}</p>
                          <p className="text-slate-400 flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            <span>{task.pharmacy_address || 'Nairobi Central'}</span>
                          </p>
                          {task.pharmacy_phone && (
                            <p className="text-slate-400 flex items-center gap-1 font-mono text-[11px]">
                              <Phone className="w-3 h-3 text-cyan-400 shrink-0" />
                              <span>{task.pharmacy_phone}</span>
                            </p>
                          )}
                        </div>

                        {/* Step B: Drop-off */}
                        <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 space-y-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-orange-400 flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5" />
                            <span>2. Customer Drop-Off Area</span>
                          </span>
                          <p className="font-bold text-slate-100 text-sm">{task.delivery_address}</p>
                          <p className="text-slate-400">
                            Recipient: <strong className="text-slate-200">{task.recipient_name}</strong> · Window: {task.delivery_window || 'Standard'}
                          </p>
                          <p className="text-slate-400 flex items-center gap-1 font-mono text-[11px]">
                            <Phone className="w-3 h-3 text-orange-400 shrink-0" />
                            <span>{task.masked_contact_phone || 'Masked Contact Relay Ready'}</span>
                          </p>
                        </div>
                      </div>

                      {/* Generic Package & POD Requirements (Zero Clinical Disclosure) */}
                      <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 text-xs space-y-1">
                        <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          <span className="flex items-center gap-1">
                            <Package className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Sealed Parcel Logistics ({task.item_count || 1} sealed package unit(s))</span>
                          </span>
                          {task.cold_chain_required && <span className="text-cyan-300">Cold Chain Handling</span>}
                        </div>
                        <p className="text-slate-300 text-[11px]">
                          POD Requirement: <strong className="text-slate-100">{task.pod_requirement || 'Customer 6-digit OTP or Supervisor Override'}</strong>
                          {(task.doorstep_instructions || task.delivery_notes) ? ` · Instructions: ${task.doorstep_instructions || task.delivery_notes}` : ''}
                        </p>
                      </div>

                      {/* Action Buttons: Large Touch Targets >= 44px */}
                      <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
                        <button
                          type="button"
                          disabled={isActionPending}
                          onClick={() => handleAcceptDelivery(task)}
                          className="w-full sm:flex-1 min-h-[48px] py-3 px-5 rounded-xl font-bold text-sm bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg shadow-emerald-950/50 flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.99]"
                        >
                          <CheckCircle2 className="w-5 h-5" />
                          <span>ACCEPT DELIVERY (KES {feePayable})</span>
                        </button>
                        <button
                          type="button"
                          disabled={isActionPending}
                          onClick={() => {
                            setSelectedTaskForAction(task);
                            setShowRejectModal(true);
                          }}
                          className="w-full sm:w-auto min-h-[48px] py-3 px-5 rounded-xl font-semibold text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                        >
                          <X className="w-4 h-4 text-rose-400" />
                          <span>REJECT OFFER</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ========================================================================= */}
        {/* VIEW B: MY ACTIVE DELIVERIES (GUIDED 5-STEP WORKFLOW - REQUIREMENTS 6 & 7) */}
        {/* ========================================================================= */}
        {(currentSection === 'active' || (currentSection === 'home' && activeDeliveries.length > 0)) && (
          <section className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <Truck className="w-5 h-5 text-orange-400" />
                <h2 className="text-base font-bold text-white">
                  My Active Deliveries ({activeDeliveries.length})
                </h2>
              </div>
              <span className="text-xs text-slate-400">Step-by-Step Guided Dispatch</span>
            </div>

            {activeDeliveries.length === 0 ? (
              <div className="p-8 bg-slate-950/60 rounded-2xl border border-slate-800 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500" />
                <h3 className="text-sm font-semibold text-slate-300">All Clear! No Active Deliveries</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  You currently have no active deliveries in transit. Check <strong>New Requests</strong> to accept available orders.
                </p>
                <button
                  onClick={() => handleNavClick('requests')}
                  className="mt-3 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  View Available Offers →
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                {activeDeliveries.map((task) => {
                  const isAccepted = task.status === 'accepted';
                  const isArrivedPickup = task.status === 'arrived_at_pickup';
                  const isOutForDelivery =
                    task.status === 'picked_up' ||
                    task.status === 'out_for_delivery' ||
                    task.status === 'pickup_verified';
                  const isArrivedCustomer = task.status === 'arrived_at_customer';
                  const feePayable = task.courier_fee_kes || Math.round((task.delivery_fee_kes || 150) * 0.85);

                  // Current Step: 1, 2, 3, 4, 5
                  const activeStepNumber = isAccepted ? 1 : isArrivedPickup ? 2 : isOutForDelivery ? 3 : isArrivedCustomer ? 4 : 5;

                  return (
                    <div
                      key={task.id}
                      className="bg-slate-950 rounded-2xl border border-slate-800 shadow-2xl p-5 sm:p-6 space-y-5"
                    >
                      {/* Top Header Card */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-sm text-white bg-slate-800 px-2.5 py-1 rounded">
                              {task.task_code || '#AC-ORDER'}
                            </span>
                            <span className="font-mono text-xs font-semibold text-blue-300 bg-blue-950/70 px-2 py-0.5 rounded border border-blue-800/60">
                              {task.generic_package_ref || `PKG-${(task.task_code || task.id.slice(-6)).replace(/^#/, '')}`}
                            </span>
                            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-orange-950 text-orange-300 border border-orange-800/80">
                              {task.status.replace(/_/g, ' ').toUpperCase()}
                            </span>
                            {task.cold_chain_required && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-800">
                                COLD CHAIN
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-400 mt-1">
                            Pharmacy: <strong className="text-slate-200">{task.pharmacy_name || 'AfyaConnect Dispensary'}</strong>
                            {task.pharmacy_code ? ` (${task.pharmacy_code})` : ''} · Tamper Seal:{' '}
                            <strong className="font-mono text-amber-300">{task.tamper_seal_number || 'SEAL-VALIDATED'}</strong>
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs text-slate-400">Agreed Courier Fee:</span>
                          <span className="text-lg font-bold font-mono tabular-nums text-emerald-400 bg-emerald-950 px-3 py-1 rounded-xl border border-emerald-800">
                            KES {feePayable.toLocaleString()}
                          </span>
                        </div>
                      </div>

                      {/* Delivery & Package Verification (Strict Non-Clinical Logistics Projection) */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 text-xs">
                        <div className="space-y-1.5">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1">
                            <Building2 className="w-3.5 h-3.5" />
                            <span>Collection Pharmacy</span>
                          </div>
                          <p className="font-bold text-white">
                            {task.pharmacy_name || 'AfyaConnect Dispensary'}{' '}
                            {task.pharmacy_code && (
                              <span className="font-mono text-[10px] text-cyan-300 bg-cyan-950 px-1.5 py-0.5 rounded ml-1">
                                {task.pharmacy_code}
                              </span>
                            )}
                          </p>
                          <p className="text-slate-400">{task.pharmacy_address || 'Dispensary Location'}</p>
                          {task.pharmacy_phone && (
                            <p className="text-slate-400 font-mono text-[11px]">Collection Desk: {task.pharmacy_phone}</p>
                          )}
                          <p className="text-[11px] text-slate-400">
                            Package Ref:{' '}
                            <strong className="font-mono text-slate-200">
                              {task.generic_package_ref || `PKG-${(task.task_code || task.id.slice(-6)).replace(/^#/, '')}`}
                            </strong>{' '}
                            · Sealed Pharmacy Package ({task.item_count || 1} unit(s))
                          </p>
                        </div>
                        <div className="space-y-1.5 md:border-l md:border-slate-800 md:pl-3">
                          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                            <span className="flex items-center gap-1">
                              <Package className="w-3.5 h-3.5" />
                              <span>DELIVERY &amp; PACKAGE VERIFICATION</span>
                            </span>
                            <span className="text-amber-300 font-mono">{task.tamper_seal_number || 'SEAL-VERIFIED'}</span>
                          </div>
                          <p className="text-slate-200">
                            Recipient: <strong>{task.recipient_name}</strong> ·{' '}
                            <span className="font-mono text-slate-300">{task.masked_contact_phone || '+254 7•• ••• 000'}</span>
                          </p>
                          <p className="text-slate-300">
                            Drop-off Address: <strong className="text-white">{task.delivery_address}</strong>
                          </p>
                          <p className="text-[11px] text-slate-400">
                            POD Requirement: <strong className="text-emerald-300">{task.pod_requirement || 'Customer 6-digit OTP or Supervisor Override'}</strong>
                          </p>
                          {(task.doorstep_instructions || task.delivery_notes) && (
                            <p className="text-[11px] text-amber-300/90">
                              Instructions: {task.doorstep_instructions || task.delivery_notes}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Visual 5-Step Progress Bar */}
                      <div className="p-3 bg-slate-900/80 rounded-xl border border-slate-800/80">
                        <div className="grid grid-cols-5 gap-1 text-center text-[10px] font-bold">
                          <div className={activeStepNumber >= 1 ? 'text-orange-400' : 'text-slate-600'}>
                            1. Accepted
                          </div>
                          <div className={activeStepNumber >= 2 ? 'text-orange-400' : 'text-slate-600'}>
                            2. At Pharmacy
                          </div>
                          <div className={activeStepNumber >= 3 ? 'text-orange-400' : 'text-slate-600'}>
                            3. Picked Up
                          </div>
                          <div className={activeStepNumber >= 4 ? 'text-orange-400' : 'text-slate-600'}>
                            4. In Transit
                          </div>
                          <div className={activeStepNumber >= 5 ? 'text-orange-400' : 'text-slate-600'}>
                            5. Delivered (POD)
                          </div>
                        </div>
                        <div className="h-1.5 w-full bg-slate-800 rounded-full mt-2 overflow-hidden flex">
                          <div
                            className={`bg-gradient-to-r from-orange-500 to-emerald-500 h-full transition-all duration-500 ${
                              activeStepNumber === 1
                                ? 'w-1/5'
                                : activeStepNumber === 2
                                ? 'w-2/5'
                                : activeStepNumber === 3
                                ? 'w-3/5'
                                : activeStepNumber === 4
                                ? 'w-4/5'
                                : 'w-full'
                            }`}
                          />
                        </div>
                      </div>

                      {/* STEP DETAILS & GUIDED ACTIONS */}
                      {/* STAGE 1: PROCEED TO PICKUP */}
                      {isAccepted && (
                        <div className="p-4 rounded-xl bg-cyan-950/20 border border-cyan-800/40 space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-cyan-300 uppercase tracking-wide">
                              STEP 1: PROCEED TO PICKUP PHARMACY
                            </span>
                            <span className="text-xs text-slate-400">Head to dispensary</span>
                          </div>
                          <div className="p-3 bg-slate-900 rounded-lg space-y-1 text-xs">
                            <p className="font-bold text-white text-sm">{task.pharmacy_name}</p>
                            <p className="text-slate-400">{task.pharmacy_address || 'Nairobi Central Dispensary'}</p>
                            <p className="text-slate-500">Pickup Note: Collect sealed package from dispensing pharmacist.</p>
                          </div>

                          <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
                            <a
                              href={`https://maps.google.com/?q=${encodeURIComponent(task.pharmacy_address || task.pharmacy_name || 'Nairobi')}`}
                              target="_blank"
                              rel="noreferrer"
                              className="w-full sm:flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 border border-slate-700"
                            >
                              <Navigation className="w-4 h-4 text-cyan-400" />
                              <span>Open Google Maps Directions</span>
                            </a>
                            <a
                              href={`tel:${task.pharmacy_phone || '+254700000000'}`}
                              className="w-full sm:w-auto min-h-[44px] py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 border border-slate-700"
                            >
                              <Phone className="w-4 h-4 text-emerald-400" />
                              <span>Call Pharmacy</span>
                            </a>
                          </div>

                          <div className="flex flex-col sm:flex-row items-center gap-2">
                            <button
                              type="button"
                              disabled={isActionPending}
                              onClick={() => handleArrivedAtPickup(task)}
                              className="w-full sm:flex-1 min-h-[48px] py-3 px-4 rounded-xl font-bold text-xs bg-cyan-600 hover:bg-cyan-500 text-white shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.99]"
                            >
                              <MapPin className="w-4 h-4" />
                              <span>I HAVE ARRIVED AT PHARMACY →</span>
                            </button>
                            <button
                              type="button"
                              disabled={isActionPending}
                              onClick={() => handleMarkPickedUp(task)}
                              className="w-full sm:flex-1 min-h-[48px] py-3 px-4 rounded-xl font-bold text-xs bg-indigo-600 hover:bg-indigo-500 text-white shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.99]"
                            >
                              <Package className="w-4 h-4" />
                              <span>MARK PICKED UP →</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* STAGE 2: AT PHARMACY - VERIFY PICKUP HANDOVER */}
                      {isArrivedPickup && (
                        <div className="p-4 rounded-xl bg-indigo-950/20 border border-indigo-800/40 space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-indigo-300 uppercase tracking-wide">
                              STEP 2: PHARMACIST HANDOVER &amp; PICKUP CONFIRMATION
                            </span>
                            <span className="text-xs text-indigo-400 font-mono">Counter Inspection</span>
                          </div>
                          <p className="text-xs text-slate-300 leading-relaxed">
                            Confirm package pickup directly once handed over by the pharmacist, or enter the <strong>4-digit Pickup Handover Code</strong> if provided.
                          </p>

                          <div className="flex flex-col sm:flex-row items-center gap-2">
                            <button
                              type="button"
                              disabled={isActionPending}
                              onClick={() => handleMarkPickedUp(task)}
                              className="w-full sm:flex-1 min-h-[48px] py-3 px-4 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-500 text-white shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all"
                            >
                              <Package className="w-4 h-4" />
                              <span>MARK PICKED UP →</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedTaskForAction(task);
                                setShowPickupVerifyModal(true);
                              }}
                              className="w-full sm:flex-1 min-h-[48px] py-3 px-4 rounded-xl font-bold text-xs bg-indigo-600 hover:bg-indigo-500 text-white shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all"
                            >
                              <Key className="w-4 h-4" />
                              <span>ENTER 4-DIGIT PICKUP CODE →</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* STAGE 3: OUT FOR DELIVERY IN TRANSIT */}
                      {isOutForDelivery && (
                        <div className="p-4 rounded-xl bg-orange-950/20 border border-orange-800/40 space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-orange-300 uppercase tracking-wide">
                              STEP 3: OUT FOR DELIVERY - HEADING TO CUSTOMER
                            </span>
                            <span className="text-xs text-orange-400 font-mono">In Transit</span>
                          </div>

                          <div className="p-3 bg-slate-900 rounded-lg space-y-1 text-xs">
                            <p className="font-bold text-white text-sm">Recipient: {task.recipient_name}</p>
                            <p className="text-slate-300 font-medium">Destination: {task.delivery_address}</p>
                            <p className="text-slate-400 font-mono">
                              Masked Contact: {task.masked_contact_phone || '+254 7•• ••• 000'}
                            </p>
                            {(task.doorstep_instructions || task.delivery_notes) && (
                              <p className="text-amber-300/80 pt-1">
                                Instructions: {task.doorstep_instructions || task.delivery_notes}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
                            <a
                              href={`https://maps.google.com/?q=${encodeURIComponent(task.delivery_address)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="w-full sm:flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 border border-slate-700"
                            >
                              <Navigation className="w-4 h-4 text-orange-400" />
                              <span>Navigate via Google Maps</span>
                            </a>
                            <button
                              type="button"
                              disabled={isActionPending}
                              onClick={() => handleMaskedCallRecipient(task)}
                              className="w-full sm:w-auto min-h-[44px] py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 border border-slate-700 cursor-pointer"
                            >
                              <Phone className="w-4 h-4 text-emerald-400" />
                              <span>Call Recipient (Masked Relay)</span>
                            </button>
                          </div>

                          <div className="flex flex-col sm:flex-row items-center gap-2">
                            <button
                              type="button"
                              disabled={isActionPending}
                              onClick={() => handleArrivedAtCustomer(task)}
                              className="w-full sm:flex-1 min-h-[48px] py-3 px-4 rounded-xl font-bold text-xs bg-orange-600 hover:bg-orange-500 text-white shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.99]"
                            >
                              <MapPin className="w-4 h-4" />
                              <span>I HAVE ARRIVED AT CUSTOMER DOORSTEP →</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedTaskForAction(task);
                                setShowPodModal(true);
                              }}
                              className="w-full sm:flex-1 min-h-[48px] py-3 px-4 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-500 text-white shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.99]"
                            >
                              <ShieldCheck className="w-4 h-4" />
                              <span>ENTER DELIVERY OTP &amp; COMPLETE →</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* STAGE 4: ARRIVED AT CUSTOMER - PROOF OF DELIVERY (POD) */}
                      {isArrivedCustomer && (
                        <div className="p-4 rounded-xl bg-emerald-950/20 border border-emerald-800/40 space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-emerald-300 uppercase tracking-wide">
                              STEP 4: PROOF OF DELIVERY (CUSTOMER OTP VERIFICATION)
                            </span>
                            <span className="text-xs text-emerald-400 font-mono">Mandatory POD</span>
                          </div>

                          <p className="text-xs text-slate-300 leading-relaxed">
                            Request the <strong>6-digit delivery OTP</strong> sent to <strong>{task.recipient_name}</strong>'s mobile phone or visible in their AfyaConnect Patient Portal.
                          </p>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedTaskForAction(task);
                              setShowPodModal(true);
                            }}
                            className="w-full min-h-[50px] py-3 px-5 rounded-xl font-bold text-sm bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-xl shadow-emerald-950/60 flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.99]"
                          >
                            <ShieldCheck className="w-5 h-5" />
                            <span>COMPLETE PROOF OF DELIVERY (ENTER OTP) →</span>
                          </button>
                        </div>
                      )}

                      {/* Footer Actions: Exception Reporting */}
                      <div className="pt-2 flex items-center justify-between text-xs text-slate-500 border-t border-slate-800/80">
                        <span>Encountering a delivery problem?</span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedTaskForAction(task);
                            setShowExceptionModal(true);
                          }}
                          className="text-rose-400 hover:text-rose-300 font-medium hover:underline cursor-pointer flex items-center gap-1"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Report Exception / Issue</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ========================================================================= */}
        {/* VIEW C: EARNINGS & FEES LEDGER (REQUIREMENT 9) */}
        {/* ========================================================================= */}
        {currentSection === 'earnings' && (
          <section className="space-y-6">
            <div className="bg-white rounded-2xl p-4 sm:p-5 text-slate-900">
              <RiderWalletView />
            </div>

            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-emerald-400" />
                <h2 className="text-base font-bold text-white">Delivery Fee Breakdown Log</h2>
              </div>
              <span className="text-xs text-slate-400">POD Credits</span>
            </div>

            {/* Earnings Metric Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800">
                <span className="text-xs text-slate-400 font-medium">Today's Earnings</span>
                <p className="text-2xl font-bold font-mono text-emerald-400 mt-1">
                  KES {summary.today_earnings_kes.toLocaleString()}
                </p>
                <span className="text-[10px] text-slate-500">Credited upon verified POD</span>
              </div>
              <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800">
                <span className="text-xs text-slate-400 font-medium">Pending Settlement</span>
                <p className="text-2xl font-bold font-mono text-amber-400 mt-1">
                  KES {summary.pending_payment_kes.toLocaleString()}
                </p>
                <span className="text-[10px] text-slate-500">Scheduled for weekly payout</span>
              </div>
              <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800">
                <span className="text-xs text-slate-400 font-medium">Paid Deliveries (All Time)</span>
                <p className="text-2xl font-bold font-mono text-blue-400 mt-1">
                  KES {summary.paid_deliveries_kes.toLocaleString()}
                </p>
                <span className="text-[10px] text-slate-500">Settled via M-PESA B2C</span>
              </div>
            </div>

            {/* Earnings Breakdown Table */}
            <div className="bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden">
              <div className="px-5 py-3.5 bg-slate-900/80 border-b border-slate-800 flex items-center justify-between">
                <span className="text-xs font-bold text-white">Completed Delivery Transactions</span>
                <span className="text-xs text-slate-400 font-mono">{earnings.length} Records</span>
              </div>

              {earnings.length === 0 ? (
                <div className="p-8 text-center text-slate-500 text-xs">
                  No delivery earnings records yet. Complete your first delivery assignment to start accumulating fees!
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-900/50 text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="py-2.5 px-4 font-semibold">Order</th>
                        <th className="py-2.5 px-4 font-semibold">Dispensary</th>
                        <th className="py-2.5 px-4 font-semibold">Destination</th>
                        <th className="py-2.5 px-4 font-semibold">Customer Fee</th>
                        <th className="py-2.5 px-4 font-semibold text-emerald-400">Rider Net Fee</th>
                        <th className="py-2.5 px-4 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {earnings.map((e) => (
                        <tr key={e.id} className="hover:bg-slate-900/40">
                          <td className="py-3 px-4 font-mono font-bold text-white">{e.order_code}</td>
                          <td className="py-3 px-4 text-slate-300">{e.pharmacy_name}</td>
                          <td className="py-3 px-4 text-slate-300 truncate max-w-[180px]">{e.delivery_area}</td>
                          <td className="py-3 px-4 text-slate-400 font-mono">KES {e.customer_delivery_fee_kes}</td>
                          <td className="py-3 px-4 font-mono font-bold text-emerald-400">
                            KES {e.net_courier_earnings_kes}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                e.payment_status === 'paid'
                                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                                  : 'bg-amber-950 text-amber-300 border border-amber-800'
                              }`}
                            >
                              {e.payment_status === 'paid' ? 'PAID' : 'PENDING'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}

        {/* ========================================================================= */}
        {/* VIEW D: DELIVERY HISTORY (REQUIREMENT 11) */}
        {/* ========================================================================= */}
        {currentSection === 'history' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-slate-400" />
                <h2 className="text-base font-bold text-white">Delivery History</h2>
              </div>
              <span className="text-xs text-slate-400 font-mono">{deliveryHistory.length} Completed / Archived</span>
            </div>

            {deliveryHistory.length === 0 ? (
              <div className="p-8 bg-slate-950/60 rounded-2xl border border-slate-800 text-center text-slate-500 text-xs">
                No archived or completed deliveries yet.
              </div>
            ) : (
              <div className="space-y-3">
                {deliveryHistory.map((task) => (
                  <div
                    key={task.id}
                    className="p-4 bg-slate-950 rounded-2xl border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-white">{task.task_code || '#AC-ORDER'}</span>
                        <span className="font-mono text-[11px] text-slate-300 bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
                          {task.generic_package_ref || `PKG-${(task.task_code || task.id.slice(-6)).replace(/^#/, '')}`}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            task.status === 'delivered'
                              ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                              : 'bg-rose-950 text-rose-300 border border-rose-800'
                          }`}
                        >
                          {task.status.toUpperCase()}
                        </span>
                        {task.customer_rating && (
                          <span className="text-amber-400 font-semibold flex items-center gap-0.5">
                            ⭐ {task.customer_rating}
                          </span>
                        )}
                      </div>
                      <p className="text-slate-300">
                        Pharmacy: <strong>{task.pharmacy_name || 'AfyaConnect Dispensary'}</strong>
                        {task.pharmacy_code ? ` (${task.pharmacy_code})` : ''} → Recipient:{' '}
                        <strong>{task.recipient_name}</strong> · {task.delivery_address}
                      </p>
                      <p className="text-slate-500 text-[11px]">
                        Delivered at: {task.delivered_at ? new Date(task.delivered_at).toLocaleString() : 'N/A'}
                        {task.tamper_seal_number ? ` · Seal: ${task.tamper_seal_number}` : ''}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-[10px] text-slate-500">Rider Fee Earned</span>
                      <p className="font-mono font-bold text-emerald-400 text-sm">
                        KES {task.courier_fee_kes || Math.round((task.delivery_fee_kes || 150) * 0.85)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ========================================================================= */}
        {/* VIEW E: NOTIFICATIONS */}
        {/* ========================================================================= */}
        {currentSection === 'notifications' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-orange-400" />
                <h2 className="text-base font-bold text-white">Dispatch Notifications</h2>
              </div>
              <span className="text-xs text-slate-400 font-mono">{notifications.length} Alerts</span>
            </div>

            {notifications.length === 0 ? (
              <div className="p-8 bg-slate-950/60 rounded-2xl border border-slate-800 text-center text-slate-500 text-xs">
                No notifications at this time.
              </div>
            ) : (
              <div className="space-y-2">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`p-3.5 rounded-xl border text-xs flex items-start justify-between gap-3 ${
                      !n.is_read ? 'bg-slate-900 border-orange-500/40 text-slate-200' : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    <div>
                      <p className="font-bold text-white text-xs">{n.title}</p>
                      <p className="text-slate-300 text-xs mt-0.5">{n.message}</p>
                      <span className="text-[10px] text-slate-500 mt-1 block">
                        {new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    {!n.is_read && (
                      <button
                        onClick={async () => {
                          await api.markCourierNotificationRead(n.id);
                          setNotifications(notifications.map((item) => (item.id === n.id ? { ...item, is_read: true } : item)));
                        }}
                        className="text-[11px] text-orange-400 hover:underline shrink-0 cursor-pointer"
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ========================================================================= */}
        {/* VIEW F: RIDER PROFILE */}
        {/* ========================================================================= */}
        {currentSection === 'profile' && (
          <section className="space-y-4 max-w-xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h2 className="text-base font-bold text-white">Courier Rider Profile</h2>
              <span className="text-xs text-emerald-400 font-semibold">Active &amp; Verified</span>
            </div>

            <div className="p-5 bg-slate-950 rounded-2xl border border-slate-800 space-y-4 text-xs">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-800">
                <div className="w-12 h-12 rounded-xl bg-orange-500/20 text-orange-400 flex items-center justify-center font-bold text-lg">
                  {courierProfile?.full_name ? courierProfile.full_name[0] : 'R'}
                </div>
                <div>
                  <h3 className="font-bold text-white text-sm">{courierProfile?.full_name || currentUser.name}</h3>
                  <p className="text-slate-400 font-mono">ID: {courierProfile?.courier_id_code || currentUser.employee_id}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="text-slate-500">Phone Number:</span>
                  <p className="font-semibold text-slate-200 mt-0.5">{courierProfile?.phone || currentUser.phone}</p>
                </div>
                <div>
                  <span className="text-slate-500">Email:</span>
                  <p className="font-semibold text-slate-200 mt-0.5">{courierProfile?.email || currentUser.email}</p>
                </div>
                <div>
                  <span className="text-slate-500">Vehicle Type:</span>
                  <p className="font-semibold text-slate-200 mt-0.5 uppercase">{courierProfile?.vehicle_type || 'Motorbike'}</p>
                </div>
                <div>
                  <span className="text-slate-500">Plate Number:</span>
                  <p className="font-mono font-bold text-slate-200 mt-0.5">{courierProfile?.vehicle_registration || 'Not registered'}</p>
                </div>
                <div>
                  <span className="text-slate-500">Operating Area:</span>
                  <p className="font-semibold text-slate-200 mt-0.5">{courierProfile?.operating_area || 'Not specified'}</p>
                </div>
                <div>
                  <span className="text-slate-500">Fleet Partner:</span>
                  <p className="font-semibold text-slate-200 mt-0.5">{courierProfile?.fleet_partner_name || 'Independent Courier'}</p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setShowPasswordModal(true)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Change Password
                </button>

                {onLogout && (
                  <button
                    type="button"
                    onClick={onLogout}
                    className="px-4 py-2 bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-850 rounded-xl text-xs font-semibold cursor-pointer flex items-center gap-1.5"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Log Out</span>
                  </button>
                )}
              </div>
            </div>
          </section>
        )}
      </main>

      {/* ========================================================================= */}
      {/* 3. MOBILE BOTTOM NAVIGATION (UBER EATS / GLOVO BOTTOM BAR) */}
      {/* ========================================================================= */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-slate-950/98 backdrop-blur-lg border-t border-slate-800 px-2 py-1.5 flex items-center justify-around text-[10px]">
        {[
          { id: 'home', label: 'Home', icon: <Truck className="w-5 h-5" /> },
          {
            id: 'requests',
            label: 'Requests',
            icon: <Bell className="w-5 h-5" />,
            badge: availableRequests.length > 0 ? availableRequests.length : undefined,
          },
          {
            id: 'active',
            label: 'Active',
            icon: <Package className="w-5 h-5" />,
            badge: activeDeliveries.length > 0 ? activeDeliveries.length : undefined,
          },
          { id: 'earnings', label: 'Earnings', icon: <DollarSign className="w-5 h-5" /> },
          { id: 'profile', label: 'Profile', icon: <User className="w-5 h-5" /> },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => handleNavClick(item.id)}
            className={`flex flex-col items-center justify-center py-1 px-3 rounded-xl transition-colors relative cursor-pointer ${
              currentSection === item.id ? 'text-orange-400 font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {item.icon}
            <span className="mt-0.5">{item.label}</span>
            {item.badge !== undefined && (
              <span className="absolute top-0 right-2 w-4 h-4 rounded-full bg-orange-500 text-white font-mono font-bold text-[9px] flex items-center justify-center">
                {item.badge}
              </span>
            )}
          </button>
        ))}
      </nav>

      {/* ========================================================================= */}
      {/* 4. MODALS: REJECTION, PICKUP CODE, POD (OTP), EXCEPTION, FIRST LOGIN */}
      {/* ========================================================================= */}

      {/* MODAL 1: REJECT OFFER MODAL */}
      {showRejectModal && selectedTaskForAction && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-slate-900 border border-slate-800 w-full p-6 space-y-4 animate-in fade-in zoom-in-95 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-bold text-white text-sm">Reject Delivery Offer</h3>
              <button onClick={() => setShowRejectModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-300">
              Please state why you are rejecting order <strong>{selectedTaskForAction.task_code}</strong>. The order will be returned to the dispatch queue for another courier.
            </p>

            <div className="space-y-2 text-xs">
              {[
                'Too far from pickup',
                'Unavailable at this time',
                'Vehicle mechanical problem',
                'Delivery area not covered',
                'Already handling another delivery',
                'Other reason',
              ].map((reason) => (
                <label
                  key={reason}
                  className="flex items-center gap-2.5 p-2.5 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer hover:border-slate-700"
                >
                  <input
                    type="radio"
                    name="reject_reason"
                    checked={rejectReason === reason}
                    onChange={() => setRejectReason(reason)}
                    className="text-orange-500 focus:ring-orange-500"
                  />
                  <span className="text-slate-200">{reason}</span>
                </label>
              ))}
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowRejectModal(false)}
                className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isActionPending}
                onClick={handleConfirmReject}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: 4-DIGIT PICKUP CODE VERIFICATION */}
      {showPickupVerifyModal && selectedTaskForAction && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-slate-900 border border-slate-800 w-full p-6 space-y-4 animate-in fade-in zoom-in-95 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-bold text-white text-sm">Dispensary Pickup Verification</h3>
              <button onClick={() => setShowPickupVerifyModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-cyan-300">{selectedTaskForAction.pharmacy_name}</span>
                <span className="font-mono text-[11px] text-slate-400">
                  {selectedTaskForAction.generic_package_ref || selectedTaskForAction.task_code}
                </span>
              </div>
              <p className="text-slate-300">
                Recipient: <strong>{selectedTaskForAction.recipient_name}</strong> · Seal:{' '}
                <strong className="font-mono text-amber-300">{selectedTaskForAction.tamper_seal_number || 'Check Bag'}</strong>
              </p>
              <p className="text-[11px] text-slate-400">
                Sealed Pharmacy Package · {selectedTaskForAction.item_count || 1} sealed unit(s)
              </p>
            </div>

            <p className="text-xs text-slate-300">
              Ask the dispensing pharmacist for the <strong>4-digit handover code</strong> for order{' '}
              <strong className="text-white">{selectedTaskForAction.task_code}</strong>.
            </p>

            <div>
              <label className="text-xs text-slate-400 block mb-1 font-semibold">Enter 4-Digit Pickup Code:</label>
              <input
                type="text"
                maxLength={6}
                value={pickupCodeInput}
                onChange={(e) => setPickupCodeInput(e.target.value)}
                placeholder="4-digit code"
                className="w-full text-center tracking-widest text-2xl font-mono py-3 bg-slate-950 border border-slate-700 rounded-xl text-white focus:outline-hidden focus:border-orange-500"
              />
              <p className="text-[11px] text-slate-500 mt-1">Pharmacist will release package upon code verification.</p>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPickupVerifyModal(false)}
                className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isActionPending}
                onClick={handleConfirmPickup}
                className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Confirm Pickup &amp; Depart →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: PROOF OF DELIVERY (CUSTOMER OTP) */}
      {showPodModal && selectedTaskForAction && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-slate-900 border border-slate-800 w-full p-6 space-y-4 animate-in fade-in zoom-in-95 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-bold text-white text-sm">Proof of Delivery (Mandatory POD)</h3>
              <button onClick={() => setShowPodModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Tab switch: Customer OTP vs Supervisor Alternative */}
            <div className="flex rounded-xl bg-slate-950 p-1 border border-slate-800 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setPodVerificationMode('customer_otp')}
                className={`flex-1 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  podVerificationMode === 'customer_otp'
                    ? 'bg-emerald-600 text-white font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Primary: Customer OTP
              </button>
              <button
                type="button"
                onClick={() => setPodVerificationMode('admin_override')}
                className={`flex-1 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  podVerificationMode === 'admin_override'
                    ? 'bg-amber-600 text-white font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Alternative Override
              </button>
            </div>

            {podVerificationMode === 'customer_otp' ? (
              <div className="space-y-3">
                <div className="p-2.5 bg-slate-950 rounded-xl border border-slate-800 text-[11px] space-y-0.5 text-slate-300">
                  <div>
                    Package Ref:{' '}
                    <strong className="font-mono text-white">
                      {selectedTaskForAction.generic_package_ref || selectedTaskForAction.task_code}
                    </strong>{' '}
                    · Pharmacy: <strong>{selectedTaskForAction.pharmacy_name}</strong>
                  </div>
                  <div>
                    Drop-off: <strong>{selectedTaskForAction.delivery_address}</strong> · Seal:{' '}
                    <strong className="font-mono text-amber-300">{selectedTaskForAction.tamper_seal_number || 'Verified'}</strong>
                  </div>
                </div>
                <p className="text-xs text-slate-300">
                  Customer <strong>{selectedTaskForAction.recipient_name}</strong> received or generated a 6-digit delivery OTP in their Patient Portal. Ask them for this code.
                </p>
                <div>
                  <label className="text-xs text-slate-400 block mb-1 font-semibold">Enter Customer 6-Digit OTP:</label>
                  <input
                    type="text"
                    maxLength={6}
                    value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value)}
                    placeholder="e.g. 123456"
                    className="w-full text-center tracking-widest text-2xl font-mono py-3 bg-slate-950 border border-slate-700 rounded-xl text-emerald-300 focus:outline-hidden focus:border-emerald-500"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <p className="text-amber-300 text-xs">
                  Alternative handover requires supervisor authorization. Privacy Rule: Do NOT photograph patients or prescriptions.
                </p>
                <div>
                  <label className="text-slate-400 block mb-1">Authorizing Supervisor / Admin Name *</label>
                  <input
                    type="text"
                    value={overrideSupervisorName}
                    onChange={(e) => setOverrideSupervisorName(e.target.value)}
                    placeholder="e.g. Dr. Olunga (Superintendent)"
                    className="w-full p-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Reason for Alternative Verification *</label>
                  <select
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    className="w-full p-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white"
                  >
                    <option value="Customer mobile network unavailable">Customer mobile network unavailable</option>
                    <option value="Direct caregiver authorized handover">Direct caregiver authorized handover</option>
                    <option value="Verified identity via National ID">Verified identity via National ID</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Actual Recipient Name</label>
                  <input
                    type="text"
                    value={recipientNameInput}
                    onChange={(e) => setRecipientNameInput(e.target.value)}
                    placeholder={selectedTaskForAction.recipient_name}
                    className="w-full p-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPodModal(false)}
                className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isActionPending}
                onClick={handleConfirmPod}
                className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold cursor-pointer shadow-lg shadow-emerald-950/50"
              >
                Verify POD &amp; Complete Delivery →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: REPORT DELIVERY EXCEPTION */}
      {showExceptionModal && selectedTaskForAction && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-slate-900 border border-slate-800 w-full p-6 space-y-4 animate-in fade-in zoom-in-95 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-bold text-white text-sm">Report Delivery Exception</h3>
              <button onClick={() => setShowExceptionModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-300">
              Log an operational exception on order <strong>{selectedTaskForAction.task_code}</strong>. The pharmacy administrator will be immediately alerted.
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-slate-400 block mb-1">Delivery Incident Category *</label>
                <select
                  value={exceptionReason}
                  onChange={(e) => setExceptionReason(e.target.value as DeliveryIncidentType)}
                  className="w-full p-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white"
                >
                  <option value="customer_unavailable">Customer Unavailable / Unreachable</option>
                  <option value="order_not_delivered">Order Not Delivered</option>
                  <option value="wrong_recipient">Wrong Recipient</option>
                  <option value="wrong_delivery_address">Wrong / Incomplete Delivery Address</option>
                  <option value="damaged_package">Damaged Package</option>
                  <option value="tampered_package">Tampered Package Seal</option>
                  <option value="missing_package">Missing Package</option>
                  <option value="delivery_delay">Delivery Delay (Traffic / Breakdown)</option>
                  <option value="courier_misconduct">Courier / Handover Conduct Escalation</option>
                </select>
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Supporting Field Notes *</label>
                <textarea
                  rows={3}
                  value={exceptionNotes}
                  onChange={(e) => setExceptionNotes(e.target.value)}
                  placeholder="Provide factual operational notes without recording clinical details..."
                  className="w-full p-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white resize-none"
                />
              </div>

              <div>
                <label className="text-slate-400 block mb-1">
                  Package Condition Photo (Optional — Exterior Packaging Only)
                </label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,application/pdf"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file || file.size > 5 * 1024 * 1024) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      setExceptionEvidenceUrl(reader.result as string);
                      setExceptionEvidenceName(file.name);
                      setExceptionEvidenceMime(file.type);
                    };
                    reader.readAsDataURL(file);
                  }}
                  className="w-full text-[11px] text-slate-300"
                />
                {exceptionEvidenceName && (
                  <p className="text-[11px] text-emerald-400 mt-1">Attached: {exceptionEvidenceName}</p>
                )}
                <p className="text-[10px] text-slate-500 mt-1">
                  Privacy notice: Do not photograph patient faces, IDs, or prescriptions.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowExceptionModal(false)}
                className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isActionPending}
                onClick={handleConfirmException}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Submit Exception Report
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: MANDATORY FIRST LOGIN PASSWORD RESET */}
      {showPasswordModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-slate-900 border border-slate-800 w-full p-6 space-y-4 animate-in fade-in zoom-in-95 shadow-2xl rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-800">
              <ShieldCheck className="w-5 h-5 text-orange-400" />
              <div>
                <h3 className="font-bold text-white text-sm">Security Requirement: Update Password</h3>
                <p className="text-[11px] text-slate-400">First-login credential reset (Kenya ODPC Guideline)</p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Welcome to the <strong>AfyaConnect Courier Portal</strong>! To protect delivery data, please set a personal confidential password before continuing.
            </p>

            <FormBannerError message={passwordForm.fieldErrors.form} />

            <form ref={passwordForm.formRef} noValidate onSubmit={handleSaveNewPassword} className="space-y-3 text-xs">
              <div>
                <label className="text-slate-400 block mb-1 font-semibold">New Password (at least 6 characters) *</label>
                <input
                  type="password"
                  name="new_password"
                  value={newPasswordInput}
                  onChange={(e) => {
                    setNewPasswordInput(e.target.value);
                    passwordForm.clearFieldError('new_password');
                  }}
                  placeholder="Enter new confidential password"
                  className={getInputErrorClass(
                    passwordForm.fieldErrors.new_password,
                    'w-full p-2.5 border rounded-xl text-white focus:border-orange-500 focus:outline-none',
                    'bg-slate-950 border-slate-700'
                  )}
                />
                <FormFieldError message={passwordForm.fieldErrors.new_password} />
              </div>

              <div>
                <label className="text-slate-400 block mb-1 font-semibold">Confirm New Password *</label>
                <input
                  type="password"
                  name="confirm_password"
                  value={confirmPasswordInput}
                  onChange={(e) => {
                    setConfirmPasswordInput(e.target.value);
                    passwordForm.clearFieldError('confirm_password');
                  }}
                  placeholder="Re-enter new password"
                  className={getInputErrorClass(
                    passwordForm.fieldErrors.confirm_password,
                    'w-full p-2.5 border rounded-xl text-white focus:border-orange-500 focus:outline-none',
                    'bg-slate-950 border-slate-700'
                  )}
                />
                <FormFieldError message={passwordForm.fieldErrors.confirm_password} />
              </div>

              <FormSubmitButton
                isSubmitting={passwordForm.isSubmitting}
                isSlow={passwordForm.isSlow}
                label="Save New Password & Enter Dashboard →"
                loadingLabel="Saving..."
                className="w-full min-h-[46px] py-2.5 bg-orange-600 hover:bg-orange-500 text-white rounded-xl font-bold text-xs shadow-md transition-colors cursor-pointer mt-2"
              />
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
