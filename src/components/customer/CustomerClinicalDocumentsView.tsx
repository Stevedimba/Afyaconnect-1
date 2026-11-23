import React, { useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Download,
  Send,
  Upload,
  History,
  Archive,
  Search,
  Building2,
  MapPin,
  Phone,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Eye,
  X,
  UserCheck,
  Loader2,
  ShieldCheck,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { api } from '../../services/api';
import { ClinicalDocumentType } from '../../types';
import { ClinicalDocumentViewModal } from '../clinical/ClinicalDocumentViewModal';

interface CustomerClinicalDocumentsViewProps {
  customerId: string;
  customerName?: string;
  onBookFollowUpConsultation?: () => void;
}

type DocTab =
  | 'all'
  | 'prescriptions'
  | 'lab_requests'
  | 'referrals'
  | 'results_reports'
  | 'completed'
  | 'archived';

const TAB_ITEMS: Array<{ id: DocTab; label: string }> = [
  { id: 'all', label: 'All Documents' },
  { id: 'prescriptions', label: 'Prescriptions' },
  { id: 'lab_requests', label: 'Laboratory Requests' },
  { id: 'referrals', label: 'Specialist Referrals' },
  { id: 'results_reports', label: 'Results & Reports' },
  { id: 'completed', label: 'Completed' },
  { id: 'archived', label: 'Archived' },
];

function getDocumentTypeLabel(type: ClinicalDocumentType): string {
  switch (type) {
    case 'medication_prescription':
      return 'Medication Prescription';
    case 'laboratory_request':
      return 'Laboratory Request';
    case 'imaging_request':
      return 'Imaging / Diagnostic Request';
    case 'specialist_referral':
      return 'Specialist Referral';
    default:
      return 'Clinical Referral';
  }
}

export const CustomerClinicalDocumentsView: React.FC<CustomerClinicalDocumentsViewProps> = ({
  customerId,
  customerName,
  onBookFollowUpConsultation,
}) => {
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DocTab>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Active modals
  const [viewingDoc, setViewingDoc] = useState<{ doc: any; initialTab: 'document' | 'history' } | null>(null);
  const [partnerModalDoc, setPartnerModalDoc] = useState<any | null>(null);
  const [offlineModalDoc, setOfflineModalDoc] = useState<any | null>(null);
  const [sendPractitionerModal, setSendPractitionerModal] = useState<{ doc: any; upload: any } | null>(null);

  // Partner directory state
  const [partnerSearch, setPartnerSearch] = useState('');
  const [partnerCounty, setPartnerCounty] = useState('all');
  const [partners, setPartners] = useState<any[]>([]);
  const [partnersLoading, setPartnersLoading] = useState(false);
  const [selectedPartnerId, setSelectedPartnerId] = useState('');
  const [selectedPractitionerId, setSelectedPractitionerId] = useState('');
  const [fulfilmentMode, setFulfilmentMode] = useState<'delivery' | 'collection' | 'in_person' | 'virtual'>('in_person');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [partnerNotes, setPartnerNotes] = useState('');
  const [consentChecked, setConsentChecked] = useState(false);
  const [submittingPartner, setSubmittingPartner] = useState(false);

  // Offline results upload state
  const [resultDocType, setResultDocType] = useState('Laboratory Report');
  const [externalFacilityName, setExternalFacilityName] = useState('');
  const [serviceDate, setServiceDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [externalPractitionerName, setExternalPractitionerName] = useState('');
  const [patientComments, setPatientComments] = useState('');
  const [uploadedFiles, setUploadedFiles] = useState<Array<{ file_name: string; mime_type: string; data_base64: string; size_bytes: number }>>([]);
  const [uploadStepConfirm, setUploadStepConfirm] = useState(false);
  const [submittingUpload, setSubmittingUpload] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Send results to practitioner state
  const [patientQuestion, setPatientQuestion] = useState('');
  const [followUpRequested, setFollowUpRequested] = useState(false);
  const [interpretationRequested, setInterpretationRequested] = useState(true);
  const [notifySmsWhatsapp, setNotifySmsWhatsapp] = useState(true);
  const [submittingToPractitioner, setSubmittingToPractitioner] = useState(false);

  const loadDocuments = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getPatientClinicalDocuments(customerId);
      setDocuments(res.documents || []);
    } catch (err: any) {
      setError(err.message || 'Unable to load your clinical documents.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDocuments();
  }, [customerId]);

  const loadPartnerDirectory = async (docType: ClinicalDocumentType, q: string, county: string) => {
    setPartnersLoading(true);
    try {
      const res = await api.getClinicalPartnerDirectory({
        document_type: docType,
        search: q,
        county: county !== 'all' ? county : undefined,
        customerId,
      });
      setPartners(res.facilities || []);
    } catch (err: any) {
      setError(err.message || 'Unable to search partner facilities.');
    } finally {
      setPartnersLoading(false);
    }
  };

  useEffect(() => {
    if (partnerModalDoc) {
      loadPartnerDirectory(partnerModalDoc.document_type, partnerSearch, partnerCounty);
    }
  }, [partnerModalDoc, partnerSearch, partnerCounty]);

  const filteredDocuments = useMemo(() => {
    return documents
      .filter((doc) => {
        if (activeTab === 'archived') return Boolean(doc.archived_by_patient);
        if (doc.archived_by_patient) return false;

        if (activeTab === 'prescriptions') return doc.document_type === 'medication_prescription';
        if (activeTab === 'lab_requests') return doc.document_type === 'laboratory_request' || doc.document_type === 'imaging_request';
        if (activeTab === 'referrals') return doc.document_type === 'specialist_referral' || doc.document_type === 'other_clinical_referral';
        if (activeTab === 'results_reports') {
          return (doc.results_uploads && doc.results_uploads.length > 0) || doc.results_status !== 'Awaiting Results';
        }
        if (activeTab === 'completed') {
          return doc.status === 'Fulfilled' || doc.results_status === 'Review Completed';
        }
        return true;
      })
      .filter((doc) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          doc.title.toLowerCase().includes(q) ||
          doc.document_reference.toLowerCase().includes(q) ||
          doc.practitioner_name.toLowerCase().includes(q) ||
          doc.facility_name.toLowerCase().includes(q)
        );
      });
  }, [documents, activeTab, searchQuery]);

  const handleViewDoc = async (doc: any, initialTab: 'document' | 'history' = 'document') => {
    setViewingDoc({ doc, initialTab });
    try {
      await api.trackClinicalDocumentEvent(doc.id, 'view', customerId);
      loadDocuments();
    } catch {
      // ignore non-blocking view tracking error
    }
  };

  const handleDownloadPdf = async (doc: any) => {
    try {
      await api.trackClinicalDocumentEvent(doc.id, 'download', customerId);
      if (doc.signed_download_url) {
        const a = document.createElement('a');
        a.href = doc.signed_download_url;
        a.download = doc.pdf_file_name || `${doc.document_reference}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      setFeedback(`Downloaded ${doc.document_reference} PDF.`);
      loadDocuments();
    } catch (err: any) {
      setError(err.message || 'Unable to download PDF.');
    }
  };

  const handleArchiveToggle = async (doc: any) => {
    try {
      await api.trackClinicalDocumentEvent(doc.id, doc.archived_by_patient ? 'unarchive' : 'archive', customerId);
      setFeedback(doc.archived_by_patient ? `Restored ${doc.document_reference} to active list.` : `Archived ${doc.document_reference}.`);
      loadDocuments();
    } catch (err: any) {
      setError(err.message || 'Could not update archive status.');
    }
  };

  const handleOpenPartnerModal = (doc: any) => {
    setPartnerModalDoc(doc);
    setSelectedPartnerId('');
    setSelectedPractitionerId('');
    setFulfilmentMode(doc.document_type === 'medication_prescription' ? 'delivery' : 'in_person');
    setDeliveryAddress('');
    setPartnerNotes('');
    setConsentChecked(false);
    setPartnerSearch('');
  };

  const handleSubmitPartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerModalDoc || !selectedPartnerId || !consentChecked) return;
    setSubmittingPartner(true);
    setError(null);
    try {
      const res = await api.submitClinicalDocumentToPartner(
        partnerModalDoc.id,
        {
          target_facility_id: selectedPartnerId,
          target_practitioner_id: selectedPractitionerId || undefined,
          consent_granted: true,
          fulfilment_mode: fulfilmentMode,
          delivery_address: fulfilmentMode === 'delivery' ? deliveryAddress : undefined,
          patient_notes: partnerNotes || undefined,
        },
        customerId
      );
      setFeedback(
        `Submitted ${partnerModalDoc.document_reference} securely to partner facility (Tracking ID: ${res.submission.tracking_id}).`
      );
      setPartnerModalDoc(null);
      loadDocuments();
    } catch (err: any) {
      setError(err.message || 'Could not submit clinical document to partner facility.');
    } finally {
      setSubmittingPartner(false);
    }
  };

  const handleRevokeConsent = async (submissionId: string) => {
    try {
      await api.revokeClinicalSubmissionConsent(submissionId, customerId);
      setFeedback('Partner facility access consent revoked immediately.');
      loadDocuments();
    } catch (err: any) {
      setError(err.message || 'Could not revoke consent.');
    }
  };

  const handleOpenOfflineModal = (doc: any) => {
    setOfflineModalDoc(doc);
    setResultDocType(
      doc.document_type === 'laboratory_request'
        ? 'Laboratory Report'
        : doc.document_type === 'imaging_request'
          ? 'Diagnostic / Imaging Report'
          : 'Specialist Assessment Report'
    );
    setExternalFacilityName('');
    setServiceDate(new Date().toISOString().split('T')[0]);
    setExternalPractitionerName('');
    setPatientComments('');
    setUploadedFiles([]);
    setUploadStepConfirm(false);
    setUploadError(null);
  };

  const handleResultFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    setUploadError(null);
    const allowedExt = ['.pdf', '.jpg', '.jpeg', '.png'];
    const parsed: Array<{ file_name: string; mime_type: string; data_base64: string; size_bytes: number }> = [];

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      const lower = file.name.toLowerCase();
      if (!allowedExt.some((ext) => lower.endsWith(ext))) {
        setUploadError(`File "${file.name}" is not supported. Only PDF, JPG, JPEG, and PNG files are accepted.`);
        return;
      }
      if (file.size > 15 * 1024 * 1024) {
        setUploadError(`File "${file.name}" exceeds the 15MB size limit.`);
        return;
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error(`Unable to read "${file.name}".`));
        reader.readAsDataURL(file);
      });
      parsed.push({
        file_name: file.name,
        mime_type: file.type || (lower.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'),
        data_base64: dataUrl,
        size_bytes: file.size,
      });
    }
    setUploadedFiles((prev) => [...prev, ...parsed]);
  };

  const handleSubmitOfflineResults = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offlineModalDoc) return;
    if (uploadedFiles.length === 0) {
      setUploadError('Please attach at least one PDF, JPG, JPEG, or PNG result file.');
      return;
    }
    if (!uploadStepConfirm) {
      setUploadStepConfirm(true);
      return;
    }
    setSubmittingUpload(true);
    setUploadError(null);
    try {
      const res = await api.uploadOfflineClinicalResults(
        offlineModalDoc.id,
        {
          result_document_type: resultDocType,
          external_facility_name: externalFacilityName,
          service_date: serviceDate,
          external_practitioner_name: externalPractitionerName || undefined,
          patient_comments: patientComments || undefined,
          confirmed_submission: true,
          files: uploadedFiles.map((f) => ({ file_name: f.file_name, mime_type: f.mime_type, data_base64: f.data_base64 })),
        },
        customerId
      );
      setOfflineModalDoc(null);
      setFeedback(
        `Results uploaded as PATIENT-SUBMITTED / EXTERNAL FACILITY DOCUMENT. Now click "Send Results to My Practitioner" to alert ${offlineModalDoc.practitioner_name}.`
      );
      await loadDocuments();
      // Immediately offer to send results directly to the prescribing/referring practitioner
      setSendPractitionerModal({ doc: offlineModalDoc, upload: res.upload });
      setPatientQuestion('');
      setFollowUpRequested(false);
      setInterpretationRequested(true);
    } catch (err: any) {
      setUploadError(err.message || 'Upload failed. Verify your file is a valid PDF, JPG, or PNG.');
    } finally {
      setSubmittingUpload(false);
    }
  };

  const handleSendToPractitioner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sendPractitionerModal) return;
    setSubmittingToPractitioner(true);
    setError(null);
    try {
      const res = await api.sendResultsToPractitioner(
        sendPractitionerModal.upload.id,
        {
          patient_question: patientQuestion || undefined,
          follow_up_requested: followUpRequested,
          interpretation_requested: interpretationRequested,
          notify_sms_whatsapp: notifySmsWhatsapp,
        },
        customerId
      );
      setFeedback(`${res.status_display} — ${sendPractitionerModal.doc.practitioner_name} has been notified.`);
      setSendPractitionerModal(null);
      loadDocuments();
    } catch (err: any) {
      setError(err.message || 'Could not send results to your practitioner.');
    } finally {
      setSubmittingToPractitioner(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900">My Clinical Documents</h2>
          <p className="mt-1 text-sm text-slate-600">
            View & download official prescriptions, lab requests, and specialist referrals, submit them to AfyaConnect partner facilities, or upload external results back to your practitioner.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadDocuments}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {feedback && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <span>{feedback}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="text-xs font-semibold text-emerald-800 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError(null)} className="text-xs font-semibold text-red-800 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Search & 7 Category Tabs */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by medication, lab test, specialist, practitioner, facility, or document ref..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
          {TAB_ITEMS.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-emerald-700 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Document Cards */}
      {loading ? (
        <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-emerald-700" /> Loading your clinical documents...
        </div>
      ) : filteredDocuments.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <FileText className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-900">No clinical documents in this view</p>
          <p className="mt-1 text-xs text-slate-500">
            Prescriptions, laboratory requests, and specialist referrals issued after a consultation will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredDocuments.map((doc) => {
            const latestUpload = (doc.results_uploads || [])[0];
            const latestReview = (doc.reviews || [])[0];
            const activeSub = (doc.submissions || []).find((s: any) => !s.consent_revoked);

            return (
              <div key={doc.id} className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-emerald-800">{doc.document_reference}</span>
                      <span>·</span>
                      <span>{getDocumentTypeLabel(doc.document_type)}</span>
                      <span>·</span>
                      <span className="tabular-nums">Issued {new Date(doc.issued_at).toLocaleDateString()}</span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900">{doc.title}</h3>
                    <p className="text-xs text-slate-600">
                      {doc.practitioner_name} ({doc.practitioner_reg_number}) · {doc.facility_name} · Consultation Date: {doc.consultation_date}
                    </p>
                  </div>

                  {/* Clear Status Display */}
                  <div className="shrink-0 space-y-1 text-left sm:text-right">
                    <p className="text-xs font-semibold text-emerald-800">Document: {doc.status}</p>
                    <p className="text-xs font-medium text-slate-700">
                      Results:{' '}
                      {doc.results_status === 'Awaiting Practitioner Review'
                        ? 'RESULTS SUBMITTED – AWAITING PRACTITIONER REVIEW'
                        : doc.results_status}
                    </p>
                  </div>
                </div>

                {/* Partner Submission Progress Banner */}
                {activeSub && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                    <div className="space-y-0.5">
                      <p className="font-semibold text-slate-900">
                        Partner Facility: {activeSub.target_facility_name} · Tracking {activeSub.tracking_id}
                      </p>
                      <p className="text-slate-600">
                        Partner Status: {activeSub.status}
                        {activeSub.ticket_status ? ` (${activeSub.ticket_status})` : ''}
                        {activeSub.quotation_total_kes ? ` · Quoted KES ${activeSub.quotation_total_kes.toLocaleString()}` : ''}
                      </p>
                    </div>
                    {activeSub.status !== 'Fulfilled' && (
                      <button
                        type="button"
                        onClick={() => handleRevokeConsent(activeSub.id)}
                        className="shrink-0 text-xs font-semibold text-red-700 hover:underline"
                      >
                        Revoke Consent
                      </button>
                    )}
                  </div>
                )}

                {/* Uploaded External Results Classification & Practitioner Alert */}
                {latestUpload && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs">
                    <div>
                      <p className="font-bold text-amber-950">{latestUpload.classification_label}</p>
                      <p className="text-amber-900">
                        {latestUpload.result_document_type} from {latestUpload.external_facility_name} ({latestUpload.service_date}) ·{' '}
                        {latestUpload.verified_clinically ? 'Clinically Reviewed' : 'Not yet clinically verified'}
                      </p>
                    </div>
                    {!latestUpload.sent_to_practitioner && (
                      <button
                        type="button"
                        onClick={() => {
                          setSendPractitionerModal({ doc, upload: latestUpload });
                          setPatientQuestion('');
                          setFollowUpRequested(false);
                          setInterpretationRequested(true);
                        }}
                        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                      >
                        <Send className="h-3.5 w-3.5" /> Send Results to My Practitioner
                      </button>
                    )}
                  </div>
                )}

                {/* Practitioner Review Feedback / Escalation Alert */}
                {latestReview && (
                  <div
                    className={`mt-3 rounded-lg border px-3.5 py-2.5 text-xs ${
                      latestReview.escalation_triggered
                        ? 'border-red-300 bg-red-50 text-red-950'
                        : 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-bold">
                        {latestReview.escalation_triggered ? (
                          <AlertTriangle className="h-4 w-4 text-red-600" />
                        ) : (
                          <UserCheck className="h-4 w-4 text-emerald-700" />
                        )}
                        {latestReview.escalation_triggered
                          ? 'URGENT CLINICAL FOLLOW-UP RECOMMENDED'
                          : `Practitioner Feedback (${latestReview.review_status})`}
                      </span>
                      {latestReview.follow_up_required_before_advice && onBookFollowUpConsultation && (
                        <button
                          type="button"
                          onClick={onBookFollowUpConsultation}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
                        >
                          Book Follow-Up Consultation <ExternalLink className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    <p className="mt-1 font-medium">{latestReview.interpretation_guidance}</p>
                    {latestReview.next_step_guidance && (
                      <p className="mt-0.5 opacity-90">Next Steps: {latestReview.next_step_guidance}</p>
                    )}
                  </div>
                )}

                {/* Primary Patient Actions */}
                <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => handleViewDoc(doc, 'document')}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <Eye className="h-3.5 w-3.5" /> View Document
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDownloadPdf(doc)}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" /> Download PDF
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenPartnerModal(doc)}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    <Building2 className="h-3.5 w-3.5" /> Send to AfyaConnect Partner Facility
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenOfflineModal(doc)}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-700 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                  >
                    <Upload className="h-3.5 w-3.5" /> Get Service Outside AfyaConnect / Upload Results
                  </button>

                  {latestUpload && !latestUpload.sent_to_practitioner && (
                    <button
                      type="button"
                      onClick={() => {
                        setSendPractitionerModal({ doc, upload: latestUpload });
                        setPatientQuestion('');
                        setFollowUpRequested(false);
                        setInterpretationRequested(true);
                      }}
                      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <Send className="h-3.5 w-3.5" /> Send Results to My Practitioner
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleViewDoc(doc, 'history')}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <History className="h-3.5 w-3.5" /> Document History
                  </button>

                  <button
                    type="button"
                    onClick={() => handleArchiveToggle(doc)}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    <Archive className="h-3.5 w-3.5" /> {doc.archived_by_patient ? 'Restore' : 'Archive'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Viewer / History Modal */}
      {viewingDoc && (
        <ClinicalDocumentViewModal
          doc={viewingDoc.doc}
          initialTab={viewingDoc.initialTab}
          onClose={() => setViewingDoc(null)}
          onDownloadPdf={handleDownloadPdf}
        />
      )}

      {/* Partner Facility Directory & Consent Modal */}
      {partnerModalDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-6">
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Send to AfyaConnect Partner Facility</h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Eligible partners for {getDocumentTypeLabel(partnerModalDoc.document_type)} · {partnerModalDoc.document_reference}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPartnerModalDoc(null)}
                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitPartner} className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div className="relative sm:col-span-2">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={partnerSearch}
                    onChange={(e) => setPartnerSearch(e.target.value)}
                    placeholder="Search facility name, service, specialist, or location..."
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <select
                  value={partnerCounty}
                  onChange={(e) => setPartnerCounty(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                >
                  <option value="all">All Counties</option>
                  <option value="Nairobi">Nairobi</option>
                  <option value="Mombasa">Mombasa</option>
                  <option value="Kisumu">Kisumu</option>
                  <option value="Kiambu">Kiambu</option>
                  <option value="Nakuru">Nakuru</option>
                </select>
              </div>

              {partnersLoading ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-emerald-700" />
                  Searching eligible partner facilities...
                </div>
              ) : partners.length === 0 ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-600">
                  No matching registered facilities found for this search. You can always use "Get Service Outside AfyaConnect" with any provider of your choice.
                </div>
              ) : (
                <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                  {partners.map((fac) => {
                    const selected = selectedPartnerId === fac.id;
                    return (
                      <div
                        key={fac.id}
                        onClick={() => {
                          setSelectedPartnerId(fac.id);
                          setSelectedPractitionerId('');
                        }}
                        className={`cursor-pointer rounded-xl border p-3.5 transition-colors ${
                          selected ? 'border-emerald-700 bg-emerald-50/70' : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-slate-900">{fac.name}</p>
                            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                              <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {fac.county} · {fac.address}</span>
                              <span className="inline-flex items-center gap-1"><Phone className="h-3.5 w-3.5" /> {fac.phone}</span>
                              <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {fac.operating_hours}</span>
                            </p>
                          </div>
                          <span className="text-xs font-semibold capitalize text-emerald-800">{fac.partner_category.replace('_', ' ')}</span>
                        </div>
                        {fac.services && fac.services.length > 0 && (
                          <p className="mt-2 text-xs text-slate-600">
                            Services: {fac.services.slice(0, 4).map((s: any) => s.name).join(', ')}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {selectedPartnerId && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">Preferred Service Mode</label>
                      <select
                        value={fulfilmentMode}
                        onChange={(e) => setFulfilmentMode(e.target.value as any)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        {partnerModalDoc.document_type === 'medication_prescription' ? (
                          <>
                            <option value="delivery">Delivery to Address</option>
                            <option value="collection">In-Pharmacy Collection</option>
                          </>
                        ) : (
                          <>
                            <option value="in_person">In-Person Facility Visit</option>
                            <option value="virtual">Virtual / Telehealth Review</option>
                          </>
                        )}
                      </select>
                    </div>
                    {fulfilmentMode === 'delivery' && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">Delivery Address</label>
                        <input
                          type="text"
                          value={deliveryAddress}
                          onChange={(e) => setDeliveryAddress(e.target.value)}
                          placeholder="Estate, street, building..."
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        />
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Optional Message to Partner Facility</label>
                    <textarea
                      rows={2}
                      value={partnerNotes}
                      onChange={(e) => setPartnerNotes(e.target.value)}
                      placeholder="Any preferred time or instructions..."
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>

                  <label className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-white p-3 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={consentChecked}
                      onChange={(e) => setConsentChecked(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                    />
                    <span>
                      <strong>Explicit Patient Consent (Kenya DPA 2019):</strong> I consent to securely share only this{' '}
                      {getDocumentTypeLabel(partnerModalDoc.document_type)} ({partnerModalDoc.document_reference}) with the selected partner facility. Unrelated consultation notes remain private, and I may revoke consent prior to fulfilment. Sending does not automatically confirm an appointment until the facility responds.
                    </span>
                  </label>
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setPartnerModalDoc(null)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!selectedPartnerId || !consentChecked || submittingPartner}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {submittingPartner ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  Submit Document to Partner Facility
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* GET SERVICE OUTSIDE AFYACONNECT & Upload Offline Results Modal */}
      {offlineModalDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-6">
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Get Service Outside AfyaConnect & Upload Results</h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Linked Document: {offlineModalDoc.document_reference} · Original Practitioner: {offlineModalDoc.practitioner_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOfflineModalDoc(null)}
                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitOfflineResults} className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Step 1: Download & Use Any External Provider */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                <div className="max-w-md space-y-0.5">
                  <p className="font-bold text-slate-900">1. Visiting an offline or non-partner provider?</p>
                  <p className="text-slate-600">
                    Download your signed PDF to carry to any lab, pharmacy, hospital, or specialist. Once you receive your report, upload the files below.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDownloadPdf(offlineModalDoc)}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-800 hover:bg-slate-100"
                >
                  <Download className="h-3.5 w-3.5" /> Download PDF First
                </button>
              </div>

              {uploadError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">
                  {uploadError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Document / Result Type *</label>
                  <select
                    value={resultDocType}
                    onChange={(e) => setResultDocType(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="Laboratory Report">Laboratory Report</option>
                    <option value="Diagnostic / Imaging Report">Diagnostic / Imaging Report</option>
                    <option value="Specialist Assessment">Specialist Assessment</option>
                    <option value="Discharge / Clinical Feedback">Discharge / Clinical Feedback</option>
                    <option value="Other Clinical Result">Other Clinical Result</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Date of Investigation / Service *</label>
                  <input
                    type="date"
                    required
                    value={serviceDate}
                    onChange={(e) => setServiceDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">External Facility / Provider Name *</label>
                  <input
                    type="text"
                    required
                    value={externalFacilityName}
                    onChange={(e) => setExternalFacilityName(e.target.value)}
                    placeholder="e.g. Lancet Kenya / Nairobi Hospital"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">External Practitioner Name (Optional)</label>
                  <input
                    type="text"
                    value={externalPractitionerName}
                    onChange={(e) => setExternalPractitionerName(e.target.value)}
                    placeholder="Dr. / Pathologist / Radiologist"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Your Comments / Symptoms Update</label>
                <textarea
                  rows={2}
                  value={patientComments}
                  onChange={(e) => setPatientComments(e.target.value)}
                  placeholder="Share any context from your visit or questions..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Upload Result File(s) — PDF, JPG, JPEG, PNG *</label>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  onChange={handleResultFileChange}
                  className="mt-1 block w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 text-xs text-slate-700"
                />
                {uploadedFiles.length > 0 && (
                  <div className="mt-2 space-y-1.5">
                    {uploadedFiles.map((f, idx) => (
                      <div key={idx} className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs">
                        <span className="truncate font-medium text-slate-800">
                          {f.file_name} ({Math.max(1, Math.round(f.size_bytes / 1024))} KB)
                        </span>
                        <button
                          type="button"
                          onClick={() => setUploadedFiles((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-red-600 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {uploadStepConfirm && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
                  <p className="font-bold">Confirm Submission Before Uploading:</p>
                  <p className="mt-1">
                    Document Type: {resultDocType} · External Facility: {externalFacilityName} · Service Date: {serviceDate} · Files:{' '}
                    {uploadedFiles.length}
                  </p>
                  <p className="mt-1">
                    Notice: Uploaded external records are labeled <strong>PATIENT-SUBMITTED / EXTERNAL FACILITY DOCUMENT</strong> until reviewed by {offlineModalDoc.practitioner_name}.
                  </p>
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setOfflineModalDoc(null)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingUpload || uploadedFiles.length === 0 || !externalFacilityName.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {submittingUpload ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  {uploadStepConfirm ? 'Confirm & Save External Results' : 'Review & Upload Results'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SEND RESULTS TO MY PRACTITIONER Modal */}
      {sendPractitionerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-6">
          <div className="w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Send Results to My Practitioner</h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Original Practitioner: {sendPractitionerModal.doc.practitioner_name} ({sendPractitionerModal.doc.facility_name})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSendPractitionerModal(null)}
                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSendToPractitioner} className="space-y-4 p-5 text-xs">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="font-semibold text-slate-900">
                  Linked Consultation: {sendPractitionerModal.doc.appointment_number || sendPractitionerModal.doc.consultation_id}
                </p>
                <p className="mt-0.5 text-slate-600">
                  Document: {sendPractitionerModal.doc.document_reference} · Uploaded Report: {sendPractitionerModal.upload.result_document_type} ({sendPractitionerModal.upload.external_facility_name})
                </p>
              </div>

              <div>
                <label className="block font-semibold text-slate-700">Message or Question for {sendPractitionerModal.doc.practitioner_name}</label>
                <textarea
                  rows={3}
                  value={patientQuestion}
                  onChange={(e) => setPatientQuestion(e.target.value)}
                  placeholder="Ask your practitioner to help interpret these results or advise on next steps..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={interpretationRequested}
                    onChange={(e) => setInterpretationRequested(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-emerald-700"
                  />
                  Request clinical interpretation & guidance on results
                </label>
                <label className="flex items-center gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={followUpRequested}
                    onChange={(e) => setFollowUpRequested(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-emerald-700"
                  />
                  Request a follow-up consultation
                </label>
                <label className="flex items-center gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={notifySmsWhatsapp}
                    onChange={(e) => setNotifySmsWhatsapp(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-emerald-700"
                  />
                  Send SMS/WhatsApp notification alert to practitioner (when enabled)
                </label>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setSendPractitionerModal(null)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Later
                </button>
                <button
                  type="submit"
                  disabled={submittingToPractitioner}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {submittingToPractitioner ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                  Send Results to My Practitioner
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
