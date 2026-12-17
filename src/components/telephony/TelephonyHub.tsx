import React, { useState, useEffect } from 'react';
import {
  PhoneCall,
  LayoutDashboard,
  Clock,
  Radio,
  Sliders,
  Users,
  RefreshCw,
  Plus,
  ShieldCheck,
  Search,
  X,
  ExternalLink,
} from 'lucide-react';
import {
  UserSession,
  PharmacyTenant,
  PatientRecord,
  PharmacyTelephonyConfig,
  TelephonyDashboardStats,
  TelephonyCallRecord,
} from '../../types';
import { api } from '../../services/api';
import { emitAppToast } from '../../hooks/useCreateForm';
import { TelephonyDashboardView } from './TelephonyDashboardView';
import { CallHistoryView } from './CallHistoryView';
import { VoiceCampaignsView } from './VoiceCampaignsView';
import { TelephonyConfigView } from './TelephonyConfigView';
import { PatientCallManagerModal } from './PatientCallManagerModal';

interface TelephonyHubProps {
  currentUser: UserSession;
  activePharmacy: PharmacyTenant | null;
  patients: PatientRecord[];
  allPharmacies?: PharmacyTenant[];
  onRefreshParent?: () => void;
}

export const TelephonyHub: React.FC<TelephonyHubProps> = ({
  currentUser,
  activePharmacy,
  patients,
  allPharmacies,
  onRefreshParent,
}) => {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'history' | 'campaigns' | 'config'>('dashboard');
  const [stats, setStats] = useState<TelephonyDashboardStats | null>(null);
  const [recentCalls, setRecentCalls] = useState<TelephonyCallRecord[]>([]);
  const [liveCalls, setLiveCalls] = useState<any[]>([]);
  const [config, setConfig] = useState<(PharmacyTelephonyConfig & { authcode_masked?: string }) | null>(null);
  const [loading, setLoading] = useState(false);
  const [dateRange, setDateRange] = useState<'today' | 'yesterday' | '7days' | '30days' | 'all'>('7days');

  // Patient selector modal when initiating a call without a pre-selected patient
  const [showPatientSelectModal, setShowPatientSelectModal] = useState(false);
  const [patientFilterSearch, setPatientFilterSearch] = useState('');

  // Call Manager modal
  const [activeCallPatient, setActiveCallPatient] = useState<PatientRecord | null>(null);

  const effectivePharmacyId = activePharmacy?.id || currentUser.pharmacy_id;

  useEffect(() => {
    loadAllTelephonyData();
  }, [effectivePharmacyId, dateRange]);

  const loadAllTelephonyData = async () => {
    try {
      setLoading(true);
      const [cfg, dashStats, callList, live] = await Promise.all([
        api.getTelephonyConfig(effectivePharmacyId),
        api.getTelephonyDashboardStats(effectivePharmacyId),
        api.getTelephonyCalls({
          limit: 10,
          pharmacy_id: effectivePharmacyId,
        }),
        api.getTelephonyLiveCalls(effectivePharmacyId),
      ]);

      setConfig(cfg);
      setStats(dashStats);
      setRecentCalls(callList.calls || []);
      setLiveCalls(live || []);
    } catch (err: any) {
      console.error('Failed to load telephony hub data', err);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenCallPatient = (patientId?: string) => {
    if (patientId) {
      const found = patients.find((p) => p.id === patientId);
      if (found) {
        setActiveCallPatient(found);
        return;
      }
    }
    // If no specific patient provided, open the patient selection modal
    if (patients.length > 0) {
      setShowPatientSelectModal(true);
    } else {
      emitAppToast('No patient records found in this pharmacy. Please register patients first.', 'error');
    }
  };

  const filteredPatients = patients.filter((p) => {
    if (!patientFilterSearch.trim()) return true;
    const q = patientFilterSearch.toLowerCase();
    return p.name.toLowerCase().includes(q) || p.phone.includes(q) || p.patient_number.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white flex items-center justify-center shadow-md">
              <PhoneCall className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-slate-900">Telephony & Call Centre</h1>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  RP Digital Voice Active
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Facility: <strong className="text-slate-800">{activePharmacy?.name || 'Central Pharmacy'}</strong> • DID: <strong className="text-blue-700 font-mono">{config?.deskphone || '+254 20 790 0000'}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => handleOpenCallPatient()}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-semibold text-xs shadow-md transition-all active:scale-[0.99] flex items-center gap-2"
            >
              <PhoneCall className="w-4 h-4" />
              <span>Call Patient</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-200 mt-5 gap-2 overflow-x-auto">
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`px-4 py-2.5 text-xs font-semibold rounded-t-xl transition-all flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'dashboard'
                ? 'bg-blue-50 text-blue-700 border-b-2 border-blue-600 font-bold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <LayoutDashboard className="w-4 h-4" />
            <span>Telephony Dashboard</span>
          </button>

          <button
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2.5 text-xs font-semibold rounded-t-xl transition-all flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'history'
                ? 'bg-blue-50 text-blue-700 border-b-2 border-blue-600 font-bold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Call History & Recordings</span>
          </button>

          <button
            onClick={() => setActiveTab('campaigns')}
            className={`px-4 py-2.5 text-xs font-semibold rounded-t-xl transition-all flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'campaigns'
                ? 'bg-blue-50 text-blue-700 border-b-2 border-blue-600 font-bold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <Radio className="w-4 h-4" />
            <span>Automated Voice Campaigns</span>
          </button>

          <button
            onClick={() => setActiveTab('config')}
            className={`px-4 py-2.5 text-xs font-semibold rounded-t-xl transition-all flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'config'
                ? 'bg-blue-50 text-blue-700 border-b-2 border-blue-600 font-bold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <Sliders className="w-4 h-4" />
            <span>Gateway & Webhook Config</span>
          </button>
        </div>
      </div>

      {/* Tab Views */}
      {activeTab === 'dashboard' && (
        <TelephonyDashboardView
          stats={stats}
          recentCalls={recentCalls}
          liveCalls={liveCalls}
          config={config}
          loading={loading}
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
          onRefresh={loadAllTelephonyData}
          onOpenCallPatient={handleOpenCallPatient}
          onNavigateToHistory={() => setActiveTab('history')}
          onNavigateToCampaigns={() => setActiveTab('campaigns')}
          onNavigateToConfig={() => setActiveTab('config')}
        />
      )}

      {activeTab === 'history' && (
        <CallHistoryView
          pharmacyId={effectivePharmacyId}
          config={config}
          patients={patients}
          onOpenCallPatient={handleOpenCallPatient}
        />
      )}

      {activeTab === 'campaigns' && (
        <VoiceCampaignsView
          pharmacyId={effectivePharmacyId}
          config={config}
          patients={patients}
          currentUser={currentUser}
        />
      )}

      {activeTab === 'config' && (
        <TelephonyConfigView
          pharmacyId={effectivePharmacyId}
          currentUser={currentUser}
          config={config}
          onConfigUpdated={loadAllTelephonyData}
        />
      )}

      {/* Select Patient to Call Modal */}
      {showPatientSelectModal && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/50 backdrop-blur-sm items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white shadow-2xl border border-slate-200 w-full p-5 space-y-4 animate-in fade-in zoom-in-95 duration-150 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Select Patient to Call</h3>
                <p className="text-xs text-slate-500">
                  Select a registered patient to bridge via RP Digital Telephony.
                </p>
              </div>
              <button
                onClick={() => setShowPatientSelectModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={patientFilterSearch}
                onChange={(e) => setPatientFilterSearch(e.target.value)}
                placeholder="Search patient name, phone, or number..."
                className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-xs outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
              {filteredPatients.map((pt) => (
                <div
                  key={pt.id}
                  onClick={() => {
                    setShowPatientSelectModal(false);
                    setActiveCallPatient(pt);
                  }}
                  className="p-3 flex items-center justify-between hover:bg-blue-50/60 cursor-pointer transition-colors"
                >
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">{pt.name}</span>
                    <span className="text-[11px] text-slate-500 font-mono">{pt.phone} • {pt.patient_number}</span>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-blue-100 text-blue-700 font-semibold text-[11px]">
                    Call
                  </span>
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setShowPatientSelectModal(false)}
                className="px-4 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Patient Call Manager Modal (Click-to-Call & Web Browser Phone) */}
      {activeCallPatient && (
        <PatientCallManagerModal
          isOpen={!!activeCallPatient}
          onClose={() => setActiveCallPatient(null)}
          patient={activeCallPatient}
          currentUser={currentUser}
          pharmacyId={effectivePharmacyId}
          onCallLogged={() => {
            loadAllTelephonyData();
            if (onRefreshParent) onRefreshParent();
          }}
        />
      )}
    </div>
  );
};
