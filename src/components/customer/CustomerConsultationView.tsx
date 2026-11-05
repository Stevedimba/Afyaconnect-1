import React, { useState, useEffect } from 'react';
import {
  Stethoscope,
  MessageSquare,
  Phone,
  Video,
  Calendar,
  Clock,
  ShieldCheck,
  Send,
  Star,
  CheckCircle2,
  AlertCircle,
  FileText,
  User,
  ChevronRight,
  X,
  CreditCard,
  Sparkles,
  Bell,
  Info,
} from 'lucide-react';
import {
  HealthcareProfessional,
  CustomerConsultation,
  CustomerProfile,
  UserSession,
} from '../../types';
import { api } from '../../services/api';

interface CustomerConsultationViewProps {
  customer: CustomerProfile | null;
  currentUser: UserSession;
  onNavigate: (tabId: string) => void;
}

export const CustomerConsultationView: React.FC<CustomerConsultationViewProps> = ({
  customer,
  currentUser,
  onNavigate,
}) => {
  const [professionals, setProfessionals] = useState<HealthcareProfessional[]>([]);
  const [consultations, setConsultations] = useState<CustomerConsultation[]>([]);
  const [selectedSpecialty, setSelectedSpecialty] = useState<string>('All');
  const [activeBookingDoctor, setActiveBookingDoctor] = useState<HealthcareProfessional | null>(null);
  const [activeConsultationRoom, setActiveConsultationRoom] = useState<CustomerConsultation | null>(null);

  // Booking form state
  const [bookingDate, setBookingDate] = useState('2026-11-02');
  const [bookingTime, setBookingTime] = useState('10:00 AM');
  const [bookingModality, setBookingModality] = useState<'chat' | 'phone' | 'video'>('chat');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [isBooking, setIsBooking] = useState(false);
  const [bookingNotice, setBookingNotice] = useState<string | null>(null);

  // Chat message state inside active consultation room
  const [chatMessage, setChatMessage] = useState('');
  const [isSendingMessage, setIsSendingMessage] = useState(false);

  // Coming Soon Early Access Waitlist State
  const [hasJoinedWaitlist, setHasJoinedWaitlist] = useState<boolean>(() => {
    return localStorage.getItem(`afya_telehealth_waitlist_${currentUser.id}`) === 'true';
  });
  const [waitlistFeedback, setWaitlistFeedback] = useState<string | null>(null);

  const handleJoinWaitlist = () => {
    setHasJoinedWaitlist(true);
    localStorage.setItem(`afya_telehealth_waitlist_${currentUser.id}`, 'true');
    setWaitlistFeedback('✓ You have been placed on the priority early-access list! You will receive an SMS and email notification immediately when clinical bookings go live.');
    setTimeout(() => setWaitlistFeedback(null), 6000);
  };

  useEffect(() => {
    loadConsultationData();
  }, [currentUser.id]);

  const loadConsultationData = async () => {
    try {
      const [profs, consults] = await Promise.all([
        api.getCustomerProfessionals().catch(() => []),
        api.getCustomerConsultations(currentUser.id).catch(() => []),
      ]);
      setProfessionals(profs);
      setConsultations(consults);
    } catch (err) {
      console.error('Failed to load professionals:', err);
    }
  };

  const handleBookConsultation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBookingDoctor) return;

    setIsBooking(true);
    try {
      const newConsultation = await api.bookCustomerConsultation({
        customer_id: currentUser.id,
        customer_name: customer?.full_name || currentUser.name,
        professional_id: activeBookingDoctor.id,
        professional_name: activeBookingDoctor.name,
        specialty: activeBookingDoctor.specialty,
        scheduled_date: bookingDate,
        scheduled_time: bookingTime,
        modality: bookingModality,
        chief_complaint: chiefComplaint || 'Routine medical checkup and consultation.',
        fee_amount: activeBookingDoctor.consultation_fee,
      });

      setConsultations((prev) => [newConsultation, ...prev]);
      setActiveBookingDoctor(null);
      setChiefComplaint('');
      setBookingNotice(`Consultation booked with ${activeBookingDoctor.name} for ${bookingDate} at ${bookingTime}.`);
      setTimeout(() => setBookingNotice(null), 5000);
    } catch (err: any) {
      console.error('Booking failed:', err);
    } finally {
      setIsBooking(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConsultationRoom || !chatMessage.trim()) return;

    setIsSendingMessage(true);
    try {
      const updated = await api.sendConsultationMessage(
        activeConsultationRoom.id,
        currentUser.id,
        customer?.full_name || currentUser.name,
        chatMessage.trim()
      );
      setActiveConsultationRoom(updated);
      setConsultations((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c))
      );
      setChatMessage('');
    } catch (err) {
      console.error('Failed to send message:', err);
    } finally {
      setIsSendingMessage(false);
    }
  };

  const specialties = [
    'All',
    'General Practitioner (Doctor)',
    'Clinical Pharmacist',
    'Clinical Officer',
    'Nutritionist & Dietitian',
    'Mental Health & Psychologist',
  ];

  const filteredDoctors = professionals.filter((p) => {
    if (selectedSpecialty === 'All') return true;
    return p.specialty.toLowerCase().includes(selectedSpecialty.toLowerCase().split(' ')[0]);
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Stethoscope className="w-5 h-5 text-indigo-600" />
            Consult Licensed Healthcare Professionals
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Connect with certified doctors, clinical pharmacists, and healthcare specialists across Kenya via encrypted chat, phone, or video.
          </p>
        </div>

        {consultations.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-600">Your Consultations:</span>
            <span className="px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-900 text-xs font-bold">
              {consultations.length} Active
            </span>
          </div>
        )}
      </div>

      {/* FEATURE COMING SOON BANNER */}
      <div className="relative overflow-hidden rounded-2xl border-2 border-amber-400 bg-gradient-to-br from-amber-50 via-orange-50/60 to-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-sm ring-4 ring-amber-100">
              <Sparkles className="w-6 h-6 animate-pulse" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-black uppercase tracking-wider shadow-2xs">
                  Coming Soon
                </span>
                <span className="text-xs font-bold text-amber-950 uppercase tracking-wide">
                  Telemedicine &amp; Specialist Virtual Care
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
                Online Doctor &amp; Clinical Pharmacist Consultations Launching Soon
              </h3>
              <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
                Direct online consultations, encrypted video sessions, and digital prescription synchronization with 
                KMPDC-registered physicians and PPB-licensed clinical pharmacists are in final regulatory readiness. 
                Full booking and live teleconsultations will be available shortly.
              </p>
            </div>
          </div>

          <div className="shrink-0 flex flex-col items-start sm:items-end gap-1.5">
            <button
              type="button"
              onClick={handleJoinWaitlist}
              disabled={hasJoinedWaitlist}
              className={`px-4 py-2.5 rounded-xl font-bold text-xs transition-all flex items-center gap-2 cursor-pointer shadow-xs ${
                hasJoinedWaitlist
                  ? 'bg-emerald-600 text-white cursor-default'
                  : 'bg-amber-600 hover:bg-amber-700 text-white hover:shadow-md'
              }`}
            >
              <Bell className="w-4 h-4" />
              <span>{hasJoinedWaitlist ? '✓ Added to Priority Waitlist' : 'Notify Me When Available'}</span>
            </button>
            <span className="text-[10px] text-slate-500">
              {hasJoinedWaitlist ? 'You will be notified via SMS' : 'Be first to access virtual clinics'}
            </span>
          </div>
        </div>

        {waitlistFeedback && (
          <div className="p-3 bg-emerald-100/80 border border-emerald-300 rounded-xl text-xs text-emerald-950 font-semibold flex items-center gap-2 animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{waitlistFeedback}</span>
          </div>
        )}

        {/* Feature Highlights Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-amber-200/60 text-xs">
          <div className="flex items-center gap-2 p-2 bg-white/80 rounded-xl border border-amber-200/50">
            <Video className="w-4 h-4 text-amber-600 shrink-0" />
            <span className="text-slate-800 font-medium">Encrypted Video, Voice &amp; Chat Clinics</span>
          </div>
          <div className="flex items-center gap-2 p-2 bg-white/80 rounded-xl border border-amber-200/50">
            <FileText className="w-4 h-4 text-amber-600 shrink-0" />
            <span className="text-slate-800 font-medium">Instant Digital e-Prescriptions to Dispenser</span>
          </div>
          <div className="flex items-center gap-2 p-2 bg-white/80 rounded-xl border border-amber-200/50">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="text-slate-800 font-medium">100% KMPDC &amp; PPB Verified Practitioners</span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-500 pt-1">
          <div className="flex items-center gap-1.5 italic">
            <Info className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>For urgent medical emergencies, call Kenya Red Cross Toll-Free 1199 or visit the nearest casualty.</span>
          </div>
          <span className="font-mono text-[10px] text-amber-800 font-semibold bg-amber-100 px-2 py-0.5 rounded">
            Stage: Regulatory Compliance Testing
          </span>
        </div>
      </div>

      {bookingNotice && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{bookingNotice}</span>
        </div>
      )}

      {/* Specialty Filter Buttons */}
      <div className="flex flex-wrap gap-2">
        {specialties.map((spec) => (
          <button
            key={spec}
            onClick={() => setSelectedSpecialty(spec)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              selectedSpecialty === spec
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200'
            }`}
          >
            {spec}
          </button>
        ))}
      </div>

      {/* Directory of Professionals */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredDoctors.map((doc) => (
          <div
            key={doc.id}
            className="bg-white rounded-2xl border border-slate-200 hover:border-indigo-300 p-5 shadow-xs flex flex-col justify-between transition-all space-y-4"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="w-12 h-12 rounded-xl bg-indigo-100 text-indigo-800 font-bold flex items-center justify-center text-sm shadow-inner">
                  {doc.name.split(' ')[1]?.[0] || 'D'}
                </div>
                <div className="text-right">
                  <div className="flex items-center gap-1.5 justify-end">
                    <span className="text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5 rounded-full">
                      Coming Soon
                    </span>
                    <span className="text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-emerald-600" />
                      Verified
                    </span>
                  </div>
                  <div className="text-xs font-extrabold text-slate-900 mt-1">
                    KES {(doc.consultation_fee ?? doc.fee_kes ?? 0).toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="mt-3">
                <h4 className="font-bold text-slate-900 text-sm">{doc.name}</h4>
                <p className="text-xs text-indigo-700 font-medium">{doc.specialty}</p>
                <p className="text-[11px] font-mono text-slate-400 mt-0.5">Licence: {doc.license_number}</p>
              </div>

              <p className="text-xs text-slate-600 mt-2 line-clamp-2">{doc.bio}</p>

              <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <div className="flex items-center gap-1 text-amber-600 font-semibold">
                  <Star className="w-3.5 h-3.5 fill-amber-500" />
                  <span>{doc.rating}</span>
                </div>
                <div>{doc.years_experience} yrs exp</div>
                <div>{doc.languages.join(', ')}</div>
              </div>
            </div>

            <button
              onClick={() => setActiveBookingDoctor(doc)}
              className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs transition-colors shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Book Appointment (KES {(doc.consultation_fee ?? doc.fee_kes ?? 0).toLocaleString()})</span>
            </button>
          </div>
        ))}
      </div>

      {/* ACTIVE CONSULTATION SESSIONS LIST */}
      {consultations.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Clock className="w-4 h-4 text-indigo-600" />
            Your Scheduled Consultations
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {consultations.map((c) => (
              <div
                key={c.id}
                className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between"
              >
                <div>
                  <div className="text-xs font-bold text-slate-900">{c.professional_name}</div>
                  <div className="text-[11px] text-indigo-700 font-medium">{c.specialty}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {c.scheduled_date} at {c.scheduled_time} • {(c.modality || 'video').toUpperCase()}
                  </div>
                </div>

                <button
                  onClick={() => setActiveConsultationRoom(c)}
                  className="py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold cursor-pointer shadow-xs"
                >
                  Enter Workspace →
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* BOOKING MODAL */}
      {activeBookingDoctor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl animate-in fade-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Schedule Consultation</h3>
                <p className="text-xs text-slate-500">With {activeBookingDoctor.name}</p>
              </div>
              <button onClick={() => setActiveBookingDoctor(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block">Early Access Scheduling (Coming Soon)</span>
                <span className="text-[11px] text-amber-800">
                  Selecting your slot reserves your priority in {activeBookingDoctor.name}'s virtual clinic schedule. You will receive an SMS confirmation once clinical activation goes live.
                </span>
              </div>
            </div>

            <form onSubmit={handleBookConsultation} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Appointment Date</label>
                  <input
                    type="date"
                    value={bookingDate}
                    onChange={(e) => setBookingDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Time Slot</label>
                  <select
                    value={bookingTime}
                    onChange={(e) => setBookingTime(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                  >
                    <option value="09:00 AM">09:00 AM</option>
                    <option value="10:00 AM">10:00 AM</option>
                    <option value="11:30 AM">11:30 AM</option>
                    <option value="02:00 PM">02:00 PM</option>
                    <option value="04:00 PM">04:00 PM</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Preferred Modality</label>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setBookingModality('chat')}
                    className={`p-2 rounded-lg border text-center font-semibold cursor-pointer ${
                      bookingModality === 'chat'
                        ? 'bg-indigo-50 border-indigo-600 text-indigo-900'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <MessageSquare className="w-4 h-4 mx-auto mb-1 text-indigo-600" />
                    Secure Chat
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookingModality('phone')}
                    className={`p-2 rounded-lg border text-center font-semibold cursor-pointer ${
                      bookingModality === 'phone'
                        ? 'bg-indigo-50 border-indigo-600 text-indigo-900'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <Phone className="w-4 h-4 mx-auto mb-1 text-indigo-600" />
                    Phone Call
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookingModality('video')}
                    className={`p-2 rounded-lg border text-center font-semibold cursor-pointer ${
                      bookingModality === 'video'
                        ? 'bg-indigo-50 border-indigo-600 text-indigo-900'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <Video className="w-4 h-4 mx-auto mb-1 text-indigo-600" />
                    Video Call
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Reason for Consultation / Symptoms
                </label>
                <textarea
                  rows={3}
                  value={chiefComplaint}
                  onChange={(e) => setChiefComplaint(e.target.value)}
                  placeholder="Describe your current symptoms, how long they have persisted, and any medications taken..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:border-indigo-600"
                  required
                />
              </div>

              <div className="p-3 bg-indigo-50 rounded-xl text-xs flex justify-between items-center text-indigo-900 font-bold">
                <span>Total Consultation Fee:</span>
                <span>KES {(activeBookingDoctor.consultation_fee ?? activeBookingDoctor.fee_kes ?? 0).toLocaleString()}</span>
              </div>

              <button
                type="submit"
                disabled={isBooking}
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold rounded-xl text-xs shadow-xs cursor-pointer"
              >
                {isBooking ? 'Confirming...' : 'Confirm Appointment & Pay via M-Pesa'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* INTERACTIVE CONSULTATION WORKSPACE MODAL */}
      {activeConsultationRoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl flex flex-col h-[85vh]">
            {/* Top Bar */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-indigo-100 text-indigo-800 font-bold flex items-center justify-center">
                  {activeConsultationRoom.professional_name[3] || 'D'}
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">{activeConsultationRoom.professional_name}</h3>
                  <p className="text-xs text-indigo-700">{activeConsultationRoom.specialty} • Live Session</p>
                </div>
              </div>

              <button
                onClick={() => setActiveConsultationRoom(null)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* If video modality, show video placeholder canvas */}
            {activeConsultationRoom.modality === 'video' && (
              <div className="h-44 bg-slate-900 rounded-xl relative overflow-hidden flex items-center justify-center text-white shrink-0">
                <div className="text-center space-y-2">
                  <Video className="w-8 h-8 mx-auto text-indigo-400 animate-pulse" />
                  <p className="text-xs font-semibold">HD WebRTC Video Room Encrypted</p>
                  <p className="text-[11px] text-slate-400">Doctor joined from Nairobi Medical Centre</p>
                </div>
              </div>
            )}

            {/* Chat Thread Messages */}
            <div className="flex-1 overflow-y-auto space-y-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
              <div className="text-center text-[11px] text-slate-400 py-1">
                🔒 End-to-end encrypted under Kenya Data Protection Act, 2019
              </div>

              {activeConsultationRoom.messages.map((msg) => {
                const isMe = msg.sender_id === currentUser.id;

                return (
                  <div key={msg.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                    <div className="text-[10px] text-slate-400 mb-0.5 px-1">{msg.sender_name}</div>
                    <div
                      className={`max-w-[75%] p-3 rounded-2xl text-xs leading-relaxed ${
                        isMe
                          ? 'bg-indigo-600 text-white rounded-tr-none'
                          : 'bg-white border border-slate-200 text-slate-800 rounded-tl-none shadow-xs'
                      }`}
                    >
                      {msg.text}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Message Input Box */}
            <form onSubmit={handleSendMessage} className="flex gap-2 shrink-0">
              <input
                type="text"
                value={chatMessage}
                onChange={(e) => setChatMessage(e.target.value)}
                placeholder="Type your health question or symptoms..."
                className="flex-1 px-4 py-2.5 border border-slate-300 rounded-xl text-xs focus:border-indigo-600 focus:outline-none"
              />
              <button
                type="submit"
                disabled={isSendingMessage || !chatMessage.trim()}
                className="py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs cursor-pointer flex items-center gap-1.5"
              >
                <Send className="w-4 h-4" />
                <span>Send</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
