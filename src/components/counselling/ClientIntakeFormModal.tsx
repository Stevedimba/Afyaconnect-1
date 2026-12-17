import React, { useEffect, useState } from 'react';
import {
  X,
  CheckCircle2,
  AlertTriangle,
  Save,
  Send,
  Upload,
  Lock,
} from 'lucide-react';
import {
  CounsellingClientProfile,
  CounsellingIntakeRecord,
} from '../../types';
import { api } from '../../services/api';
import {
  useCreateForm,
  emitAppToast,
  sanitizeFriendlyErrorMessage,
} from '../../hooks/useCreateForm';
import { FormBannerError, FormSubmitButton } from '../common/FormError';

interface ClientIntakeFormModalProps {
  facilityId: string;
  bookingId: string;
  bookingReference: string;
  canEditOfficialSection12: boolean;
  isIntakeCounsellor: boolean;
  isMinor?: boolean;
  customerId?: string;
  isClientPreIntake?: boolean;
  onClose: () => void;
  onSaved: () => void;
}

const SECTIONS = [
  '1. Interview & Client Code',
  '2. Client Personal Details',
  '3. Family Background',
  '4. Education, Work & Referral',
  '5. Health & Counselling History',
  '6. Mental Health & Safety',
  '7. Presenting Issues',
  '8. Onset, Symptoms & Goals',
  '9. Emergency Contact',
  '10. Declaration & Assent',
  '11. Counsellor Allocation',
  '12. Official Use Only',
];

const PRESENTING_ISSUES = [
  'Anxiety / Panic',
  'Depression / Low Mood',
  'Grief & Bereavement',
  'Work / Occupational Stress',
  'Relationship / Couple Conflict',
  'Family Dynamics / Parenting',
  'Trauma / PTSD',
  'Substance / Alcohol Use',
  'Academic / Career Stress',
  'Adolescent / Behavioural Support',
  'Identity / Self-Esteem',
  'Chronic Illness Adjustment',
];

const DAYS_OF_WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const ClientIntakeFormModal: React.FC<ClientIntakeFormModalProps> = ({
  facilityId,
  bookingId,
  bookingReference,
  canEditOfficialSection12,
  isIntakeCounsellor,
  isMinor = false,
  customerId,
  isClientPreIntake = false,
  onClose,
  onSaved,
}) => {
  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSection] = useState(0);
  const [intake, setIntake] = useState<CounsellingIntakeRecord | null>(null);
  const [clientProfile, setClientProfile] = useState<CounsellingClientProfile | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const intakeFormHook = useCreateForm<never>();

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getCounsellingIntakeForm(facilityId, bookingId, customerId)
      .then((res) => {
        if (!active) return;
        setIntake(res.intake);
        setClientProfile(res.client_profile);
      })
      .catch((err: any) => {
        if (active) setErrorMsg(sanitizeFriendlyErrorMessage(err?.message) || 'Unable to load intake form.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [facilityId, bookingId, customerId]);

  const isLockedForIntake =
    isIntakeCounsellor &&
    intake &&
    ['submitted_for_review', 'reviewed'].includes(intake.status);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !intake) return;
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('Supporting document must be under 10MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const nextDoc = {
        id: `doc-${Date.now()}`,
        file_name: file.name,
        mime_type: file.type || 'application/pdf',
        data_base64: String(reader.result || ''),
        uploaded_by_name: 'Intake Staff',
        uploaded_at: new Date().toISOString(),
      };
      setIntake((prev) =>
        prev
          ? {
              ...prev,
              supporting_documents: [...prev.supporting_documents, nextDoc],
            }
          : prev
      );
    };
    reader.readAsDataURL(file);
  };

  const handleSaveDraft = async () => {
    if (!intake) return;
    setErrorMsg(null);
    await intakeFormHook.runSubmit(
      async () => {
        const res = await api.saveCounsellingIntakeForm(facilityId, bookingId, intake, customerId);
        setIntake(res.intake);
        setSuccessMsg('Intake draft saved cleanly. You can resume anytime.');
        emitAppToast('Intake draft saved successfully', 'success');
        setTimeout(() => setSuccessMsg(null), 3500);
        onSaved();
      },
      {
        fallbackMessage: 'Could not save intake draft. Please try again.',
      }
    );
  };

  const handleSubmitForReview = async () => {
    if (!intake) return;
    setErrorMsg(null);
    await intakeFormHook.runSubmit(
      async () => {
        await api.saveCounsellingIntakeForm(facilityId, bookingId, intake, customerId);
        const res = await api.submitCounsellingIntakeForm(facilityId, bookingId);
        setIntake(res.intake);
        emitAppToast('Intake form submitted for clinical review', 'success');
        onSaved();
        onClose();
      },
      {
        fallbackMessage: 'Could not submit intake for clinical review. Please try again.',
      }
    );
  };

  const togglePresentingIssue = (issue: string) => {
    if (!intake || isLockedForIntake) return;
    const exists = intake.section_7_presenting_issues.selected_issues.includes(issue);
    const next = exists
      ? intake.section_7_presenting_issues.selected_issues.filter((i) => i !== issue)
      : [...intake.section_7_presenting_issues.selected_issues, issue];
    setIntake({
      ...intake,
      section_7_presenting_issues: { ...intake.section_7_presenting_issues, selected_issues: next },
    });
  };

  const toggleDay = (day: string) => {
    if (!intake || isLockedForIntake) return;
    const exists = intake.section_8_onset_goals.available_days.includes(day);
    const next = exists
      ? intake.section_8_onset_goals.available_days.filter((d) => d !== day)
      : [...intake.section_8_onset_goals.available_days, day];
    setIntake({
      ...intake,
      section_8_onset_goals: { ...intake.section_8_onset_goals, available_days: next },
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full h-[90vh] flex flex-col text-xs max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-5xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Client Intake &amp; Consent Form (v1.0) · {bookingReference}
            </h3>
            <p className="text-[11px] text-slate-500">
              Client: <strong>{clientProfile?.full_name || '—'}</strong> ({clientProfile?.client_code}) · Status:{' '}
              <strong className="uppercase text-emerald-700">{intake?.status?.replace(/_/g, ' ') || 'Loading'}</strong>
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading ? (
          <div className="flex-1 flex items-center justify-center text-slate-500">Loading 12-Section Intake Form...</div>
        ) : !intake ? (
          <div className="flex-1 flex items-center justify-center p-6 text-rose-700">{errorMsg || 'Unavailable'}</div>
        ) : (
          <div className="flex-1 flex min-h-0 overflow-hidden">
            {/* Section Sidebar */}
            <aside className="w-60 border-r border-slate-200 bg-slate-50 p-3 overflow-y-auto shrink-0 space-y-1">
              {SECTIONS.map((label, idx) => {
                if (idx === 11 && !canEditOfficialSection12) {
                  return (
                    <div
                      key={label}
                      className="px-3 py-2 rounded-lg text-slate-400 flex items-center justify-between text-[11px]"
                    >
                      <span className="truncate">{label}</span>
                      <Lock className="w-3 h-3 shrink-0" />
                    </div>
                  );
                }
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setActiveSection(idx)}
                    className={`w-full text-left px-3 py-2 rounded-lg font-medium transition-colors cursor-pointer ${
                      activeSection === idx
                        ? 'bg-slate-900 text-white font-semibold'
                        : 'text-slate-700 hover:bg-slate-200/70'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </aside>

            {/* Section Body */}
            <div className="flex-1 p-6 overflow-y-auto space-y-4">
              {isLockedForIntake && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>This intake form has been submitted for clinical review and is locked against Intake Counsellor modifications.</span>
                </div>
              )}
              <FormBannerError message={errorMsg || intakeFormHook.fieldErrors.form} />
              {successMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              {/* Section 1 */}
              {activeSection === 0 && (
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-slate-900">Section 1: Interview &amp; Client Code</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Client Code</label>
                      <input
                        type="text"
                        value={intake.section_1_interview.client_code}
                        readOnly
                        className="w-full px-3 py-2 border border-slate-200 bg-slate-50 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Interviewer Name</label>
                      <input
                        type="text"
                        value={intake.section_1_interview.interviewer_name}
                        disabled={Boolean(isLockedForIntake)}
                        onChange={(e) =>
                          setIntake({
                            ...intake,
                            section_1_interview: { ...intake.section_1_interview, interviewer_name: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Date of Interview</label>
                      <input
                        type="date"
                        value={intake.section_1_interview.date_of_interview}
                        disabled={Boolean(isLockedForIntake)}
                        onChange={(e) =>
                          setIntake({
                            ...intake,
                            section_1_interview: { ...intake.section_1_interview, date_of_interview: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Time of Interview</label>
                      <input
                        type="time"
                        value={intake.section_1_interview.time_of_interview}
                        disabled={Boolean(isLockedForIntake)}
                        onChange={(e) =>
                          setIntake({
                            ...intake,
                            section_1_interview: { ...intake.section_1_interview, time_of_interview: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Section 2 */}
              {activeSection === 1 && (
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-slate-900">Section 2: Client Personal Details</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Full Name</label>
                      <input
                        type="text"
                        value={intake.section_2_personal.full_name}
                        disabled={Boolean(isLockedForIntake)}
                        onChange={(e) =>
                          setIntake({
                            ...intake,
                            section_2_personal: { ...intake.section_2_personal, full_name: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Phone Number</label>
                      <input
                        type="text"
                        value={intake.section_2_personal.phone_number}
                        disabled={Boolean(isLockedForIntake)}
                        onChange={(e) =>
                          setIntake({
                            ...intake,
                            section_2_personal: { ...intake.section_2_personal, phone_number: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Email Address</label>
                      <input
                        type="email"
                        value={intake.section_2_personal.email_address}
                        disabled={Boolean(isLockedForIntake)}
                        onChange={(e) =>
                          setIntake({
                            ...intake,
                            section_2_personal: { ...intake.section_2_personal, email_address: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Preferred Mode &amp; Callback Time</label>
                      <div className="flex gap-2">
                        <select
                          value={intake.section_2_personal.preferred_contact_mode}
                          disabled={Boolean(isLockedForIntake)}
                          onChange={(e) =>
                            setIntake({
                              ...intake,
                              section_2_personal: { ...intake.section_2_personal, preferred_contact_mode: e.target.value as any },
                            })
                          }
                          className="px-2 py-2 border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="Phone">Phone</option>
                          <option value="SMS">SMS</option>
                          <option value="Email">Email</option>
                          <option value="WhatsApp">WhatsApp</option>
                          <option value="Other">Other</option>
                        </select>
                        <input
                          type="text"
                          value={intake.section_2_personal.preferred_callback_time}
                          disabled={Boolean(isLockedForIntake)}
                          onChange={(e) =>
                            setIntake({
                              ...intake,
                              section_2_personal: { ...intake.section_2_personal, preferred_callback_time: e.target.value },
                            })
                          }
                          placeholder="e.g. Weekdays 2-4 PM"
                          className="flex-1 px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Residence</label>
                      <input
                        type="text"
                        value={intake.section_2_personal.residence}
                        disabled={Boolean(isLockedForIntake)}
                        onChange={(e) =>
                          setIntake({
                            ...intake,
                            section_2_personal: { ...intake.section_2_personal, residence: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Age &amp; Gender</label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={intake.section_2_personal.age}
                          disabled={Boolean(isLockedForIntake)}
                          onChange={(e) =>
                            setIntake({
                              ...intake,
                              section_2_personal: { ...intake.section_2_personal, age: e.target.value },
                            })
                          }
                          placeholder="Age"
                          className="w-24 px-3 py-2 border border-slate-300 rounded-lg"
                        />
                        <select
                          value={intake.section_2_personal.gender}
                          disabled={Boolean(isLockedForIntake)}
                          onChange={(e) =>
                            setIntake({
                              ...intake,
                              section_2_personal: { ...intake.section_2_personal, gender: e.target.value as any },
                            })
                          }
                          className="flex-1 px-3 py-2 border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="">Select gender...</option>
                          <option value="Female">Female</option>
                          <option value="Male">Male</option>
                          <option value="Non-binary">Non-binary</option>
                          <option value="Prefer not to say">Prefer not to say</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Nationality &amp; Religion</label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={intake.section_2_personal.nationality}
                          disabled={Boolean(isLockedForIntake)}
                          onChange={(e) =>
                            setIntake({
                              ...intake,
                              section_2_personal: { ...intake.section_2_personal, nationality: e.target.value },
                            })
                          }
                          placeholder="Nationality"
                          className="flex-1 px-3 py-2 border border-slate-300 rounded-lg"
                        />
                        <input
                          type="text"
                          value={intake.section_2_personal.religion}
                          disabled={Boolean(isLockedForIntake)}
                          onChange={(e) =>
                            setIntake({
                              ...intake,
                              section_2_personal: { ...intake.section_2_personal, religion: e.target.value },
                            })
                          }
                          placeholder="Religion"
                          className="flex-1 px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Marital Status</label>
                      <select
                        value={intake.section_2_personal.marital_status}
                        disabled={Boolean(isLockedForIntake)}
                        onChange={(e) =>
                          setIntake({
                            ...intake,
                            section_2_personal: { ...intake.section_2_personal, marital_status: e.target.value as any },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">Select...</option>
                        <option value="Single">Single</option>
                        <option value="Married">Married</option>
                        <option value="Separated">Separated</option>
                        <option value="Divorced">Divorced</option>
                        <option value="Widowed">Widowed</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                  </div>
                  <div className="pt-2 flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={intake.section_2_personal.has_children}
                        disabled={Boolean(isLockedForIntake)}
                        onChange={(e) =>
                          setIntake({
                            ...intake,
                            section_2_personal: { ...intake.section_2_personal, has_children: e.target.checked },
                          })
                        }
                      />
                      <span className="font-semibold">Client has children</span>
                    </label>
                    {intake.section_2_personal.has_children && (
                      <>
                        <input
                          type="text"
                          value={intake.section_2_personal.number_of_children || ''}
                          disabled={Boolean(isLockedForIntake)}
                          onChange={(e) =>
                            setIntake({
                              ...intake,
                              section_2_personal: { ...intake.section_2_personal, number_of_children: e.target.value },
                            })
                          }
                          placeholder="Number of children"
                          className="px-3 py-1.5 border border-slate-300 rounded-lg"
                        />
                        <input
                          type="text"
                          value={intake.section_2_personal.children_ages_and_gender || ''}
                          disabled={Boolean(isLockedForIntake)}
                          onChange={(e) =>
                            setIntake({
                              ...intake,
                              section_2_personal: { ...intake.section_2_personal, children_ages_and_gender: e.target.value },
                            })
                          }
                          placeholder="Ages and gender"
                          className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg"
                        />
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Section 3 */}
              {activeSection === 2 && (
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-slate-900">Section 3: Family Background</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Number of Siblings</label>
                      <input
                        type="text"
                        value={intake.section_3_family.number_of_siblings}
                        disabled={Boolean(isLockedForIntake)}
                        onChange={(e) =>
                          setIntake({
                            ...intake,
                            section_3_family: { ...intake.section_3_family, number_of_siblings: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Birth Order Position</label>
                      <input
                        type="text"
                        value={intake.section_3_family.birth_order_position}
                        disabled={Boolean(isLockedForIntake)}
                        onChange={(e) =>
                          setIntake({
                            ...intake,
                            section_3_family: { ...intake.section_3_family, birth_order_position: e.target.value },
                          })
                        }
                        placeholder="e.g. 2nd of 4"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Parents Status / Relationship</label>
                    <textarea
                      rows={3}
                      value={intake.section_3_family.parents_status_or_relationship}
                      disabled={Boolean(isLockedForIntake)}
                      onChange={(e) =>
                        setIntake({
                          ...intake,
                          section_3_family: { ...intake.section_3_family, parents_status_or_relationship: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}

              {/* Section 4 */}
              {activeSection === 3 && (
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-slate-900">Section 4: Education, Work &amp; Referral</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Highest Qualification</label>
                      <input
                        type="text"
                        value={intake.section_4_education_work.highest_qualification}
                        disabled={Boolean(isLockedForIntake)}
                        onChange={(e) =>
                          setIntake({
                            ...intake,
                            section_4_education_work: { ...intake.section_4_education_work, highest_qualification: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Occupation</label>
                      <input
                        type="text"
                        value={intake.section_4_education_work.occupation}
                        disabled={Boolean(isLockedForIntake)}
                        onChange={(e) =>
                          setIntake({
                            ...intake,
                            section_4_education_work: { ...intake.section_4_education_work, occupation: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Employer / Place of Work / School</label>
                      <input
                        type="text"
                        value={intake.section_4_education_work.employer_place_of_work}
                        disabled={Boolean(isLockedForIntake)}
                        onChange={(e) =>
                          setIntake({
                            ...intake,
                            section_4_education_work: { ...intake.section_4_education_work, employer_place_of_work: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">How Client Heard About Centre</label>
                      <select
                        value={intake.section_4_education_work.referral_source}
                        disabled={Boolean(isLockedForIntake)}
                        onChange={(e) =>
                          setIntake({
                            ...intake,
                            section_4_education_work: { ...intake.section_4_education_work, referral_source: e.target.value as any },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="Self">Self</option>
                        <option value="Friend">Friend</option>
                        <option value="Family">Family</option>
                        <option value="Doctor">Doctor</option>
                        <option value="Social Media">Social Media</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* Section 5 */}
              {activeSection === 4 && (
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-slate-900">Section 5: Health &amp; Counselling History</h4>
                  <div className="space-y-2.5">
                    {[
                      {
                        flagKey: 'previous_counselling',
                        textKey: 'previous_counselling_details',
                        label: 'Previous counselling or therapy experience?',
                        placeholder: 'Describe previous counselling context/dates...',
                      },
                      {
                        flagKey: 'seen_doctor_last_12_months',
                        textKey: 'doctor_or_hospital_name',
                        label: 'Seen a doctor / specialist in the last 12 months?',
                        placeholder: 'Doctor or hospital name...',
                      },
                      {
                        flagKey: 'currently_on_medication',
                        textKey: 'medication_description',
                        label: 'Currently taking medical medication?',
                        placeholder: 'Medication name & purpose...',
                      },
                      {
                        flagKey: 'psychological_medication',
                        textKey: 'psychological_medication_details',
                        label: 'Taking psychiatric / psychological medication?',
                        placeholder: 'Psychiatric medication details...',
                      },
                      {
                        flagKey: 'consumes_alcohol_or_drugs',
                        textKey: 'alcohol_or_drugs_details',
                        label: 'Consumes alcohol or recreational substances?',
                        placeholder: 'Frequency / details...',
                      },
                    ].map((row) => {
                      const checked = Boolean((intake.section_5_health_history as any)[row.flagKey]);
                      return (
                        <div key={row.flagKey} className="p-3 border border-slate-200 rounded-lg space-y-2">
                          <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={Boolean(isLockedForIntake)}
                              onChange={(e) =>
                                setIntake({
                                  ...intake,
                                  section_5_health_history: {
                                    ...intake.section_5_health_history,
                                    [row.flagKey]: e.target.checked,
                                  },
                                })
                              }
                            />
                            <span>{row.label}</span>
                          </label>
                          {checked && (
                            <input
                              type="text"
                              value={(intake.section_5_health_history as any)[row.textKey] || ''}
                              disabled={Boolean(isLockedForIntake)}
                              onChange={(e) =>
                                setIntake({
                                  ...intake,
                                  section_5_health_history: {
                                    ...intake.section_5_health_history,
                                    [row.textKey]: e.target.value,
                                  },
                                })
                              }
                              placeholder={row.placeholder}
                              className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                            />
                          )}
                        </div>
                      );
                    })}
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Brief Medical History</label>
                      <textarea
                        rows={2}
                        value={intake.section_5_health_history.brief_medical_history}
                        disabled={Boolean(isLockedForIntake)}
                        onChange={(e) =>
                          setIntake({
                            ...intake,
                            section_5_health_history: { ...intake.section_5_health_history, brief_medical_history: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Section 6: Clinical Safety Escalation */}
              {activeSection === 5 && (
                <div className="space-y-4">
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-900 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <strong>Strict Clinical Escalation Boundary:</strong> Section 6 risk indicators route immediately to the Clinical Counselling Manager / Clinical Director. Non-clinical Centre Administrators, SuperAdmin, Finance, and Receptionists never see these clinical safety disclosures.
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {[
                      { key: 'experiencing_suicidal_thoughts', label: 'Experiencing suicidal thoughts or ideation' },
                      { key: 'self_harm_history_or_urge', label: 'Self-harm history or current urge' },
                      { key: 'harm_to_others_concern', label: 'Concern of harm to others' },
                      { key: 'experiencing_abuse_or_violence', label: 'Experiencing abuse, neglect, or domestic violence' },
                      { key: 'minor_safeguarding_concern', label: 'Minor safeguarding / child protection concern' },
                      { key: 'flagged_for_clinical_review', label: 'Explicitly flag for urgent Clinical Manager review' },
                    ].map((item) => (
                      <label
                        key={item.key}
                        className="flex items-center gap-2 p-3 border border-slate-200 rounded-lg cursor-pointer font-semibold text-slate-800"
                      >
                        <input
                          type="checkbox"
                          checked={Boolean((intake.section_6_mental_health_safety as any)[item.key])}
                          disabled={Boolean(isLockedForIntake)}
                          onChange={(e) =>
                            setIntake({
                              ...intake,
                              section_6_mental_health_safety: {
                                ...intake.section_6_mental_health_safety,
                                [item.key]: e.target.checked,
                              },
                            })
                          }
                        />
                        <span>{item.label}</span>
                      </label>
                    ))}
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Immediate Safety Risk Level</label>
                    <select
                      value={intake.section_6_mental_health_safety.immediate_safety_risk_level}
                      disabled={Boolean(isLockedForIntake)}
                      onChange={(e) =>
                        setIntake({
                          ...intake,
                          section_6_mental_health_safety: {
                            ...intake.section_6_mental_health_safety,
                            immediate_safety_risk_level: e.target.value as any,
                          },
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="none">None Identified</option>
                      <option value="low">Low</option>
                      <option value="moderate">Moderate — Clinical Review Recommended</option>
                      <option value="immediate_concern">Immediate Safety Concern — Urgent Escalation</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Clinical Safety &amp; Escalation Notes</label>
                    <textarea
                      rows={3}
                      value={intake.section_6_mental_health_safety.safety_notes}
                      disabled={Boolean(isLockedForIntake)}
                      onChange={(e) =>
                        setIntake({
                          ...intake,
                          section_6_mental_health_safety: { ...intake.section_6_mental_health_safety, safety_notes: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}

              {/* Section 7 */}
              {activeSection === 6 && (
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-slate-900">Section 7: Presenting Issues</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {PRESENTING_ISSUES.map((issue) => (
                      <label key={issue} className="flex items-center gap-2 p-2.5 border border-slate-200 rounded-lg cursor-pointer">
                        <input
                          type="checkbox"
                          checked={intake.section_7_presenting_issues.selected_issues.includes(issue)}
                          disabled={Boolean(isLockedForIntake)}
                          onChange={() => togglePresentingIssue(issue)}
                        />
                        <span>{issue}</span>
                      </label>
                    ))}
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Other Issue (Specify)</label>
                    <input
                      type="text"
                      value={intake.section_7_presenting_issues.other_issue_text || ''}
                      disabled={Boolean(isLockedForIntake)}
                      onChange={(e) =>
                        setIntake({
                          ...intake,
                          section_7_presenting_issues: { ...intake.section_7_presenting_issues, other_issue_text: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Brief Explanation</label>
                    <textarea
                      rows={3}
                      value={intake.section_7_presenting_issues.brief_explanation}
                      disabled={Boolean(isLockedForIntake)}
                      onChange={(e) =>
                        setIntake({
                          ...intake,
                          section_7_presenting_issues: { ...intake.section_7_presenting_issues, brief_explanation: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}

              {/* Section 8 */}
              {activeSection === 7 && (
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-slate-900">Section 8: Onset, Symptoms &amp; Goals</h4>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">When Issues Began</label>
                    <input
                      type="text"
                      value={intake.section_8_onset_goals.issues_begin_when}
                      disabled={Boolean(isLockedForIntake)}
                      onChange={(e) =>
                        setIntake({
                          ...intake,
                          section_8_onset_goals: { ...intake.section_8_onset_goals, issues_begin_when: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Major Disruptive Symptoms</label>
                    <textarea
                      rows={2}
                      value={intake.section_8_onset_goals.major_disruptive_symptoms}
                      disabled={Boolean(isLockedForIntake)}
                      onChange={(e) =>
                        setIntake({
                          ...intake,
                          section_8_onset_goals: { ...intake.section_8_onset_goals, major_disruptive_symptoms: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Therapy Goals</label>
                    <textarea
                      rows={2}
                      value={intake.section_8_onset_goals.therapy_goals}
                      disabled={Boolean(isLockedForIntake)}
                      onChange={(e) =>
                        setIntake({
                          ...intake,
                          section_8_onset_goals: { ...intake.section_8_onset_goals, therapy_goals: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Available Days &amp; Preferred Time</label>
                    <div className="flex flex-wrap gap-2 mb-2">
                      {DAYS_OF_WEEK.map((d) => (
                        <button
                          key={d}
                          type="button"
                          disabled={Boolean(isLockedForIntake)}
                          onClick={() => toggleDay(d)}
                          className={`px-2.5 py-1 rounded-md border font-semibold cursor-pointer ${
                            intake.section_8_onset_goals.available_days.includes(d)
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'border-slate-300 text-slate-700'
                          }`}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={intake.section_8_onset_goals.preferred_time}
                        disabled={Boolean(isLockedForIntake)}
                        onChange={(e) =>
                          setIntake({
                            ...intake,
                            section_8_onset_goals: { ...intake.section_8_onset_goals, preferred_time: e.target.value },
                          })
                        }
                        placeholder="Preferred session time"
                        className="px-3 py-2 border border-slate-300 rounded-lg"
                      />
                      <input
                        type="text"
                        value={intake.section_8_onset_goals.fluent_languages}
                        disabled={Boolean(isLockedForIntake)}
                        onChange={(e) =>
                          setIntake({
                            ...intake,
                            section_8_onset_goals: { ...intake.section_8_onset_goals, fluent_languages: e.target.value },
                          })
                        }
                        placeholder="Fluent languages"
                        className="px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Section 9 */}
              {activeSection === 8 && (
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-slate-900">Section 9: Emergency Contact</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Contact Name</label>
                      <input
                        type="text"
                        value={intake.section_9_emergency_contact.name}
                        disabled={Boolean(isLockedForIntake)}
                        onChange={(e) =>
                          setIntake({
                            ...intake,
                            section_9_emergency_contact: { ...intake.section_9_emergency_contact, name: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Phone Number</label>
                      <input
                        type="text"
                        value={intake.section_9_emergency_contact.phone_number}
                        disabled={Boolean(isLockedForIntake)}
                        onChange={(e) =>
                          setIntake({
                            ...intake,
                            section_9_emergency_contact: { ...intake.section_9_emergency_contact, phone_number: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Relationship</label>
                      <input
                        type="text"
                        value={intake.section_9_emergency_contact.relationship}
                        disabled={Boolean(isLockedForIntake)}
                        onChange={(e) =>
                          setIntake({
                            ...intake,
                            section_9_emergency_contact: { ...intake.section_9_emergency_contact, relationship: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Section 10 */}
              {activeSection === 9 && (
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-slate-900">Section 10: Client / Guardian Declaration &amp; Supporting Docs</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Declarant Name</label>
                      <input
                        type="text"
                        value={intake.section_10_declaration.declarant_name}
                        disabled={Boolean(isLockedForIntake)}
                        onChange={(e) =>
                          setIntake({
                            ...intake,
                            section_10_declaration: { ...intake.section_10_declaration, declarant_name: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Digital Signature</label>
                      <input
                        type="text"
                        value={intake.section_10_declaration.digital_signature}
                        disabled={Boolean(isLockedForIntake)}
                        onChange={(e) =>
                          setIntake({
                            ...intake,
                            section_10_declaration: { ...intake.section_10_declaration, digital_signature: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Date</label>
                      <input
                        type="date"
                        value={intake.section_10_declaration.declaration_date}
                        disabled={Boolean(isLockedForIntake)}
                        onChange={(e) =>
                          setIntake({
                            ...intake,
                            section_10_declaration: { ...intake.section_10_declaration, declaration_date: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  {(isMinor || clientProfile?.recipient_type === 'minor') && (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                      <p className="font-bold text-slate-900">Age-Appropriate Minor Assent</p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={intake.section_10_declaration.minor_assent_name || ''}
                          disabled={Boolean(isLockedForIntake)}
                          onChange={(e) =>
                            setIntake({
                              ...intake,
                              section_10_declaration: { ...intake.section_10_declaration, minor_assent_name: e.target.value },
                            })
                          }
                          placeholder="Minor Name"
                          className="px-3 py-2 border border-slate-300 rounded-lg"
                        />
                        <input
                          type="text"
                          value={intake.section_10_declaration.minor_assent_signature || ''}
                          disabled={Boolean(isLockedForIntake)}
                          onChange={(e) =>
                            setIntake({
                              ...intake,
                              section_10_declaration: { ...intake.section_10_declaration, minor_assent_signature: e.target.value },
                            })
                          }
                          placeholder="Minor Assent Signature"
                          className="px-3 py-2 border border-slate-300 rounded-lg"
                        />
                        <input
                          type="date"
                          value={intake.section_10_declaration.minor_assent_date || ''}
                          disabled={Boolean(isLockedForIntake)}
                          onChange={(e) =>
                            setIntake({
                              ...intake,
                              section_10_declaration: { ...intake.section_10_declaration, minor_assent_date: e.target.value },
                            })
                          }
                          className="px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                  )}

                  <div className="pt-2 border-t border-slate-200 space-y-2">
                    <label className="block font-semibold text-slate-700">Supporting Documents &amp; Interview Notes</label>
                    <textarea
                      rows={2}
                      value={intake.interview_notes || ''}
                      disabled={Boolean(isLockedForIntake)}
                      onChange={(e) => setIntake({ ...intake, interview_notes: e.target.value })}
                      placeholder="Intake interview observations..."
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                    {!isLockedForIntake && (
                      <label className="inline-flex items-center gap-2 px-3 py-1.5 border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50 font-semibold">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Attach Supporting Document</span>
                        <input type="file" onChange={handleFileUpload} className="hidden" />
                      </label>
                    )}
                    {intake.supporting_documents.length > 0 && (
                      <ul className="text-[11px] text-slate-600 space-y-1">
                        {intake.supporting_documents.map((d) => (
                          <li key={d.id}>· {d.file_name} (Uploaded {d.uploaded_at.slice(0, 10)})</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              {/* Section 11 */}
              {activeSection === 10 && (
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-slate-900">Section 11: Counsellor Allocation Details</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Counselling Begins Date</label>
                      <input
                        type="date"
                        value={intake.section_11_counsellor_details.counselling_begins_date}
                        disabled={Boolean(isLockedForIntake)}
                        onChange={(e) =>
                          setIntake({
                            ...intake,
                            section_11_counsellor_details: {
                              ...intake.section_11_counsellor_details,
                              counselling_begins_date: e.target.value,
                            },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Allocated Counsellor Name</label>
                      <input
                        type="text"
                        value={intake.section_11_counsellor_details.counsellor_name}
                        disabled={Boolean(isLockedForIntake)}
                        onChange={(e) =>
                          setIntake({
                            ...intake,
                            section_11_counsellor_details: {
                              ...intake.section_11_counsellor_details,
                              counsellor_name: e.target.value,
                            },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Section 12 */}
              {activeSection === 11 && canEditOfficialSection12 && (
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-slate-900">Section 12: Official Use Only (Authorised Clinical Personnel)</h4>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Number of Sessions Contracted</label>
                    <input
                      type="number"
                      min={1}
                      value={intake.section_12_official_use.sessions_contracted ?? ''}
                      onChange={(e) =>
                        setIntake({
                          ...intake,
                          section_12_official_use: {
                            ...intake.section_12_official_use,
                            sessions_contracted: e.target.value ? Number(e.target.value) : undefined,
                          },
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Additional Counsellor / Clinical Comments</label>
                    <textarea
                      rows={4}
                      value={intake.section_12_official_use.additional_counsellor_comments || ''}
                      onChange={(e) =>
                        setIntake({
                          ...intake,
                          section_12_official_use: {
                            ...intake.section_12_official_use,
                            additional_counsellor_comments: e.target.value,
                          },
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Footer Actions */}
        {!loading && intake && (
          <div className="px-6 py-3.5 border-t border-slate-200 flex items-center justify-between gap-3 bg-slate-50 shrink-0">
            <div className="text-[11px] text-slate-500">
              Section {activeSection + 1} of {SECTIONS.length} · All changes saved cleanly to clinical record
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer bg-white"
              >
                Close
              </button>
              {!isLockedForIntake && (
                <>
                  <FormSubmitButton
                    type="button"
                    onClick={handleSaveDraft}
                    isSubmitting={intakeFormHook.isSubmitting}
                    isSlow={intakeFormHook.isSlow}
                    label="Save Draft"
                    loadingLabel="Saving..."
                    icon={<Save className="w-3.5 h-3.5" />}
                    className="px-3.5 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer bg-white flex items-center gap-1.5 disabled:opacity-50"
                  />
                  {!isClientPreIntake && ['draft', 'in_progress'].includes(intake.status) && (
                    <FormSubmitButton
                      type="button"
                      onClick={handleSubmitForReview}
                      isSubmitting={intakeFormHook.isSubmitting}
                      isSlow={intakeFormHook.isSlow}
                      label="Submit for Clinical Review"
                      loadingLabel="Submitting..."
                      icon={<Send className="w-3.5 h-3.5" />}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                    />
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
