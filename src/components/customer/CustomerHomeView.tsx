import React, { useState, useEffect } from 'react';
import {
  HeartPulse,
  Pill,
  Upload,
  Search,
  Stethoscope,
  Calendar,
  AlertCircle,
  Clock,
  MapPin,
  ChevronRight,
  CheckCircle2,
  Bell,
  ArrowRight,
  ShieldCheck,
  CreditCard,
  User,
  Users,
  Activity,
  Plus,
} from 'lucide-react';
import {
  CustomerProfile,
  PharmacyTenant,
  PrescriptionUploadSubmission,
  PrescriptionTicket,
  CustomerConsultation,
  CustomerOrder,
  CustomerMedicationReminder,
  DeliveryTask,
  UserSession,
} from '../../types';
import { api } from '../../services/api';
import {
  deriveAuthoritativeLifecycleState,
  getCustomerLifecycleBadgeClass,
} from '../../utils/orderLifecycle';

interface CustomerHomeViewProps {
  customer: CustomerProfile | null;
  currentUser: UserSession;
  onNavigate: (tabId: string, options?: { rxMode?: 'upload' | 'history'; ticketId?: string; orderId?: string }) => void;
  onSelectPharmacy?: (pharmacy: PharmacyTenant) => void;
}

export const CustomerHomeView: React.FC<CustomerHomeViewProps> = ({
  customer,
  currentUser,
  onNavigate,
  onSelectPharmacy,
}) => {
  const [pharmacies, setPharmacies] = useState<PharmacyTenant[]>([]);
  const [prescriptions, setPrescriptions] = useState<PrescriptionUploadSubmission[]>([]);
  const [tickets, setTickets] = useState<PrescriptionTicket[]>([]);
  const [deliveryTasks, setDeliveryTasks] = useState<DeliveryTask[]>([]);
  const [consultations, setConsultations] = useState<CustomerConsultation[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [reminders, setReminders] = useState<CustomerMedicationReminder[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    loadHomeData();
  }, [currentUser.id]);

  const loadHomeData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [phList, rxList, tktRes, taskList, consultList, apptRes, orderList, reminderList] = await Promise.all([
        api.getCustomerPharmacies(),
        api.getCustomerPrescriptions(currentUser.id),
        api.getPrescriptionTickets(undefined, currentUser.id),
        api.getDeliveryTasks(),
        api.getCustomerConsultations(currentUser.id),
        api.getConsultationAppointments(currentUser.id),
        api.getCustomerOrders(currentUser.id),
        api.getCustomerReminders(currentUser.id),
      ]);

      setPharmacies(phList);
      setPrescriptions(rxList);
      setTickets(tktRes.tickets || []);
      setDeliveryTasks(Array.isArray(taskList) ? taskList : []);
      setConsultations(consultList);
      setAppointments(apptRes.appointments || []);
      setOrders(orderList);
      setReminders(reminderList);
    } catch (err) {
      console.error('[CustomerHome] Error loading home data:', err);
      setLoadError('Unable to connect to AfyaConnect services. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogDose = async (reminderId: string) => {
    try {
      await api.logCustomerDose(reminderId, new Date().toISOString(), true);
      setReminders((prev) =>
        prev.map((r) =>
          r.id === reminderId
            ? { ...r, dose_history: [...(r.dose_history || []), { timestamp: new Date().toISOString(), taken: true }] }
            : r
        )
      );
    } catch (err) {
      console.error('Failed to log dose:', err);
    }
  };

  // Combine PrescriptionTickets with legacy RxUploads and derive authoritative non-stale lifecycle status
  const rxRecords = React.useMemo(() => {
    const matchedRxIds = new Set<string>();
    const combined: Array<{
      id: string;
      ticketId: string;
      displayNumber: string;
      notes?: string;
      quotedPrice?: number;
      lifecycle: ReturnType<typeof deriveAuthoritativeLifecycleState>;
    }> = [];

    for (const t of tickets) {
      const rxMatch = prescriptions.find((p) => p.id === t.id || p.prescription_number === t.ticket_number);
      if (rxMatch) matchedRxIds.add(rxMatch.id);
      const ordMatch = orders.find((o) => o.id === t.order_id || o.ticket_id === t.id || o.prescription_id === t.id);
      const taskMatch = deliveryTasks.find(
        (d) =>
          d.id === t.delivery_task_id ||
          d.prescription_id === t.id ||
          (t.order_id && d.order_id === t.order_id)
      );
      const lifecycle = deriveAuthoritativeLifecycleState({
        ticket: t,
        order: ordMatch,
        deliveryTask: taskMatch,
        prescriptionUpload: rxMatch,
      });
      combined.push({
        id: t.id,
        ticketId: t.id,
        displayNumber: t.ticket_number || t.id,
        notes: t.customer_notes || (t.ticket_type === 'otc_order' ? `OTC Order (${t.order_items?.length || 1} items) · ${t.pharmacy_name}` : `${t.pharmacy_name} · ${t.delivery_type === 'collection' ? 'Pickup' : 'Delivery'}`),
        quotedPrice: t.quotation?.grand_total_kes || ordMatch?.total_amount,
        lifecycle,
      });
    }

    for (const rx of prescriptions) {
      if (matchedRxIds.has(rx.id)) continue;
      const ordMatch = orders.find((o) => o.prescription_id === rx.id || o.id === rx.id);
      const taskMatch = deliveryTasks.find((d) => d.prescription_id === rx.id || (ordMatch && d.order_id === ordMatch.id));
      const lifecycle = deriveAuthoritativeLifecycleState({
        prescriptionUpload: rx,
        order: ordMatch,
        deliveryTask: taskMatch,
      });
      combined.push({
        id: rx.id,
        ticketId: rx.id,
        displayNumber: rx.prescription_number || rx.id,
        notes: rx.customer_notes || 'Prescription uploaded for pharmacy dispensing',
        quotedPrice: rx.quoted_price,
        lifecycle,
      });
    }

    return combined;
  }, [tickets, prescriptions, orders, deliveryTasks]);

  const activePrescriptions = rxRecords.filter(
    (item) => !item.lifecycle.isCompleted && !item.lifecycle.isTerminal
  );

  const upcomingConsultations = [
    ...appointments
      .filter((a) => ['pending_payment', 'confirmed', 'awaiting_consultation', 'in_progress'].includes(a.status))
      .map((a) => ({
        id: a.id,
        professional_name: a.professional_name,
        specialty: a.professional_category,
        modality: a.consultation_mode,
        scheduled_date: a.scheduled_date,
        scheduled_time: a.scheduled_time,
      })),
    ...consultations.filter((c) => c.status === 'scheduled'),
  ];

  const unpaidOrders = orders.filter((o) => {
    const tktMatch = tickets.find((t) => t.id === o.ticket_id || t.order_id === o.id || t.id === o.prescription_id);
    const taskMatch = deliveryTasks.find((d) => d.order_id === o.id || d.id === o.delivery_task_id);
    const lifecycle = deriveAuthoritativeLifecycleState({ order: o, ticket: tktMatch, deliveryTask: taskMatch });
    return !lifecycle.isPaid && !lifecycle.isCompleted && !lifecycle.isTerminal;
  });
  const nearestPharmacies = pharmacies.slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-emerald-700 via-teal-700 to-slate-900 rounded-2xl p-6 sm:p-8 text-white shadow-lg relative overflow-hidden">
        <div className="relative z-10 max-w-2xl">
          <div className="flex items-center gap-2 mb-2 text-emerald-200 text-xs font-semibold uppercase tracking-wider">
            <HeartPulse className="w-4 h-4 text-emerald-300" />
            <span>AfyaConnect Unified Patient Portal</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Habari, {customer?.full_name || currentUser.name || 'Afya Patient'} 👋
          </h1>
          <p className="text-sm text-emerald-100 mt-2 leading-relaxed">
            Manage your prescriptions, consult certified Kenyan doctors, order medicines from verified local pharmacies, and keep your clinical vitals up to date.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              onClick={() => onNavigate('prescriptions', { rxMode: 'upload' })}
              className="py-2.5 px-4 bg-white text-emerald-900 hover:bg-emerald-50 rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-2 cursor-pointer"
            >
              <Upload className="w-4 h-4 text-emerald-600" />
              <span>Upload Prescription</span>
            </button>
            <button
              onClick={() => onNavigate('pharmacies')}
              className="py-2.5 px-4 bg-emerald-600/60 hover:bg-emerald-600 border border-emerald-400/40 text-white rounded-xl text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer"
            >
              <Search className="w-4 h-4" />
              <span>Find Nearby Pharmacy</span>
            </button>
            <button
              onClick={() => onNavigate('consultations')}
              className="py-2.5 px-4 bg-emerald-950/60 hover:bg-emerald-950 border border-emerald-700/50 text-white rounded-xl text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer"
            >
              <Stethoscope className="w-4 h-4 text-emerald-300" />
              <span>Book Virtual Doctor</span>
            </button>
          </div>
        </div>

        {/* Decorative background shape */}
        <div className="absolute right-0 bottom-0 translate-x-12 translate-y-12 w-64 h-64 bg-white/5 rounded-full pointer-events-none blur-2xl" />
      </div>

      {loadError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={loadHomeData}
            className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Quick Action Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <button
          onClick={() => onNavigate('prescriptions', { rxMode: 'upload' })}
          className="p-4 bg-white hover:bg-emerald-50/50 border border-slate-200 hover:border-emerald-300 rounded-xl transition-all shadow-xs text-left group cursor-pointer"
        >
          <div className="w-10 h-10 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
            <Upload className="w-5 h-5" />
          </div>
          <h4 className="text-xs font-bold text-slate-900">Upload Rx</h4>
          <p className="text-[11px] text-slate-500 mt-0.5">Photo or PDF quotation</p>
        </button>

        <button
          onClick={() => onNavigate('pharmacies')}
          className="p-4 bg-white hover:bg-emerald-50/50 border border-slate-200 hover:border-emerald-300 rounded-xl transition-all shadow-xs text-left group cursor-pointer"
        >
          <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
            <MapPin className="w-5 h-5" />
          </div>
          <h4 className="text-xs font-bold text-slate-900">Find Pharmacy</h4>
          <p className="text-[11px] text-slate-500 mt-0.5">Map &amp; verified stock</p>
        </button>

        <button
          onClick={() => onNavigate('order-medicine')}
          className="p-4 bg-white hover:bg-emerald-50/50 border border-slate-200 hover:border-emerald-300 rounded-xl transition-all shadow-xs text-left group cursor-pointer"
        >
          <div className="w-10 h-10 rounded-lg bg-teal-100 text-teal-700 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
            <Pill className="w-5 h-5" />
          </div>
          <h4 className="text-xs font-bold text-slate-900">Order Medicine</h4>
          <p className="text-[11px] text-slate-500 mt-0.5">OTC &amp; essentials</p>
        </button>

        <button
          onClick={() => onNavigate('consultations')}
          className="p-4 bg-white hover:bg-emerald-50/50 border border-slate-200 hover:border-emerald-300 rounded-xl transition-all shadow-xs text-left group cursor-pointer"
        >
          <div className="w-10 h-10 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
            <Stethoscope className="w-5 h-5" />
          </div>
          <h4 className="text-xs font-bold text-slate-900">Consultation</h4>
          <p className="text-[11px] text-slate-500 mt-0.5">Doctor, chat &amp; video</p>
        </button>

        <button
          onClick={() => onNavigate('vitals')}
          className="p-4 bg-white hover:bg-emerald-50/50 border border-slate-200 hover:border-emerald-300 rounded-xl transition-all shadow-xs text-left group cursor-pointer"
        >
          <div className="w-10 h-10 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
            <Activity className="w-5 h-5" />
          </div>
          <h4 className="text-xs font-bold text-slate-900">Log Vitals</h4>
          <p className="text-[11px] text-slate-500 mt-0.5">BP, sugar, pulse, BMI</p>
        </button>
      </div>

      {/* Main 2-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column (8 cols): Prescriptions, Reminders, Consultations */}
        <div className="lg:col-span-8 space-y-6">
          {/* Active Prescriptions Status */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Pill className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">Active Prescriptions</h3>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold border border-emerald-100">
                  {activePrescriptions.length} active
                </span>
              </div>
              <button
                onClick={() => onNavigate('prescriptions', { rxMode: 'history' })}
                className="text-xs text-emerald-700 hover:underline font-semibold flex items-center gap-1 cursor-pointer"
              >
                <span>View all</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="pt-3">
              {activePrescriptions.length === 0 ? (
                <div className="text-center py-6 text-slate-500 space-y-2">
                  <p className="text-xs">You have no pending prescription orders.</p>
                  <button
                    onClick={() => onNavigate('prescriptions', { rxMode: 'upload' })}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 hover:text-emerald-700 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Upload new prescription photo or slip</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {activePrescriptions.slice(0, 3).map((item) => (
                    <div
                      key={item.id}
                      onClick={() =>
                        onNavigate('prescriptions', { rxMode: 'history', ticketId: item.ticketId })
                      }
                      className="p-3.5 bg-slate-50 hover:bg-slate-100/80 rounded-xl border border-slate-200/80 flex items-center justify-between transition-colors cursor-pointer"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-800">{item.displayNumber}</span>
                          <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${getCustomerLifecycleBadgeClass(item.lifecycle.tone)}`}>
                            {item.lifecycle.customerLabel}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">
                          {item.notes || 'Prescription uploaded for pharmacy dispensing'}
                        </p>
                      </div>

                      <div className="text-right">
                        {item.quotedPrice ? (
                          <div className="text-xs font-bold text-slate-900">
                            KES {item.quotedPrice.toLocaleString()}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-500">Awaiting quotation</span>
                        )}
                        <span className="text-[10px] text-emerald-600 flex items-center justify-end gap-1 font-semibold mt-0.5">
                          <span>Details</span>
                          <ChevronRight className="w-3 h-3" />
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Today's Medication Reminder Schedule */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900">Today&apos;s Medication Schedule</h3>
              </div>
              <button
                onClick={() => onNavigate('records')}
                className="text-xs text-blue-700 hover:underline font-semibold cursor-pointer"
              >
                Manage Reminders
              </button>
            </div>

            <div className="pt-3">
              {reminders.length === 0 ? (
                <div className="p-4 bg-slate-50 rounded-xl text-center text-xs text-slate-500">
                  No active medication reminders configured. Add regular medicines from your health records.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {reminders.slice(0, 3).map((r) => {
                    const todayDoses = (r.dose_history || []).filter((d) =>
                      d.timestamp.startsWith(new Date().toISOString().split('T')[0])
                    );
                    const takenToday = todayDoses.length > 0;

                    return (
                      <div
                        key={r.id}
                        className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between"
                      >
                        <div>
                          <div className="font-semibold text-xs text-slate-900">{r.medication_name}</div>
                          <div className="text-[11px] text-slate-500">
                            {r.dosage} • {r.frequency} • {(r.timing_of_day || ['Morning']).join(', ')}
                          </div>
                        </div>

                        <button
                          onClick={() => handleLogDose(r.id)}
                          className={`py-1.5 px-3 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                            takenToday
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{takenToday ? 'Dose Taken' : 'Mark Taken'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Upcoming Consultations */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-indigo-600" />
                <h3 className="text-sm font-bold text-slate-900">Upcoming Appointments</h3>
              </div>
              <button
                onClick={() => onNavigate('appointments')}
                className="text-xs text-indigo-700 hover:underline font-semibold cursor-pointer"
              >
                View all
              </button>
            </div>

            <div className="pt-3">
              {upcomingConsultations.length === 0 ? (
                <div className="text-center py-5 text-slate-500 text-xs">
                  No upcoming appointments. Book a verified healthcare professional anytime.
                </div>
              ) : (
                <div className="space-y-3">
                  {upcomingConsultations.slice(0, 2).map((c) => (
                    <div
                      key={c.id}
                      className="p-3.5 bg-indigo-50/40 rounded-xl border border-indigo-100 flex items-center justify-between"
                    >
                      <div>
                        <div className="text-xs font-bold text-slate-900">{c.professional_name}</div>
                        <div className="text-[11px] text-indigo-800 font-medium">
                          {c.specialty} • {(c.modality || 'video').toUpperCase()}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {c.scheduled_date} at {c.scheduled_time}
                        </div>
                      </div>

                      <button
                        onClick={() => onNavigate('appointments')}
                        className="py-1.5 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        Join Room
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column (4 cols): Profile Snapshot, Nearest Pharmacies, Unpaid Orders */}
        <div className="lg:col-span-4 space-y-6">
          {/* Health Profile Card */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
              <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center text-sm">
                {(customer?.full_name || currentUser.name || 'P')[0]}
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-900">{customer?.full_name || currentUser.name}</h4>
                <p className="text-[11px] font-mono text-emerald-700">ID: {customer?.customer_id || 'Patient Account'}</p>
              </div>
            </div>

            <div className="pt-3 space-y-2 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Location:</span>
                <span className="font-medium text-slate-900">
                  {customer?.county ? `${customer.county}${customer.town ? `, ${customer.town}` : ''}` : 'Location not set'}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Known Allergies:</span>
                <span className="font-semibold text-rose-600">
                  {customer?.allergies?.length ? customer.allergies.join(', ') : 'None Recorded'}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Chronic Illness:</span>
                <span className="font-medium text-slate-900">
                  {customer?.chronic_conditions?.length ? customer.chronic_conditions.join(', ') : 'None'}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>SHA / Insurance:</span>
                <span className="font-medium text-slate-900">{customer?.sha_number || 'Not Linked'}</span>
              </div>
            </div>

            <div className="pt-4 mt-3 border-t border-slate-100">
              <button
                onClick={() => onNavigate('profile')}
                className="w-full py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-lg text-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5"
              >
                <User className="w-3.5 h-3.5" />
                <span>Manage Profile &amp; Dependants</span>
              </button>
            </div>
          </div>

          {/* Outstanding Unpaid Invoices */}
          {unpaidOrders.length > 0 && (
            <div className="bg-amber-50 rounded-xl border border-amber-200 p-4 shadow-xs">
              <div className="flex items-center gap-2 text-amber-900 font-bold text-xs mb-2">
                <AlertCircle className="w-4 h-4 text-amber-600" />
                <span>Outstanding Orders ({unpaidOrders.length})</span>
              </div>
              <p className="text-xs text-amber-800 mb-3">
                You have unpaid orders awaiting SasaPay / M-Pesa checkout.
              </p>
              <button
                onClick={() => onNavigate('orders', { orderId: unpaidOrders[0]?.id })}
                className="w-full py-2 px-3 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Pay via M-Pesa Now</span>
              </button>
            </div>
          )}

          {/* Nearest Verified Pharmacies Preview */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-emerald-600" />
                <h4 className="text-xs font-bold text-slate-900">Nearby Pharmacies</h4>
              </div>
              <button
                onClick={() => onNavigate('pharmacies')}
                className="text-xs text-emerald-700 hover:underline font-semibold cursor-pointer"
              >
                View Map
              </button>
            </div>

            <div className="pt-3 space-y-3">
              {nearestPharmacies.map((ph) => (
                <div
                  key={ph.id}
                  onClick={() => {
                    onSelectPharmacy?.(ph);
                    onNavigate('order-medicine');
                  }}
                  className="p-3 bg-slate-50 hover:bg-emerald-50/50 rounded-xl border border-slate-200 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-slate-900">{ph.name}</span>
                    <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                      Open Now
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-2">
                    <span>{ph.county || 'Location not set'}</span>
                    <span>•</span>
                    <span>Delivery: KES {ph.delivery_fee ?? 0}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
