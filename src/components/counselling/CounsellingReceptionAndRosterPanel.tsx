import React, { useEffect, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  CreditCard,
  HeartHandshake,
  RefreshCw,
  SlidersHorizontal,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  CentrePatientRegistration,
  CounsellorAllocationRecord,
  CounsellorDutyRosterRecord,
  CounsellorDutyStatus,
  PatientCheckInRecord,
  PharmacyTenant,
  ProfessionalProfile,
} from '../../types';
import { api } from '../../services/api';
import { useCentreRbac } from '../../context/CentreRbacContext';
import { emitAppToast, sanitizeFriendlyErrorMessage } from '../../hooks/useCreateForm';

interface CounsellingReceptionAndRosterPanelProps {
  facility: PharmacyTenant;
  professionals: ProfessionalProfile[];
  initialMode?: 'reception' | 'roster';
}

const SPECIALISATIONS = [
  'Anxiety and stress',
  'Depression support',
  'Trauma-informed counselling',
  'Grief and bereavement',
  'Relationship counselling',
  'Marriage counselling',
  'Family counselling',
  'Adolescent and youth counselling',
  "Women's mental health support",
  "Men's mental health support",
  'GBV psychosocial support',
  'Substance use support',
  'Workplace stress',
  'Parenting support',
  'General psychosocial support',
];

export const CounsellingReceptionAndRosterPanel: React.FC<CounsellingReceptionAndRosterPanelProps> = ({
  facility,
  professionals,
  initialMode = 'reception',
}) => {
  const { context: rbacContext } = useCentreRbac();
  const roleCode = rbacContext?.role_code || 'centre_admin';
  const canApproveWaiver = ['centre_owner', 'centre_admin', 'centre_finance_officer', 'admin', 'clinical_director', 'clinical_counselling_manager'].includes(roleCode);

  const [subTab, setSubTab] = useState<'reception' | 'roster'>(initialMode);
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState<Record<string, number>>({});
  const [checkins, setCheckins] = useState<PatientCheckInRecord[]>([]);
  const [rosters, setRosters] = useState<CounsellorDutyRosterRecord[]>([]);
  const [allocations, setAllocations] = useState<CounsellorAllocationRecord[]>([]);

  // Check-in walk-in / existing client
  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState<CentrePatientRegistration[]>([]);
  const [showCheckInModal, setShowCheckInModal] = useState(false);
  const [checkInForm, setCheckInForm] = useState({
    patient_id: '',
    patient_name: '',
    requested_service: 'Individual Counselling Session',
    preferred_practitioner_id: '',
    payment_method: 'mpesa',
    payment_reference: '',
    amount_due_kes: '2500',
    amount_paid_kes: '0',
  });

  // Preferences modal (§7.4)
  const [prefClient, setPrefClient] = useState<{ id: string; name: string } | null>(null);
  const [prefForm, setPrefForm] = useState({
    selection_mode: 'no_preference' as 'specific_counsellor' | 'previous_preferred_counsellor' | 'next_available_qualified' | 'no_preference',
    preferred_counsellor_id: '',
    preferred_gender: 'No preference' as 'Male' | 'Female' | 'No preference' | 'Prefer not to disclose',
    preferred_age_bracket: 'No preference' as '20-30' | '31-40' | '41-50' | 'Above 50' | 'No preference' | 'Prefer not to disclose',
    preferred_languages: ['English'] as string[],
    specialisations: [] as string[],
    communication_style: '',
    cultural_understanding: '',
    faith_sensitive_counselling: '',
    accessibility_requirements: '',
  });

  // Preferred Unavailable Substitute Decision modal (§7.6)
  const [substitutePrompt, setSubstitutePrompt] = useState<{
    checkin_id: string;
    preferred_counsellor: any;
    message: string;
    qualified_alternatives: any[];
  } | null>(null);
  const [selectedSubId, setSelectedSubId] = useState('');
  const [reassignReason, setReassignReason] = useState('');

  // Duty Roster Edit Modal (§7.7)
  const [showRosterModal, setShowRosterModal] = useState(false);
  const [rosterForm, setRosterForm] = useState({
    counsellor_id: professionals[0]?.id || '',
    gender: 'Female' as 'Male' | 'Female' | 'Other',
    age_bracket: '31-40' as '20-30' | '31-40' | '41-50' | 'Above 50',
    languages: 'English, Kiswahili',
    specialisations: ['Anxiety and stress', 'Depression support'] as string[],
    working_hours_start: '08:00',
    working_hours_end: '17:00',
    max_daily_sessions: '8',
    duty_status: 'Available' as CounsellorDutyStatus,
    physical: true,
    video: true,
    phone: true,
    chat: true,
  });

  // Payment validation modal
  const [paymentTarget, setPaymentTarget] = useState<PatientCheckInRecord | null>(null);
  const [payForm, setPayForm] = useState({ payment_method: 'mpesa', payment_reference: '', amount_paid_kes: '', approve_waiver: false });

  useEffect(() => {
    setSubTab(initialMode);
  }, [initialMode]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [recRes, rosRes] = await Promise.all([
        api.getCounsellingReceptionDashboard(facility.id),
        api.getCounsellorDutyRoster(facility.id),
      ]);
      setMetrics(recRes.metrics || {});
      setCheckins(recRes.checkins || []);
      setAllocations(recRes.allocations || []);
      setRosters(rosRes.rosters || []);
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [facility.id]);

  const handleSearchClients = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQ.trim()) return;
    const res = await api.searchDuplicatePatients(facility.id, { q: searchQ.trim() });
    setSearchResults((res.matches || []).map((m) => m.patient));
  };

  const openPreferencesModal = async (clientId: string, clientName: string) => {
    setPrefClient({ id: clientId, name: clientName });
    try {
      const res = await api.getCounsellingClientPreference(facility.id, clientId);
      if (res.preference) {
        setPrefForm({
          selection_mode: res.preference.selection_mode,
          preferred_counsellor_id: res.preference.preferred_counsellor_id || '',
          preferred_gender: res.preference.preferred_gender,
          preferred_age_bracket: res.preference.preferred_age_bracket,
          preferred_languages: res.preference.preferred_languages || ['English'],
          specialisations: res.preference.specialisations || [],
          communication_style: res.preference.optional_preferences?.communication_style || '',
          cultural_understanding: res.preference.optional_preferences?.cultural_understanding || '',
          faith_sensitive_counselling: res.preference.optional_preferences?.faith_sensitive_counselling || '',
          accessibility_requirements: res.preference.optional_preferences?.accessibility_requirements || '',
        });
      }
    } catch {
      // keep defaults
    }
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prefClient) return;
    await api.saveCounsellingClientPreference(facility.id, prefClient.id, {
      selection_mode: prefForm.selection_mode,
      preferred_counsellor_id: prefForm.preferred_counsellor_id || undefined,
      preferred_gender: prefForm.preferred_gender,
      preferred_age_bracket: prefForm.preferred_age_bracket,
      preferred_languages: prefForm.preferred_languages,
      specialisations: prefForm.specialisations,
      optional_preferences: {
        communication_style: prefForm.communication_style || undefined,
        cultural_understanding: prefForm.cultural_understanding || undefined,
        faith_sensitive_counselling: prefForm.faith_sensitive_counselling || undefined,
        accessibility_requirements: prefForm.accessibility_requirements || undefined,
      },
    });
    emitAppToast('Counsellor preferences saved confidentially.', 'success');
    setPrefClient(null);
  };

  const handleRunAllocation = async (chk: PatientCheckInRecord) => {
    try {
      const res = await api.allocateCounsellor(facility.id, {
        checkin_id: chk.id,
        selected_counsellor_id: chk.preferred_practitioner_id || undefined,
      });
      if (res.preferred_unavailable) {
        setSubstitutePrompt({
          checkin_id: chk.id,
          preferred_counsellor: res.preferred_counsellor,
          message: res.message,
          qualified_alternatives: res.qualified_alternatives || [],
        });
        setSelectedSubId(res.qualified_alternatives?.[0]?.counsellor_id || '');
        setReassignReason('');
        return;
      }
      emitAppToast(`Allocated ${res.allocation?.assigned_counsellor_name || 'Counsellor'} and dispatched notification.`, 'success');
      loadAll();
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    }
  };

  const handleSubstituteChoice = async (choice: 'accepted_substitute' | 'waiting_for_preferred' | 'rescheduled') => {
    if (!substitutePrompt) return;
    try {
      await api.allocateCounsellor(facility.id, {
        checkin_id: substitutePrompt.checkin_id,
        client_choice_if_preferred_unavailable: choice,
        substitute_counsellor_id: choice === 'accepted_substitute' ? selectedSubId : undefined,
        reassignment_reason: choice === 'accepted_substitute' ? (reassignReason || 'Client accepted available qualified substitute') : undefined,
      });
      emitAppToast(`Client selection recorded (${choice.replace(/_/g, ' ')}).`, 'success');
      setSubstitutePrompt(null);
      loadAll();
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    }
  };

  const handleSaveRoster = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.updateCounsellorDutyRoster(facility.id, {
        counsellor_id: rosterForm.counsellor_id,
        gender: rosterForm.gender,
        age_bracket: rosterForm.age_bracket,
        languages: rosterForm.languages.split(',').map((s) => s.trim()).filter(Boolean),
        specialisations: rosterForm.specialisations,
        working_hours_start: rosterForm.working_hours_start,
        working_hours_end: rosterForm.working_hours_end,
        max_daily_sessions: Number(rosterForm.max_daily_sessions || 8),
        duty_status: rosterForm.duty_status,
        channel_availability: {
          physical: rosterForm.physical,
          video: rosterForm.video,
          phone: rosterForm.phone,
          chat: rosterForm.chat,
        },
      });
      emitAppToast('Counsellor duty roster & public profile updated.', 'success');
      setShowRosterModal(false);
      loadAll();
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    }
  };

  return (
    <div className="space-y-5 text-xs">
      {/* Sub-navigation */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Physical Counselling Reception, Client Preferences &amp; Duty Roster (§7)
          </h2>
          <p className="text-[11px] text-slate-500">
            Receptionist-first workflow for physical sessions (Check-In → Preferences → Payment Validation → 8-Priority Allocation). Private notes stay strictly hidden.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('reception')}
            className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${subTab === 'reception' ? 'bg-slate-900 text-white' : 'border border-slate-200 text-slate-700'}`}
          >
            Counselling Reception &amp; Allocation
          </button>
          <button
            type="button"
            onClick={() => setSubTab('roster')}
            className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${subTab === 'roster' ? 'bg-slate-900 text-white' : 'border border-slate-200 text-slate-700'}`}
          >
            Duty Roster &amp; Profiles ({rosters.length})
          </button>
          <button type="button" onClick={loadAll} className="px-2.5 py-1.5 border border-slate-200 rounded-lg font-semibold cursor-pointer">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {subTab === 'reception' && (
        <div className="space-y-4">
          {/* 13 Counselling Reception Metrics (§7.2) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {[
              { label: "Today's Appts", value: metrics.todays_appointments ?? 0 },
              { label: 'Checked-In', value: metrics.checked_in_clients ?? 0 },
              { label: 'Walk-Ins', value: metrics.walk_ins ?? 0 },
              { label: 'Payment Pending', value: metrics.payment_pending ?? 0 },
              { label: 'Awaiting Assignment', value: metrics.awaiting_assignment ?? 0 },
              { label: 'Available Counsellors', value: metrics.available_counsellors ?? 0 },
              { label: 'In Session / Done', value: `${metrics.in_session_clients ?? 0} / ${metrics.completed_sessions ?? 0}` },
            ].map((m) => (
              <div key={m.label} className="bg-white border border-slate-200 rounded-xl p-3">
                <p className="text-[10px] font-semibold uppercase text-slate-500 truncate">{m.label}</p>
                <p className="text-lg font-bold text-slate-900 font-mono mt-0.5">{m.value}</p>
              </div>
            ))}
          </div>

          {/* Client Search + Walk-In Check-In */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <form onSubmit={handleSearchClients} className="flex flex-col sm:flex-row gap-2">
              <input
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Identify existing counselling client by name, phone, or ID before check-in..."
                className="flex-1 px-3 py-2 border border-slate-300 rounded-lg"
              />
              <button type="submit" className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer">
                Find Client
              </button>
              <button
                type="button"
                onClick={() => setShowCheckInModal(true)}
                className="px-4 py-2 bg-teal-700 text-white rounded-lg font-semibold cursor-pointer"
              >
                + Check In Physical Client
              </button>
            </form>
            {searchResults.length > 0 && (
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                {searchResults.map((pt) => (
                  <div key={pt.id} className="p-2.5 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
                    <div>
                      <strong>{pt.full_name}</strong> ({pt.patient_number}) · {pt.phone}
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => openPreferencesModal(pt.id, pt.full_name)}
                        className="px-2.5 py-1 border border-slate-300 bg-white rounded font-semibold cursor-pointer"
                      >
                        Set Preferences
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCheckInForm((prev) => ({ ...prev, patient_id: pt.id, patient_name: pt.full_name }));
                          setShowCheckInModal(true);
                        }}
                        className="px-2.5 py-1 bg-teal-700 text-white rounded font-semibold cursor-pointer"
                      >
                        Check In Client
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Counselling Waiting & Allocation Queue */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 font-bold text-slate-900 flex items-center gap-2">
              <HeartHandshake className="w-4 h-4 text-teal-700" />
              <span>Physical Counselling Intake &amp; Allocation Queue ({checkins.length})</span>
            </div>
            {checkins.length === 0 ? (
              <div className="p-6 text-center text-slate-500">No clients checked in for physical counselling yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase text-slate-500">
                      <th className="py-2.5 px-4">Client</th>
                      <th className="py-2.5 px-4">Payment</th>
                      <th className="py-2.5 px-4">Assigned / Preferred Counsellor</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {checkins.map((c) => (
                      <tr key={c.id} className={c.minimal_reception_instruction ? 'bg-rose-50/70' : ''}>
                        <td className="py-2.5 px-4">
                          <div className="font-bold text-slate-900">{c.patient_name}</div>
                          <div className="text-[10px] text-slate-500 font-mono">{c.patient_number}</div>
                          {c.minimal_reception_instruction && (
                            <p className="text-[10px] font-bold text-rose-700 mt-0.5">{c.minimal_reception_instruction}</p>
                          )}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="font-semibold">{c.payment_status}</div>
                          <div className="text-[10px] text-slate-500">{c.payment_method}</div>
                        </td>
                        <td className="py-2.5 px-4">
                          <div>{c.assigned_practitioner_name || c.preferred_practitioner_name || 'Unassigned'}</div>
                        </td>
                        <td className="py-2.5 px-4 font-semibold">{c.operational_status}</td>
                        <td className="py-2.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openPreferencesModal(c.patient_id, c.patient_name)}
                            className="px-2.5 py-1 border border-slate-300 rounded font-semibold cursor-pointer"
                          >
                            Preferences
                          </button>
                          {!['Paid', 'Corporate Sponsored', 'Prepaid', 'Waived / Approved Exemption'].includes(c.payment_status) && (
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentTarget(c);
                                setPayForm({ payment_method: c.payment_method, payment_reference: '', amount_paid_kes: String(c.amount_due_kes || ''), approve_waiver: false });
                              }}
                              className="px-2.5 py-1 border border-slate-300 rounded font-semibold cursor-pointer"
                            >
                              Validate Pay
                            </button>
                          )}
                          {['Awaiting Assignment', 'Payment Cleared', 'Checked In'].includes(c.operational_status) && (
                            <button
                              type="button"
                              onClick={() => handleRunAllocation(c)}
                              className="px-2.5 py-1 bg-teal-700 text-white rounded font-semibold cursor-pointer"
                            >
                              Match &amp; Allocate
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'roster' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowRosterModal(true)}
              className="px-3.5 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer"
            >
              Configure / Update Counsellor Roster
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {rosters.length === 0 ? (
              <div className="col-span-full bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-500">
                No counsellor duty rosters configured yet.
              </div>
            ) : (
              rosters.map((r) => (
                <div key={r.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900 text-sm">{r.counsellor_name}</p>
                      <p className="text-[11px] text-slate-500">{r.professional_designation} · {r.gender || 'N/A'} ({r.age_bracket || 'N/A'})</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${['Available', 'On Duty'].includes(r.duty_status) ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                      {r.duty_status}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-700">Languages: {r.languages.join(', ')}</p>
                  <p className="text-[11px] text-slate-700">Specialisations: {r.specialisations.join(', ')}</p>
                  <p className="text-[11px] font-mono text-slate-600">
                    Hours: {r.working_hours_start}–{r.working_hours_end} · Daily Load: {r.current_daily_sessions}/{r.max_daily_sessions}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* MODAL: CLIENT CHECK-IN FOR PHYSICAL COUNSELLING */}
      {showCheckInModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 overflow-y-auto p-2 sm:p-4 flex items-start sm:items-center justify-center">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden p-5 space-y-3">
            <h3 className="text-base font-bold text-slate-900">Physical Counselling Check-In</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await api.createReceptionCheckIn(facility.id, {
                  ...checkInForm,
                  service_track: 'counselling',
                  consultation_channel: 'physical',
                  is_walk_in: true,
                  amount_due_kes: Number(checkInForm.amount_due_kes || 0),
                  amount_paid_kes: Number(checkInForm.amount_paid_kes || 0),
                });
                emitAppToast('Counselling client checked in cleanly.', 'success');
                setShowCheckInModal(false);
                loadAll();
              }}
              className="space-y-3"
            >
              <input required value={checkInForm.patient_id} onChange={(e) => setCheckInForm({ ...checkInForm, patient_id: e.target.value })} placeholder="Client / Patient ID *" className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              <select value={checkInForm.preferred_practitioner_id} onChange={(e) => setCheckInForm({ ...checkInForm, preferred_practitioner_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                <option value="">No Specific Counsellor (Match by Preferences &amp; Roster)</option>
                {professionals.map((p) => <option key={p.id} value={p.id}>{p.full_name} ({p.category_name})</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select value={checkInForm.payment_method} onChange={(e) => setCheckInForm({ ...checkInForm, payment_method: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="mpesa">M-Pesa</option>
                  <option value="cash">Cash Receipt</option>
                  <option value="corporate_sponsorship">Corporate / EAP Sponsored</option>
                  <option value="prepaid_package">Prepaid Package</option>
                </select>
                <input value={checkInForm.payment_reference} onChange={(e) => setCheckInForm({ ...checkInForm, payment_reference: e.target.value })} placeholder="Payment / EAP Ref" className="px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCheckInModal(false)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-teal-700 text-white rounded-lg font-semibold cursor-pointer">Check In Client</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CLIENT COUNSELLOR PREFERENCES (§7.4) */}
      {prefClient && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 overflow-y-auto p-2 sm:p-4 flex items-start sm:items-center justify-center">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Confidential Counsellor Preferences · {prefClient.name}</h3>
              <button type="button" onClick={() => setPrefClient(null)} className="text-slate-500 font-semibold cursor-pointer">Close</button>
            </div>
            <form onSubmit={handleSavePreferences} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Counsellor Gender Preference</label>
                  <select value={prefForm.preferred_gender} onChange={(e) => setPrefForm({ ...prefForm, preferred_gender: e.target.value as any })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    <option value="No preference">No preference</option>
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Prefer not to disclose">Prefer not to disclose</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Age Bracket Preference</label>
                  <select value={prefForm.preferred_age_bracket} onChange={(e) => setPrefForm({ ...prefForm, preferred_age_bracket: e.target.value as any })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    <option value="No preference">No preference</option>
                    <option value="20-30">20-30</option>
                    <option value="31-40">31-40</option>
                    <option value="41-50">41-50</option>
                    <option value="Above 50">Above 50</option>
                    <option value="Prefer not to disclose">Prefer not to disclose</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Specialisations Needed</label>
                <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto p-2 border border-slate-200 rounded-lg text-[11px]">
                  {SPECIALISATIONS.map((sp) => (
                    <label key={sp} className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={prefForm.specialisations.includes(sp)}
                        onChange={(e) =>
                          setPrefForm((prev) => ({
                            ...prev,
                            specialisations: e.target.checked
                              ? [...prev.specialisations, sp]
                              : prev.specialisations.filter((x) => x !== sp),
                          }))
                        }
                      />
                      <span>{sp}</span>
                    </label>
                  ))}
                </div>
              </div>
              <input value={prefForm.communication_style} onChange={(e) => setPrefForm({ ...prefForm, communication_style: e.target.value })} placeholder="Optional: communication style / faith-sensitive / accessibility requirements" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPrefClient(null)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer">Save Preferences</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PREFERRED COUNSELLOR UNAVAILABLE — EXPLICIT CLIENT AGREEMENT (§7.6) */}
      {substitutePrompt && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 overflow-y-auto p-2 sm:p-4 flex items-start sm:items-center justify-center">
          <div className="bg-white border border-amber-400 rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden p-5 space-y-3">
            <h3 className="text-base font-bold text-slate-900">Preferred Counsellor Unavailable — Client Choice Required</h3>
            <p className="text-[11px] bg-amber-50 border border-amber-200 text-amber-900 p-2.5 rounded-lg">{substitutePrompt.message}</p>
            {substitutePrompt.qualified_alternatives.length > 0 && (
              <div className="space-y-2">
                <label className="block font-semibold">Qualified Available Alternative Counsellors:</label>
                <select value={selectedSubId} onChange={(e) => setSelectedSubId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  {substitutePrompt.qualified_alternatives.map((q: any) => (
                    <option key={q.counsellor_id} value={q.counsellor_id}>
                      {q.counsellor_name} ({q.gender || 'Any'} · {q.languages.join('/')}) — {q.matching_reason}
                    </option>
                  ))}
                </select>
                <input value={reassignReason} onChange={(e) => setReassignReason(e.target.value)} placeholder="Recorded reason / client agreement note" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
            )}
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button type="button" onClick={() => setSubstitutePrompt(null)} className="px-3 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">Close</button>
              <button type="button" onClick={() => handleSubstituteChoice('waiting_for_preferred')} className="px-3 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">Wait for Preferred</button>
              <button type="button" onClick={() => handleSubstituteChoice('rescheduled')} className="px-3 py-2 border border-amber-400 bg-amber-50 text-amber-900 rounded-lg font-semibold cursor-pointer">Reschedule</button>
              {selectedSubId && (
                <button type="button" onClick={() => handleSubstituteChoice('accepted_substitute')} className="px-3 py-2 bg-teal-700 text-white rounded-lg font-semibold cursor-pointer">Client Agreed: Assign Substitute</button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: DUTY ROSTER CONFIG (§7.7) */}
      {showRosterModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 overflow-y-auto p-2 sm:p-4 flex items-start sm:items-center justify-center">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden p-5 space-y-3">
            <h3 className="text-base font-bold text-slate-900">Configure Counsellor Duty Roster &amp; Profile</h3>
            <form onSubmit={handleSaveRoster} className="space-y-3">
              <select value={rosterForm.counsellor_id} onChange={(e) => setRosterForm({ ...rosterForm, counsellor_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                {professionals.map((p) => <option key={p.id} value={p.id}>{p.full_name} ({p.category_name})</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select value={rosterForm.duty_status} onChange={(e) => setRosterForm({ ...rosterForm, duty_status: e.target.value as any })} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="Available">Available</option>
                  <option value="On Duty">On Duty</option>
                  <option value="In Session">In Session</option>
                  <option value="On Break">On Break</option>
                  <option value="Unavailable">Unavailable</option>
                  <option value="Off Duty">Off Duty</option>
                  <option value="On Leave">On Leave</option>
                </select>
                <select value={rosterForm.gender} onChange={(e) => setRosterForm({ ...rosterForm, gender: e.target.value as any })} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input value={rosterForm.working_hours_start} onChange={(e) => setRosterForm({ ...rosterForm, working_hours_start: e.target.value })} placeholder="08:00" className="px-3 py-2 border border-slate-300 rounded-lg font-mono" />
                <input value={rosterForm.working_hours_end} onChange={(e) => setRosterForm({ ...rosterForm, working_hours_end: e.target.value })} placeholder="17:00" className="px-3 py-2 border border-slate-300 rounded-lg font-mono" />
                <input type="number" value={rosterForm.max_daily_sessions} onChange={(e) => setRosterForm({ ...rosterForm, max_daily_sessions: e.target.value })} placeholder="Max/day" className="px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              </div>
              <input value={rosterForm.languages} onChange={(e) => setRosterForm({ ...rosterForm, languages: e.target.value })} placeholder="Languages (comma-separated)" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowRosterModal(false)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer">Save Duty Roster</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: VALIDATE PAYMENT FOR COUNSELLING CHECK-IN */}
      {paymentTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 overflow-y-auto p-2 sm:p-4 flex items-start sm:items-center justify-center">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden p-5 space-y-3">
            <h3 className="text-base font-bold text-slate-900">Validate Payment · {paymentTarget.patient_name}</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await api.validateReceptionPayment(facility.id, paymentTarget.id, {
                    payment_method: payForm.payment_method,
                    payment_reference: payForm.payment_reference,
                    amount_paid_kes: payForm.amount_paid_kes ? Number(payForm.amount_paid_kes) : undefined,
                    approve_waiver: payForm.approve_waiver,
                  });
                  emitAppToast('Counselling payment verified.', 'success');
                  setPaymentTarget(null);
                  loadAll();
                } catch (err: any) {
                  emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
                }
              }}
              className="space-y-3"
            >
              <select value={payForm.payment_method} onChange={(e) => setPayForm({ ...payForm, payment_method: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                <option value="mpesa">M-Pesa (Gateway Ref Required)</option>
                <option value="cash">Cash Receipt</option>
                <option value="corporate_sponsorship">Corporate / EAP Sponsored</option>
                <option value="prepaid_package">Prepaid Package</option>
                {canApproveWaiver && <option value="approved_exemption">Manager Approved Exemption</option>}
              </select>
              <input value={payForm.payment_reference} onChange={(e) => setPayForm({ ...payForm, payment_reference: e.target.value })} placeholder="Reference / Receipt / Voucher" className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setPaymentTarget(null)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer">Verify</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
