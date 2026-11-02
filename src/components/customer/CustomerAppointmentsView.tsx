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
} from 'lucide-react';
import { CustomerConsultation, UserSession } from '../../types';
import { api } from '../../services/api';

interface CustomerAppointmentsViewProps {
  currentUser: UserSession;
  onNavigate: (tabId: string) => void;
}

export const CustomerAppointmentsView: React.FC<CustomerAppointmentsViewProps> = ({
  currentUser,
  onNavigate,
}) => {
  const [consultations, setConsultations] = useState<CustomerConsultation[]>([]);
  const [activeFilter, setActiveFilter] = useState<'all' | 'scheduled' | 'completed'>('all');

  useEffect(() => {
    loadAppointments();
  }, [currentUser.id]);

  const loadAppointments = async () => {
    try {
      const data = await api.getCustomerConsultations(currentUser.id);
      setConsultations(data);
    } catch (err) {
      console.error('Failed to load appointments:', err);
    }
  };

  const filtered = consultations.filter((c) => {
    if (activeFilter === 'all') return true;
    return c.status === activeFilter;
  });

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-indigo-600" />
            My Healthcare Appointments
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Track scheduled virtual doctor consultations, clinical pharmacist reviews, and session summaries.
          </p>
        </div>

        <button
          onClick={() => onNavigate('consultations')}
          className="py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer self-start md:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Book New Appointment</span>
        </button>
      </div>

      <div className="flex gap-2">
        {(['all', 'scheduled', 'completed'] as const).map((filter) => (
          <button
            key={filter}
            onClick={() => setActiveFilter(filter)}
            className={`py-1.5 px-3.5 rounded-lg text-xs font-semibold capitalize cursor-pointer transition-all ${
              activeFilter === filter
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
            }`}
          >
            {filter} ({consultations.filter((c) => filter === 'all' || c.status === filter).length})
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="p-10 bg-white rounded-2xl border border-slate-200 text-center text-xs text-slate-500 space-y-2">
            <p>No appointments match this filter.</p>
            <button
              onClick={() => onNavigate('consultations')}
              className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
            >
              Browse healthcare professionals to book
            </button>
          </div>
        ) : (
          filtered.map((app) => (
            <div
              key={app.id}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900 text-sm">{app.professional_name}</span>
                  <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200">
                    {app.specialty}
                  </span>
                  <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                    app.status === 'scheduled' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'
                  }`}>
                    {app.status}
                  </span>
                </div>

                <div className="text-xs text-slate-600 flex items-center gap-3">
                  <span className="flex items-center gap-1 font-semibold text-slate-800">
                    <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                    {app.scheduled_date} at {app.scheduled_time}
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1">
                    {app.modality === 'video' && <Video className="w-3.5 h-3.5 text-indigo-600" />}
                    {app.modality === 'phone' && <Phone className="w-3.5 h-3.5 text-indigo-600" />}
                    {app.modality === 'chat' && <MessageSquare className="w-3.5 h-3.5 text-indigo-600" />}
                    {(app.modality || 'video').toUpperCase()}
                  </span>
                </div>

                <p className="text-xs text-slate-500">
                  <span className="font-medium">Chief Complaint:</span> {app.chief_complaint}
                </p>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-auto">
                {app.status === 'scheduled' ? (
                  <button
                    onClick={() => onNavigate('consultations')}
                    className="py-2 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-xs"
                  >
                    Launch Consultation Room
                  </button>
                ) : (
                  <div className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Completed &amp; Billed</span>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
