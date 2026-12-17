import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  Users,
  FileSpreadsheet,
  ClipboardList,
  BarChart3,
} from 'lucide-react';
import {
  CorporateClient,
  CounsellingConsentRecord,
  CounsellingCorporateNegotiatedRate,
  CounsellingEapPackage,
  CounsellingRateCardAuditLog,
  CounsellingRateCardEntry,
  CounsellingRateCardSettings,
  CounsellingSafeguardingAlert,
  PharmacyTenant,
  ProfessionalProfile,
  UserSession,
} from '../../types';
import { api } from '../../services/api';
import { useCentreRbac } from '../../context/CentreRbacContext';
import { buildDefaultCounsellingRateCardSettings } from '../../data/defaultCounsellingRateCard';
import { CounsellingRateCardPanel } from './CounsellingRateCardPanel';
import { CounsellingIntakeManagementView } from './CounsellingIntakeManagementView';
import { CounsellingConsentAndNdaPanel } from './CounsellingConsentAndNdaPanel';
import { CounsellingReportsAndEapPanel } from './CounsellingReportsAndEapPanel';
import { EmergencySosCrisisCentre } from './EmergencySosCrisisCentre';
import { ConsultationAudioScribePanel } from '../clinical/ConsultationAudioScribePanel';
import { SharedClientHistoryList } from '../clinical/SharedClientHistoryList';
import { CounsellingReceptionAndRosterPanel } from './CounsellingReceptionAndRosterPanel';
import { CounsellingClinicalNotesPanel } from './CounsellingClinicalNotesPanel';

interface CounsellingManagementWorkspaceProps {
  facility: PharmacyTenant;
  currentUser: UserSession;
  activeTab: string;
  onTabChange: (tab: string) => void;
  professionals: ProfessionalProfile[];
  corporateClients: CorporateClient[];
}

export const CounsellingManagementWorkspace: React.FC<CounsellingManagementWorkspaceProps> = ({
  facility,
  currentUser,
  activeTab,
  onTabChange,
  professionals,
  corporateClients,
}) => {
  const { context: rbacContext } = useCentreRbac();
  const roleCode = rbacContext?.role_code || (currentUser.role === 'admin' ? 'centre_admin' : currentUser.role);

  const isAdminOrOwner = ['centre_owner', 'centre_admin', 'admin'].includes(roleCode);
  const isIntakeRole = ['intake_counsellor', 'intake_officer'].includes(roleCode);
  const isClinicalManager = ['clinical_counselling_manager', 'clinical_director'].includes(roleCode);
  const isCounsellor = roleCode === 'professional';
  const canViewIntakeClinical = isIntakeRole || isClinicalManager || isCounsellor;

  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState<CounsellingRateCardEntry[]>([]);
  const [settings, setSettings] = useState<CounsellingRateCardSettings>(() =>
    buildDefaultCounsellingRateCardSettings(facility.id)
  );
  const [negotiatedRates, setNegotiatedRates] = useState<CounsellingCorporateNegotiatedRate[]>([]);
  const [auditLogs, setAuditLogs] = useState<CounsellingRateCardAuditLog[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [clientRecords, setClientRecords] = useState<any[]>([]);
  const [consents, setConsents] = useState<CounsellingConsentRecord[]>([]);
  const [escalations, setEscalations] = useState<CounsellingSafeguardingAlert[]>([]);
  const [eapPackages, setEapPackages] = useState<CounsellingEapPackage[]>([]);
  const [metrics, setMetrics] = useState<any>(null);
  const [activeClientScribe, setActiveClientScribe] = useState<{
    patientId: string;
    patientName: string;
    patientPhone?: string;
    loadingHistory: boolean;
    historyError?: string;
    historyRecords: any[];
  } | null>(null);

  const openClientSessionScribe = async (rec: any) => {
    const pid = rec.customer_id || rec.id;
    setActiveClientScribe({
      patientId: pid,
      patientName: rec.full_name || 'Counselling Client',
      patientPhone: rec.phone,
      loadingHistory: true,
      historyRecords: [],
    });
    try {
      const res = await api.getSharedClientConsultationHistory(pid, facility.id);
      setActiveClientScribe((prev) =>
        prev
          ? {
              ...prev,
              loadingHistory: false,
              historyRecords: res.records || [],
            }
          : null
      );
    } catch (err: any) {
      setActiveClientScribe((prev) =>
        prev
          ? {
              ...prev,
              loadingHistory: false,
              historyError: err?.message || 'Unable to load shared consultation history.',
            }
          : null
      );
    }
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [rcRes, bookingsRes, recordsRes, consentsRes, reportsRes, eapRes, auditRes] = await Promise.all([
        api.getCounsellingRateCard(facility.id).catch(() => null),
        api.getCounsellingBookings(facility.id).catch(() => ({ bookings: [] })),
        api.getCounsellingClientRecords(facility.id).catch(() => ({ client_records: [] })),
        api.getCounsellingConsents(facility.id).catch(() => ({ consents: [] })),
        api.getCounsellingReports(facility.id).catch(() => ({ metrics: null })),
        api.getCounsellingEapPackages(facility.id).catch(() => ({ packages: [] })),
        api.getCounsellingRateCardAuditLogs(facility.id).catch(() => ({ audit_logs: [] })),
      ]);

      if (rcRes) {
        setEntries(rcRes.entries || []);
        setSettings(rcRes.settings);
        setNegotiatedRates(rcRes.negotiated_rates || []);
      }
      setBookings(bookingsRes.bookings || []);
      setClientRecords(recordsRes.client_records || []);
      setConsents(consentsRes.consents || []);
      setMetrics(reportsRes.metrics);
      setEapPackages(eapRes.packages || []);
      setAuditLogs(auditRes.audit_logs || []);

      if (isClinicalManager) {
        api
          .getCounsellingEscalations(facility.id)
          .then((r) => setEscalations(r.escalations || []))
          .catch(() => setEscalations([]));
      } else {
        setEscalations([]);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [facility.id, roleCode]);

  const tabTitleMap: Record<string, string> = {
    'counselling:overview': 'Counselling Services Overview',
    'counselling:rate_card': 'Dynamic Counselling Rate Card Management',
    'counselling:bookings': 'Client Counselling Bookings',
    'counselling:reception': 'Physical Counselling Reception & Client Allocation',
    'counselling:roster': 'Counsellor Duty Roster & Availability',
    'counselling:intake': 'Intake Counsellor Assessment Queue',
    'counselling:clinical_notes': 'Confidential Counselling Clinical Documentation',
    'counselling:records': 'Counselling Client Registry',
    'counselling:consents': 'Consent Governance, NDA & ROI',
    'counselling:allocation': 'Clinical Review & Counsellor Allocation',
    'counselling:reports': 'Counselling Reports & Corporate EAP Utilization',
    'counselling:crisis': 'Emergency SOS & Suicide Crisis Centre',
    'counselling:settings': 'Counselling Rate Card Terms & Workflow Policies',
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Counselling &amp; Psychology Services Department · {facility.name}
          </p>
          <h1 className="text-xl font-bold text-slate-900 mt-0.5">
            {tabTitleMap[activeTab] || 'Counselling Management'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Active Role: <strong className="text-slate-800">{rbacContext?.role_display_name || roleCode}</strong> ·{' '}
            {canViewIntakeClinical
              ? 'Clinical Intake Clearance Active'
              : 'Administrative / Financial Privacy Mode (Clinical Safety & Therapy Notes Redacted)'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {(canViewIntakeClinical || isAdminOrOwner) && activeTab !== 'counselling:crisis' && (
            <button
              type="button"
              onClick={() => onTabChange('counselling:crisis')}
              className="px-3.5 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Emergency SOS &amp; Crisis</span>
            </button>
          )}
          <button
            type="button"
            onClick={loadAll}
            className="px-3.5 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync Counselling Desk</span>
          </button>
        </div>
      </div>

      {/* OVERVIEW */}
      {activeTab === 'counselling:overview' && (
        <div className="space-y-5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Active Rate Card Services', value: String(entries.filter((e) => e.is_active && !e.is_archived).length), sub: `${entries.length} total configured` },
              { label: 'Counselling Bookings', value: String(bookings.length), sub: `${bookings.filter((b) => b.workflow_status === 'Booking Confirmed').length} confirmed` },
              { label: 'Pending Intake / Consents', value: String(bookings.filter((b) => ['New Request', 'Awaiting Verification', 'Awaiting Intake', 'Intake In Progress', 'Awaiting Consent', 'Awaiting Guardian Consent'].includes(b.workflow_status)).length), sub: `${bookings.filter((b) => b.workflow_status === 'Clinical Review Required').length} clinical review queue` },
              { label: 'Registered Client Profiles', value: String(clientRecords.length), sub: `${consents.filter((c) => c.status === 'signed').length} signed consents & NDAs` },
            ].map((card) => (
              <div key={card.label} className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{card.label}</p>
                <p className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-1">{card.value}</p>
                <p className="text-[11px] text-slate-500 mt-1">{card.sub}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { id: 'counselling:rate_card', title: 'Rate Card Management', desc: '15 corporate/individual services, dynamic pricing, terms & audit log', icon: <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> },
              { id: 'counselling:intake', title: 'Intake Management', desc: '8-stage pipeline, 12-section intake assessment & safety triage', icon: <ClipboardList className="w-4 h-4 text-emerald-600" /> },
              { id: 'counselling:consents', title: 'Consents, NDA & ROI', desc: 'Therapy consent v1.0, guardian consent, minor assent & DPA revocation', icon: <ShieldCheck className="w-4 h-4 text-emerald-600" /> },
              { id: 'counselling:reports', title: 'Reports & EAP Blocks', desc: '13 operational/revenue metrics & corporate EAP utilization', icon: <BarChart3 className="w-4 h-4 text-emerald-600" /> },
            ].map((tile) => (
              <button
                key={tile.id}
                type="button"
                onClick={() => onTabChange(tile.id)}
                className="bg-white border border-slate-200 hover:border-slate-400 rounded-xl p-4 text-left space-y-1.5 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  {tile.icon}
                  <span>{tile.title}</span>
                </div>
                <p className="text-slate-500 leading-relaxed">{tile.desc}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* RATE CARD & SETTINGS */}
      {(activeTab === 'counselling:rate_card' || activeTab === 'counselling:settings') && (
        <CounsellingRateCardPanel
          facilityId={facility.id}
          entries={entries}
          settings={settings}
          negotiatedRates={negotiatedRates}
          auditLogs={auditLogs}
          corporateClients={corporateClients}
          canEdit={isAdminOrOwner}
          initialSubTab={activeTab === 'counselling:settings' ? 'settings' : 'rate_card'}
          onRefresh={loadAll}
        />
      )}

      {/* BOOKINGS / INTAKE MANAGEMENT / COUNSELLOR ALLOCATION */}
      {(activeTab === 'counselling:bookings' ||
        activeTab === 'counselling:intake' ||
        activeTab === 'counselling:allocation') && (
        <CounsellingIntakeManagementView
          facilityId={facility.id}
          bookings={bookings}
          professionals={professionals}
          escalations={escalations}
          isIntakeRole={isIntakeRole}
          isClinicalManager={isClinicalManager}
          canAssignCounsellor={isClinicalManager || isAdminOrOwner}
          canViewIntakeClinical={canViewIntakeClinical}
          initialMode={
            activeTab === 'counselling:allocation'
              ? 'allocation'
              : activeTab === 'counselling:bookings'
                ? 'bookings'
                : 'intake'
          }
          onRefresh={loadAll}
        />
      )}

      {/* CLIENT RECORDS REGISTRY */}
      {activeTab === 'counselling:records' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden text-xs">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <span className="font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-600" />
              <span>Counselling Client Profiles ({clientRecords.length})</span>
            </span>
            <span className="text-[11px] text-slate-500">Deduplicated by unique client code per centre</span>
          </div>
          {clientRecords.length === 0 ? (
            <div className="p-8 text-center text-slate-500">No counselling client records created yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                    <th className="py-3 px-4">Client Code &amp; Name</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Contact</th>
                    <th className="py-3 px-4">Intake Status</th>
                    <th className="py-3 px-4">Consents</th>
                    <th className="py-3 px-4">Bookings</th>
                    {(isCounsellor || isClinicalManager) && <th className="py-3 px-4 text-right">Session Notes</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {clientRecords.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-mono text-[11px] text-slate-500">{rec.client_code}</div>
                        <div className="font-bold text-slate-900">{rec.full_name}</div>
                      </td>
                      <td className="py-3 px-4 capitalize">
                        {String(rec.recipient_type).replace('_', ' ')}
                        {rec.age !== undefined ? ` (${rec.age} yrs)` : ''}
                      </td>
                      <td className="py-3 px-4">
                        <div>{rec.phone}</div>
                        {rec.guardian_name && (
                          <div className="text-[11px] text-slate-500">Guardian: {rec.guardian_name}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 uppercase font-semibold text-slate-700">
                        {String(rec.intake_status || 'not_started').replace(/_/g, ' ')}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums">{rec.signed_consents_count} signed</td>
                      <td className="py-3 px-4 font-mono tabular-nums">{rec.bookings_count}</td>
                      {(isCounsellor || isClinicalManager) && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openClientSessionScribe(rec)}
                            className="px-2.5 py-1 border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 rounded font-semibold cursor-pointer"
                          >
                            Audio Notes &amp; History
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* CONSENT MANAGEMENT */}
      {activeTab === 'counselling:consents' && (
        <CounsellingConsentAndNdaPanel
          facilityId={facility.id}
          facilityEmail={facility.email}
          currentUser={currentUser}
          consents={consents}
          bookings={bookings}
          canSignNda={isCounsellor || isClinicalManager || isIntakeRole}
          canRevokeConsent={isClinicalManager}
          onRefresh={loadAll}
        />
      )}

      {/* REPORTS & ANALYTICS + EAP BLOCKS */}
      {activeTab === 'counselling:reports' && (
        <CounsellingReportsAndEapPanel
          facilityId={facility.id}
          metrics={metrics}
          eapPackages={eapPackages}
          corporateClients={corporateClients}
          canManageEap={isAdminOrOwner || roleCode === 'corporate_account_manager' || roleCode === 'centre_finance_officer'}
          onRefresh={loadAll}
        />
      )}

      {/* COUNSELLING RECEPTION & DUTY ROSTER (§7.1 - §7.7) */}
      {(activeTab === 'counselling:reception' || activeTab === 'counselling:roster') && (
        <CounsellingReceptionAndRosterPanel
          facility={facility}
          professionals={professionals}
          initialMode={activeTab === 'counselling:roster' ? 'roster' : 'reception'}
        />
      )}

      {/* CONFIDENTIAL COUNSELLING CLINICAL DOCUMENTATION (§6.1 - §6.10, §13) */}
      {activeTab === 'counselling:clinical_notes' && (
        <CounsellingClinicalNotesPanel facility={facility} />
      )}

      {/* EMERGENCY SOS & SUICIDE CRISIS CENTRE */}
      {activeTab === 'counselling:crisis' && (
        <EmergencySosCrisisCentre
          facilityId={facility.id}
          facilityName={facility.name}
          currentUser={currentUser}
          roleCode={roleCode}
        />
      )}

      {/* COUNSELLING SESSION AUDIO SCRIBE & SHARED CLIENT HISTORY MODAL */}
      {activeClientScribe && (isCounsellor || isClinicalManager) && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-3xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Counselling Session Audio Scribe &amp; Client History · {activeClientScribe.patientName}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Transcribe counselling audio, review and edit summary notes before saving to the client profile, and inspect shared clinical history.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveClientScribe(null)}
                className="text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>

            <ConsultationAudioScribePanel
              consultationType="counselling"
              facilityId={facility.id}
              patientId={activeClientScribe.patientId}
              patientName={activeClientScribe.patientName}
              patientPhone={activeClientScribe.patientPhone}
              allowDirectSave={true}
              onSavedToProfile={() => {
                api
                  .getSharedClientConsultationHistory(activeClientScribe.patientId, facility.id)
                  .then((res) => {
                    setActiveClientScribe((prev) =>
                      prev ? { ...prev, historyRecords: res.records || [] } : null
                    );
                  })
                  .catch(() => {});
              }}
            />

            <div className="space-y-2 pt-2 border-t border-slate-200">
              <h4 className="font-bold text-slate-900">
                Cross-Professional Client Consultation History ({activeClientScribe.historyRecords.length})
              </h4>
              {activeClientScribe.loadingHistory ? (
                <p className="text-slate-500">Loading shared consultation history...</p>
              ) : activeClientScribe.historyError ? (
                <p className="text-rose-700">{activeClientScribe.historyError}</p>
              ) : (
                <SharedClientHistoryList records={activeClientScribe.historyRecords} />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
