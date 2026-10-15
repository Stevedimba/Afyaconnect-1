import React, { useState, useEffect } from 'react';
import {
  X,
  UserCheck,
  ShieldCheck,
  Stethoscope,
  UserPlus,
  AlertCircle,
  CheckCircle2,
  Users,
  Briefcase,
  Lock,
} from 'lucide-react';
import { PatientRecord, UserSession } from '../../types';
import { api } from '../../services/api';

interface PatientAssignmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  patient: PatientRecord | null;
  currentUser: UserSession;
  onAssigned: (updatedPatient: PatientRecord) => void;
}

export const PatientAssignmentModal: React.FC<PatientAssignmentModalProps> = ({
  isOpen,
  onClose,
  patient,
  currentUser,
  onAssigned,
}) => {
  const [usersList, setUsersList] = useState<UserSession[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Form selections
  const [selectedClinicianId, setSelectedClinicianId] = useState<string>('');
  const [selectedAssistantId, setSelectedAssistantId] = useState<string>('');
  const [assignmentNote, setAssignmentNote] = useState<string>('');

  const isAdmin = currentUser.role === 'admin' || currentUser.role === 'superadmin';
  const isPharmacist = currentUser.role === 'pharmacist' || currentUser.role === 'pharmTech';

  useEffect(() => {
    if (isOpen && patient) {
      setSelectedClinicianId(patient.assigned_pharmacist_id || '');
      setSelectedAssistantId(patient.assigned_assistant_id || '');
      setAssignmentNote('');
      setErrorMessage(null);

      // Load pharmacy staff
      setLoadingUsers(true);
      api
        .getUsers()
        .then((allUsers) => {
          // Filter to patient's pharmacy
          const pharmacyUsers = allUsers.filter(
            (u) => currentUser.role === 'superadmin' || u.pharmacy_id === patient.pharmacy_id
          );
          setUsersList(pharmacyUsers);
        })
        .catch((err) => {
          console.error('Failed to load pharmacy users:', err);
          setErrorMessage('Could not load pharmacy staff members.');
        })
        .finally(() => setLoadingUsers(false));
    }
  }, [isOpen, patient, currentUser]);

  if (!isOpen || !patient) return null;

  // Filter available clinicians (Pharmacists & PharmTechs)
  const availableClinicians = usersList.filter(
    (u) => u.role === 'pharmacist' || u.role === 'pharmTech'
  );

  // Filter available assistants
  const availableAssistants = usersList.filter((u) => u.role === 'assistant');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSaving(true);

    try {
      const payload: {
        assigned_pharmacist_id?: string;
        assigned_assistant_id?: string;
        assignment_note?: string;
      } = {
        assignment_note: assignmentNote.trim() || undefined,
      };

      if (isAdmin) {
        payload.assigned_pharmacist_id = selectedClinicianId || '';
      }

      if (isAdmin || isPharmacist) {
        payload.assigned_assistant_id = selectedAssistantId || '';
      }

      const updated = await api.assignPatientCareTeam(patient.id, payload);
      onAssigned(updated);
      onClose();
    } catch (err: any) {
      console.error('Error assigning patient care team:', err);
      setErrorMessage(err.message || 'Failed to update patient care assignment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-full sm:max-w-xl w-full text-slate-800 space-y-0 max-h-[96vh] sm:max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 my-auto">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 bg-slate-900 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-600/30 border border-emerald-400 text-emerald-300 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base leading-tight truncate">Patient Care Assignment</h3>
              <p className="text-xs text-slate-300 truncate mt-0.5">
                Assign &amp; Reassign Clinicians and Assistants · {patient.name} ({patient.patient_number})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {errorMessage && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 flex items-start gap-2 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Access Policy Posture Notice */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <div className="flex items-center gap-2 font-bold text-slate-900 text-xs">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>
                {isAdmin
                  ? 'Administrator Care Assignment & Reassignment Control'
                  : 'Pharmacist Delegated Assistant Assignment'}
              </span>
            </div>
            <p className="text-slate-600 text-[11px] leading-relaxed">
              {isAdmin
                ? 'As Pharmacy Administrator, you have full authority to assign or reassign patients to any Pharmacist or PharmTech, as well as assign or reassign patients to Pharmacy Assistants.'
                : 'As Clinical Pharmacist, you can assign and reassign this patient to any operational Pharmacy Assistant for follow-ups and delivery. Primary clinician reassignment is reserved for Facility Administrators.'}
            </p>
          </div>

          {/* SECTION 1: Lead Clinician (Pharmacist / PharmTech) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-bold text-slate-900 flex items-center gap-1.5">
                <Stethoscope className="w-4 h-4 text-emerald-600" />
                <span>Assigned Lead Clinician (Pharmacist / PharmTech)</span>
              </label>
              {!isAdmin && (
                <span className="flex items-center gap-1 text-[11px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 font-medium">
                  <Lock className="w-3 h-3 text-amber-600" />
                  <span>Admin managed</span>
                </span>
              )}
            </div>

            {isAdmin ? (
              <div className="space-y-2">
                <p className="text-[11px] text-slate-500">
                  Select a clinical pharmacist or pharmacy technician from this facility to take ownership of this patient&apos;s therapy management.
                </p>
                <div className="grid grid-cols-1 gap-1.5 max-h-48 overflow-y-auto pr-1">
                  {availableClinicians.length === 0 ? (
                    <div className="p-3 border border-dashed border-slate-300 rounded-lg text-slate-500 text-center">
                      {loadingUsers ? 'Loading clinicians...' : 'No other clinicians registered for this pharmacy.'}
                    </div>
                  ) : (
                    availableClinicians.map((clinician) => {
                      const isSelected = selectedClinicianId === clinician.id;
                      return (
                        <div
                          key={clinician.id}
                          onClick={() => setSelectedClinicianId(clinician.id)}
                          className={`p-2.5 rounded-lg border text-left cursor-pointer transition-all flex items-center justify-between ${
                            isSelected
                              ? 'bg-emerald-50 border-emerald-500 text-emerald-950 font-semibold shadow-xs'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                                isSelected
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-100 text-slate-600 border border-slate-200'
                              }`}
                            >
                              {clinician.name[0]}
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-xs truncate">{clinician.name}</div>
                              <div className="text-[10px] text-slate-500 flex items-center gap-2">
                                <span className="uppercase font-mono font-bold text-emerald-700">
                                  {clinician.role === 'pharmacist' ? 'Pharmacist' : 'PharmTech'}
                                </span>
                                <span>·</span>
                                <span className="font-mono">{clinician.phone || clinician.email}</span>
                              </div>
                            </div>
                          </div>
                          <div className="shrink-0 flex items-center gap-2">
                            {patient.assigned_pharmacist_id === clinician.id && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                                Current
                              </span>
                            )}
                            <div
                              className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                                isSelected ? 'border-emerald-600 bg-emerald-600' : 'border-slate-300'
                              }`}
                            >
                              {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              /* Read-only clinician view for pharmacist */
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-xs">
                    {(patient.assigned_pharmacist_name || 'U')[0]}
                  </div>
                  <div>
                    <div className="font-semibold text-slate-900 text-xs">
                      {patient.assigned_pharmacist_name || 'Unassigned Clinician'}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Primary Supervising Clinician for Medication Therapy Management (MTM)
                    </div>
                  </div>
                </div>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded">
                  Active Lead
                </span>
              </div>
            )}
          </div>

          {/* SECTION 2: Pharmacy Assistant Assignment (Admin AND Pharmacist Allowed!) */}
          <div className="space-y-2 pt-2 border-t border-slate-200">
            <div className="flex items-center justify-between">
              <label className="font-bold text-slate-900 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-cyan-600" />
                <span>Assigned Pharmacy Assistant (Operational Support)</span>
              </label>
              <span className="text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 font-medium">
                Admin &amp; Pharmacist Managed
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Assign or reassign an assistant to handle courier delivery coordination, vital check reminder calls, and patient follow-up.
            </p>

            <div className="grid grid-cols-1 gap-1.5 max-h-48 overflow-y-auto pr-1">
              {/* Option to unassign / clear assistant */}
              <div
                onClick={() => setSelectedAssistantId('')}
                className={`p-2.5 rounded-lg border text-left cursor-pointer transition-all flex items-center justify-between ${
                  selectedAssistantId === ''
                    ? 'bg-slate-100 border-slate-400 text-slate-900 font-semibold'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center font-bold text-xs">
                    —
                  </div>
                  <div>
                    <span className="font-semibold text-xs">None / Unassigned</span>
                    <span className="text-[10px] text-slate-400 block">No dedicated assistant assigned</span>
                  </div>
                </div>
                <div
                  className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                    selectedAssistantId === '' ? 'border-slate-800 bg-slate-800' : 'border-slate-300'
                  }`}
                >
                  {selectedAssistantId === '' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                </div>
              </div>

              {availableAssistants.map((assistant) => {
                const isSelected = selectedAssistantId === assistant.id;
                return (
                  <div
                    key={assistant.id}
                    onClick={() => setSelectedAssistantId(assistant.id)}
                    className={`p-2.5 rounded-lg border text-left cursor-pointer transition-all flex items-center justify-between ${
                      isSelected
                        ? 'bg-cyan-50 border-cyan-500 text-cyan-950 font-semibold shadow-xs'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                          isSelected
                            ? 'bg-cyan-700 text-white'
                            : 'bg-slate-100 text-slate-600 border border-slate-200'
                        }`}
                      >
                        {assistant.name[0]}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-xs truncate">{assistant.name}</div>
                        <div className="text-[10px] text-slate-500 flex items-center gap-2">
                          <span className="uppercase font-mono font-bold text-cyan-800">Assistant</span>
                          <span>·</span>
                          <span className="font-mono">{assistant.phone || assistant.email}</span>
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 flex items-center gap-2">
                      {patient.assigned_assistant_id === assistant.id && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                          Current
                        </span>
                      )}
                      <div
                        className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                          isSelected ? 'border-cyan-600 bg-cyan-600' : 'border-slate-300'
                        }`}
                      >
                        {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* SECTION 3: Rationale / Reassignment Audit Note */}
          <div className="space-y-1.5 pt-2 border-t border-slate-200">
            <label className="font-bold text-slate-700">Reassignment Rationale &amp; Audit Note (Optional)</label>
            <input
              type="text"
              value={assignmentNote}
              onChange={(e) => setAssignmentNote(e.target.value)}
              placeholder="e.g. Workload rebalancing, maternity leave cover, specialized chronic adherence..."
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-slate-900"
            />
          </div>

          {/* Bottom Actions */}
          <div className="pt-3 border-t border-slate-200 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer text-center min-h-[42px] sm:min-h-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shadow-sm disabled:opacity-50 min-h-[44px] sm:min-h-0"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{saving ? 'Saving Care Assignment...' : 'Confirm Care Assignment'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
