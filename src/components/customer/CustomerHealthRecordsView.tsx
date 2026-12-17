import React, { useState, useEffect } from 'react';
import {
  FileText,
  Share2,
  ShieldCheck,
  Lock,
  Clock,
  Trash2,
  Plus,
  CheckCircle2,
  Download,
  AlertCircle,
  Copy,
  ExternalLink,
  User,
  HeartPulse,
} from 'lucide-react';
import { CustomerProfile, ClinicalRecordShare, UserSession } from '../../types';
import { api } from '../../services/api';
import { useCreateForm, emitAppToast, sanitizeFriendlyErrorMessage } from '../../hooks/useCreateForm';
import {
  FormFieldError,
  FormBannerError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface CustomerHealthRecordsViewProps {
  customer: CustomerProfile | null;
  currentUser: UserSession;
  onNavigate: (tabId: string) => void;
}

export const CustomerHealthRecordsView: React.FC<CustomerHealthRecordsViewProps> = ({
  customer,
  currentUser,
  onNavigate,
}) => {
  const [shares, setShares] = useState<ClinicalRecordShare[]>([]);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [recipientName, setRecipientName] = useState('');
  const [recipientRole, setRecipientRole] = useState<'doctor' | 'pharmacist' | 'hospital'>('doctor');
  const [durationDays, setDurationDays] = useState<number>(7);
  const [shareDiagnoses, setShareDiagnoses] = useState(true);
  const [sharePrescriptions, setSharePrescriptions] = useState(true);
  const [shareVitals, setShareVitals] = useState(true);
  const [shareAllergies, setShareAllergies] = useState(true);
  const [copySuccess, setCopySuccess] = useState<string | null>(null);
  const shareForm = useCreateForm<'recipientName' | 'sections'>();

  useEffect(() => {
    loadShares();
  }, [currentUser.id]);

  const loadShares = async () => {
    try {
      const data = await api.getCustomerRecordShares(currentUser.id);
      setShares(data);
    } catch (err) {
      console.error('Failed to load record shares:', err);
    }
  };

  const handleCreateShare = async (e: React.FormEvent) => {
    e.preventDefault();
    const sharedSections: string[] = [];
    if (shareDiagnoses) sharedSections.push('Medical Conditions & Diagnoses');
    if (sharePrescriptions) sharedSections.push('Prescription & Medication History');
    if (shareVitals) sharedSections.push('Clinical Vitals & BP Trends');
    if (shareAllergies) sharedSections.push('Known Allergies & Sensitivities');

    const valid = shareForm.validateFields([
      { field: 'recipientName', value: recipientName, required: true },
      {
        field: 'sections',
        value: sharedSections.length > 0 ? 'ok' : '',
        required: true,
        requiredMessage: 'Select at least one health record section to share',
      },
    ]);
    if (!valid) return;

    await shareForm.runSubmit(async () => {
      const targetName = recipientName.trim();
      const newShare = await api.createCustomerRecordShare({
        customer_id: currentUser.id,
        recipient_name: targetName,
        recipient_role: recipientRole,
        duration_days: durationDays,
        shared_sections: sharedSections,
      });

      setShares((prev) => [newShare, ...prev]);
      setIsShareModalOpen(false);
      setRecipientName('');
      shareForm.resetFormState();
      emitAppToast(`Health record share created for ${targetName}`, 'success');
    });
  };

  const handleRevoke = async (shareId: string) => {
    try {
      await api.revokeCustomerRecordShare(shareId);
      setShares((prev) => prev.filter((s) => s.id !== shareId));
      emitAppToast('Record share access revoked successfully', 'success');
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message, err?.status), 'error');
    }
  };

  const copyToClipboard = (text: string, shareId: string) => {
    navigator.clipboard.writeText(text);
    setCopySuccess(shareId);
    setTimeout(() => setCopySuccess(null), 3000);
  };

  const handleDownloadSummary = () => {
    const summaryText = `
AFYACONNECT KENYA - OFFICIAL PATIENT HEALTH PASSPORT SUMMARY
============================================================
Patient Name: ${customer?.full_name || currentUser.name}
Customer ID: ${customer?.customer_id || currentUser.id || 'N/A'}
Date of Birth: ${customer?.dob || 'N/A'} (Gender: ${customer?.gender || 'N/A'})
County/Town: ${customer?.county ? `${customer.county}${customer?.town ? `, ${customer.town}` : ''}` : 'N/A'}
SHA / Insurance Number: ${customer?.sha_number || 'None'}
Emergency Contact: ${customer?.emergency_contact_name || 'N/A'} (${customer?.emergency_contact_phone || 'N/A'})

CLINICAL INFORMATION:
---------------------
Known Allergies: ${customer?.allergies?.join(', ') || 'No known drug allergies'}
Chronic Conditions: ${customer?.chronic_conditions?.join(', ') || 'None recorded'}
Current Regular Medications: ${customer?.current_medications?.join(', ') || 'None'}

Data Protection & Integrity:
Generated under the Kenya Data Protection Act, 2019 (ODPC Compliance Certificate).
Valid for clinical consultations and verified dispensary cross-referencing.
============================================================
`;

    const blob = new Blob([summaryText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `AfyaConnect_Health_Passport_${currentUser.id}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <FileText className="w-5 h-5 text-emerald-600" />
            My Personal Health Records &amp; Clinical Sharing
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Maintain your lifelong personal health passport, medical history, and grant time-bound consent to authorized doctors or pharmacies.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={handleDownloadSummary}
            className="py-2 px-3.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4 text-slate-600" />
            <span>Download Summary</span>
          </button>
          <button
            onClick={() => {
              shareForm.resetFormState();
              setIsShareModalOpen(true);
            }}
            className="py-2 px-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            <span>Share Records Securely</span>
          </button>
        </div>
      </div>

      {/* Health Passport Overview Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2 text-rose-700 font-bold text-xs uppercase tracking-wider">
            <AlertCircle className="w-4 h-4 text-rose-600" />
            <span>Known Allergies &amp; Alerts</span>
          </div>
          <div className="space-y-1.5">
            {customer?.allergies?.length ? (
              customer.allergies.map((all, i) => (
                <div key={i} className="p-2 bg-rose-50 border border-rose-200 rounded-lg text-xs font-semibold text-rose-900">
                  ⚠️ {all}
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-500">No known allergies on file.</p>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2 text-indigo-700 font-bold text-xs uppercase tracking-wider">
            <HeartPulse className="w-4 h-4 text-indigo-600" />
            <span>Chronic Conditions</span>
          </div>
          <div className="space-y-1.5">
            {customer?.chronic_conditions?.length ? (
              customer.chronic_conditions.map((cond, i) => (
                <div key={i} className="p-2 bg-indigo-50 border border-indigo-200 rounded-lg text-xs font-semibold text-indigo-900">
                  🩺 {cond}
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-500">No chronic illnesses recorded.</p>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2 text-emerald-700 font-bold text-xs uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Insurance &amp; SHA Membership</span>
          </div>
          <div className="space-y-2 text-xs">
            <div>
              <span className="text-slate-500">SHA Number:</span>
              <p className="font-mono font-bold text-slate-900">{customer?.sha_number || 'Not registered'}</p>
            </div>
            <div>
              <span className="text-slate-500">Private Provider:</span>
              <p className="font-bold text-slate-900">{customer?.insurance_provider || 'Self-Pay'}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Active Secure Shares Section */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Lock className="w-4 h-4 text-emerald-600" />
              Active Time-Bound Medical Record Shares
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Clinicians access your records via temporary, revocable tokens. You maintain 100% ownership under Kenya ODPC rules.
            </p>
          </div>
          <button
            onClick={() => setIsShareModalOpen(true)}
            className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 cursor-pointer"
          >
            + Create New Share
          </button>
        </div>

        {shares.length === 0 ? (
          <div className="p-8 bg-slate-50 rounded-xl text-center text-xs text-slate-500">
            No active medical record shares. You have not granted access to any external clinicians.
          </div>
        ) : (
          <div className="space-y-3">
            {shares.map((share) => (
              <div
                key={share.id}
                className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">{share.recipient_name}</span>
                    <span className="text-[10px] uppercase font-bold px-2 py-0.5 bg-blue-100 text-blue-900 rounded">
                      {share.recipient_role}
                    </span>
                    <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-semibold flex items-center gap-1">
                      <Clock className="w-3 h-3 text-emerald-600" />
                      Valid until {new Date(share.expires_at).toLocaleDateString()}
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-500 mt-1">
                    Shared: {(share.shared_sections || share.sections_included || []).join(', ')}
                  </p>

                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-[11px] font-mono bg-white px-2 py-1 rounded border border-slate-300 text-slate-700">
                      Token: {share.access_token || share.passcode || 'TOKEN'}
                    </span>
                    <button
                      onClick={() => copyToClipboard(share.access_token || share.passcode || '', share.id)}
                      className="text-xs font-semibold text-emerald-700 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{copySuccess === share.id ? 'Copied!' : 'Copy Passcode'}</span>
                    </button>
                  </div>
                </div>

                <button
                  onClick={() => handleRevoke(share.id)}
                  className="py-1.5 px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg font-semibold cursor-pointer transition-colors self-start sm:self-auto flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Revoke Access</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SHARE MODAL */}
      {isShareModalOpen && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-950/80 backdrop-blur-sm items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-6 space-y-4 shadow-2xl animate-in fade-in rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <h3 className="font-bold text-slate-900 text-sm pb-2 border-b border-slate-100 flex items-center gap-2">
              <Share2 className="w-4 h-4 text-emerald-600" />
              Secure Clinical Information Sharing
            </h3>

            <form ref={shareForm.formRef} noValidate onSubmit={handleCreateShare} className="space-y-3.5">
              <FormBannerError message={shareForm.fieldErrors.form} />
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Healthcare Professional or Clinic Name *
                </label>
                <input
                  name="recipientName"
                  type="text"
                  value={recipientName}
                  onChange={(e) => {
                    setRecipientName(e.target.value);
                    shareForm.clearFieldError('recipientName');
                  }}
                  placeholder="e.g. Dr. Jane Kamau or Aga Khan Hospital"
                  className={getInputErrorClass(shareForm.fieldErrors.recipientName)}
                />
                <FormFieldError message={shareForm.fieldErrors.recipientName} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Recipient Category</label>
                  <select
                    value={recipientRole}
                    onChange={(e) => setRecipientRole(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                  >
                    <option value="doctor">Medical Doctor</option>
                    <option value="pharmacist">Clinical Pharmacist</option>
                    <option value="hospital">Hospital / Lab</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Access Duration</label>
                  <select
                    value={durationDays}
                    onChange={(e) => setDurationDays(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                  >
                    <option value={1}>24 Hours (Emergency)</option>
                    <option value={7}>7 Days (Standard)</option>
                    <option value={30}>30 Days (Chronic Plan)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Select Data Sections to Include:
                </label>
                <div className="space-y-2 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={shareDiagnoses}
                      onChange={(e) => {
                        setShareDiagnoses(e.target.checked);
                        shareForm.clearFieldError('sections');
                      }}
                      className="w-4 h-4 rounded text-emerald-600"
                    />
                    <span>Medical Conditions &amp; Diagnoses</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sharePrescriptions}
                      onChange={(e) => {
                        setSharePrescriptions(e.target.checked);
                        shareForm.clearFieldError('sections');
                      }}
                      className="w-4 h-4 rounded text-emerald-600"
                    />
                    <span>Prescription &amp; Medication History</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={shareVitals}
                      onChange={(e) => {
                        setShareVitals(e.target.checked);
                        shareForm.clearFieldError('sections');
                      }}
                      className="w-4 h-4 rounded text-emerald-600"
                    />
                    <span>Blood Pressure &amp; Clinical Vitals Trends</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={shareAllergies}
                      onChange={(e) => {
                        setShareAllergies(e.target.checked);
                        shareForm.clearFieldError('sections');
                      }}
                      className="w-4 h-4 rounded text-emerald-600"
                    />
                    <span>Known Drug Allergies</span>
                  </label>
                </div>
                <FormFieldError message={shareForm.fieldErrors.sections} />
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    shareForm.resetFormState();
                    setIsShareModalOpen(false);
                  }}
                  className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <div className="flex-1 [&>div]:items-stretch">
                  <FormSubmitButton
                    isSubmitting={shareForm.isSubmitting}
                    isSlow={shareForm.isSlow}
                    label="Generate Access Passcode"
                    loadingLabel="Generating..."
                    className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs"
                  />
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
