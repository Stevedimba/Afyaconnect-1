import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Clock,
  Video,
  Phone,
  MessageSquare,
  User,
  CheckCircle2,
  XCircle,
  Plus,
  Building2,
  Briefcase,
  ExternalLink,
  Bell,
} from 'lucide-react';
import { CustomerConsultation, ConsultationAppointment, UserSession, CustomerNotificationItem } from '../../types';
import { api } from '../../services/api';

interface CustomerAppointmentsViewProps {
  currentUser: UserSession;
  onNavigate: (tabId: string) => void;
}

export const CustomerAppointmentsView: React.FC<CustomerAppointmentsViewProps> = ({
  currentUser,
  onNavigate,
}) => {
  const [appointments, setAppointments] = useState<ConsultationAppointment[]>([]);
  const [legacyConsultations, setLegacyConsultations] = useState<CustomerConsultation[]>([]);
  const [videoAlerts, setVideoAlerts] = useState<CustomerNotificationItem[]>([]);
  const [activeFilter, setActiveFilter] = useState<'all' | 'upcoming' | 'completed' | 'cancelled'>('all');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    loadAppointments();
  }, [currentUser.id]);

  const loadAppointments = async () => {
    setLoadError(null);
    try {
      const [newRes, legacyData, notifs] = await Promise.all([
        api.getConsultationAppointments(currentUser.id),
        api.getCustomerConsultations(currentUser.id),
        api.getCustomerNotifications(currentUser.id),
      ]);
      setAppointments(newRes.appointments || []);
      setLegacyConsultations(legacyData || []);
      const unreadVideo = (notifs || []).filter(
        (n: any) => !(n.is_read ?? n.read ?? false) && (n.category === 'appointment' || /video|meeting link/i.test(n.title || ''))
      );
      setVideoAlerts(unreadVideo);
    } catch (err) {
      console.error('Failed to load appointments:', err);
      setLoadError('Unable to connect to AfyaConnect services. Please check your connection and try again.');
    }
  };

  const handleCancel = async (apptId: string) => {
    setActionError(null);
    try {
      const res = await api.updateConsultationStatus(
        apptId,
        { status: 'cancelled', cancellation_reason: 'Cancelled by patient' },
        currentUser.id
      );
      setAppointments((prev) => prev.map((a) => (a.id === apptId ? res.appointment : a)));
    } catch (err: any) {
      setActionError(err.message || 'Unable to cancel appointment');
    }
  };

  const combined = [
    ...appointments.map((a) => ({
      id: a.id,
      isModern: true,
      number: a.appointment_number,
      professional_name: a.professional_name,
      specialty: a.professional_category,
      facility_name: a.facility_name,
      scheduled_date: a.scheduled_date,
      scheduled_time: a.scheduled_time,
      modality: a.consultation_mode,
      status: a.status,
      chief_complaint: a.reason_notes || 'Clinical consultation',
      fee_kes: a.fee_kes,
      corporate_client_name: a.corporate_client_name,
      corporate_covered_kes: a.corporate_covered_kes,
      customer_copay_kes: a.customer_copay_kes,
      customer_summary: a.customer_summary,
      video_room_url: a.video_room_url,
      video_platform: a.video_platform,
      video_instructions: a.video_instructions,
      payment_reference: a.payment_reference,
    })),
    ...legacyConsultations.map((c) => ({
      id: c.id,
      isModern: false,
      number: c.id.slice(0, 10),
      professional_name: c.professional_name,
      specialty: c.specialty,
      facility_name: 'AfyaConnect Clinic',
      scheduled_date: c.scheduled_date,
      scheduled_time: c.scheduled_time,
      modality: c.modality || 'video',
      status: c.status === 'scheduled' ? 'confirmed' : c.status,
      chief_complaint: c.chief_complaint,
      fee_kes: c.fee_amount ?? c.fee_kes ?? 0,
      corporate_client_name: undefined,
      corporate_covered_kes: 0,
      customer_copay_kes: c.fee_amount ?? c.fee_kes ?? 0,
      customer_summary: undefined,
      video_room_url: undefined,
      video_platform: undefined,
      video_instructions: undefined,
      payment_reference: undefined,
    })),
  ];

  const isUpcoming = (st: string) =>
    ['pending_payment', 'pending_payment_verification', 'payment_rejected', 'confirmed', 'awaiting_consultation', 'in_progress', 'rescheduled', 'scheduled'].includes(st);

  const filtered = combined.filter((c) => {
    if (activeFilter === 'all') return true;
    if (activeFilter === 'upcoming') return isUpcoming(c.status);
    if (activeFilter === 'completed') return c.status === 'completed';
    if (activeFilter === 'cancelled') return c.status === 'cancelled' || c.status === 'no_show';
    return true;
  });

  return (
    <div className="space-y-6">
      {videoAlerts.length > 0 && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-emerald-950">
            <Bell className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">{videoAlerts[0].title}</div>
              <div className="text-emerald-800">{videoAlerts[0].message}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('my-consultations')}
            className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Go to Consultation
          </button>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-emerald-600" />
            <span>My Healthcare Appointments</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Track scheduled in-person clinic visits, phone, video, and chat consultations across verified AfyaConnect centres.
          </p>
        </div>

        <button
          onClick={() => onNavigate('consultations')}
          className="py-2 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer self-start md:self-auto whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Book New Appointment</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(['all', 'upcoming', 'completed', 'cancelled'] as const).map((filter) => {
          const count = combined.filter((c) => {
            if (filter === 'all') return true;
            if (filter === 'upcoming') return isUpcoming(c.status);
            if (filter === 'completed') return c.status === 'completed';
            return c.status === 'cancelled' || c.status === 'no_show';
          }).length;
          return (
            <button
              key={filter}
              onClick={() => setActiveFilter(filter)}
              className={`py-1.5 px-3.5 rounded-lg text-xs font-semibold capitalize cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                activeFilter === filter
                  ? 'bg-slate-900 text-white'
                  : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
              }`}
            >
              {filter} ({count})
            </button>
          );
        })}
      </div>

      {loadError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={loadAppointments}
            className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {actionError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center justify-between gap-3">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError(null)} className="font-semibold cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="p-10 bg-white rounded-xl border border-slate-200 text-center text-xs text-slate-500 space-y-2">
            <p>{activeFilter === 'all' ? 'No consultations recorded yet.' : 'No appointments match this filter.'}</p>
            <button
              onClick={() => onNavigate('consultations')}
              className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
            >
              Browse verified healthcare professionals
            </button>
          </div>
        ) : (
          filtered.map((app) => (
            <div
              key={app.id}
              className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-bold text-slate-900">{app.number}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-bold text-slate-900 text-sm">{app.professional_name}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-slate-600 font-medium">{app.specialty}</span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`font-bold uppercase text-[11px] ${
                      app.status === 'completed'
                        ? 'text-emerald-700'
                        : app.status === 'pending_payment' || app.status === 'pending_payment_verification'
                        ? 'text-amber-700'
                        : app.status === 'cancelled' || app.status === 'payment_rejected'
                        ? 'text-rose-700'
                        : 'text-blue-700'
                    }`}
                  >
                    {app.status.replace(/_/g, ' ')}
                  </span>
                </div>

                <div className="text-xs text-slate-600 flex flex-wrap items-center gap-3">
                  <span className="flex items-center gap-1 font-semibold text-slate-800 tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    {app.scheduled_date} at {app.scheduled_time}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="flex items-center gap-1 uppercase font-medium">
                    {app.modality === 'video' && <Video className="w-3.5 h-3.5 text-slate-500" />}
                    {app.modality === 'phone' && <Phone className="w-3.5 h-3.5 text-slate-500" />}
                    {app.modality === 'chat' && <MessageSquare className="w-3.5 h-3.5 text-slate-500" />}
                    {app.modality === 'physical' && <Building2 className="w-3.5 h-3.5 text-slate-500" />}
                    {app.modality}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{app.facility_name}</span>
                  {app.corporate_client_name && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-700 font-medium flex items-center gap-1">
                        <Briefcase className="w-3 h-3" />
                        {app.corporate_client_name}
                      </span>
                    </>
                  )}
                </div>

                <p className="text-xs text-slate-500">
                  <span className="font-medium">Reason:</span> {app.chief_complaint}
                </p>
                {app.video_instructions && app.modality === 'video' && (
                  <p className="text-[11px] text-emerald-700">
                    Meeting Notes ({app.video_platform || 'Video'}): {app.video_instructions}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
                {app.modality === 'video' &&
                  ['confirmed', 'awaiting_consultation', 'in_progress'].includes(app.status) &&
                  app.video_room_url && (
                    <a
                      href={app.video_room_url}
                      target="_blank"
                      rel="noreferrer"
                      className="py-2 px-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>JOIN CONSULTATION</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                <button
                  onClick={() => onNavigate('my-consultations')}
                  className="py-2 px-4 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg text-xs cursor-pointer whitespace-nowrap shrink-0"
                >
                  {app.status === 'completed'
                    ? 'View Clinical Summary'
                    : app.status === 'payment_rejected'
                    ? 'Resubmit Payment'
                    : 'Open Consultation Room'}
                </button>
                {app.isModern && isUpcoming(app.status) && (
                  <button
                    onClick={() => handleCancel(app.id)}
                    className="py-2 px-3 border border-slate-300 hover:bg-slate-50 text-slate-700 font-medium rounded-lg text-xs cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
