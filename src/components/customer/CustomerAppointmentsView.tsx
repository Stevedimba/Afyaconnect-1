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
} from 'lucide-react';
import { CustomerConsultation, ConsultationAppointment, UserSession } from '../../types';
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
  const [activeFilter, setActiveFilter] = useState<'all' | 'upcoming' | 'completed' | 'cancelled'>('all');

  useEffect(() => {
    loadAppointments();
  }, [currentUser.id]);

  const loadAppointments = async () => {
    try {
      const [newRes, legacyData] = await Promise.all([
        api.getConsultationAppointments(currentUser.id).catch(() => ({ appointments: [] })),
        api.getCustomerConsultations(currentUser.id).catch(() => []),
      ]);
      setAppointments(newRes.appointments || []);
      setLegacyConsultations(legacyData || []);
    } catch (err) {
      console.error('Failed to load appointments:', err);
    }
  };

  const handleCancel = async (apptId: string) => {
    try {
      const res = await api.updateConsultationStatus(
        apptId,
        { status: 'cancelled', cancellation_reason: 'Cancelled by patient' },
        currentUser.id
      );
      setAppointments((prev) => prev.map((a) => (a.id === apptId ? res.appointment : a)));
    } catch (err: any) {
      alert(err.message || 'Unable to cancel appointment');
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
    })),
  ];

  const isUpcoming = (st: string) => ['pending_payment', 'confirmed', 'awaiting_consultation', 'in_progress', 'rescheduled', 'scheduled'].includes(st);

  const filtered = combined.filter((c) => {
    if (activeFilter === 'all') return true;
    if (activeFilter === 'upcoming') return isUpcoming(c.status);
    if (activeFilter === 'completed') return c.status === 'completed';
    if (activeFilter === 'cancelled') return c.status === 'cancelled' || c.status === 'no_show';
    return true;
  });

  return (
    <div className="space-y-6">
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

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="p-10 bg-white rounded-xl border border-slate-200 text-center text-xs text-slate-500 space-y-2">
            <p>No appointments match this filter.</p>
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
                        : app.status === 'pending_payment'
                        ? 'text-amber-700'
                        : app.status === 'cancelled'
                        ? 'text-rose-700'
                        : 'text-blue-700'
                    }`}
                  >
                    {app.status.replace('_', ' ')}
                  </span>
                </div>

                <div className="text-xs text-slate-600 flex flex-wrap items-center gap-3">
                  <span className="flex items-center gap-1 font-semibold text-slate-800">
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
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
                <button
                  onClick={() => onNavigate('my-consultations')}
                  className="py-2 px-4 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg text-xs cursor-pointer whitespace-nowrap shrink-0"
                >
                  {app.status === 'completed' ? 'View Clinical Summary' : 'Open Consultation Room'}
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
