import React, { useState } from 'react';
import {
  X,
  Download,
  FileText,
  History,
  ShieldCheck,
  AlertTriangle,
  Building2,
  UserCheck,
  Lock,
} from 'lucide-react';
import { ClinicalDocumentQrBadge } from './ClinicalDocumentQrBadge';

interface ClinicalDocumentViewModalProps {
  doc: any;
  initialTab?: 'document' | 'history';
  onClose: () => void;
  onDownloadPdf?: (doc: any) => void;
}

export const ClinicalDocumentViewModal: React.FC<ClinicalDocumentViewModalProps> = ({
  doc,
  initialTab = 'document',
  onClose,
  onDownloadPdf,
}) => {
  const [tab, setTab] = useState<'document' | 'history'>(initialTab);

  if (!doc) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="flex w-full flex-col rounded-xl border border-slate-200 bg-white shadow-xl max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-4xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="font-mono font-semibold text-emerald-800">{doc.document_reference}</span>
              <span>·</span>
              <span>v{doc.version || 1}</span>
              <span>·</span>
              <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                <Lock className="h-3.5 w-3.5 text-slate-500" /> Read-only Official Clinical Document
              </span>
            </div>
            <h3 className="mt-1 text-lg font-bold text-slate-900">{doc.title}</h3>
            <p className="mt-0.5 text-xs text-slate-600">
              {doc.practitioner_name} ({doc.practitioner_reg_number}) · {doc.facility_name} · Consultation {doc.appointment_number || doc.consultation_id} ({doc.consultation_date})
            </p>
          </div>
          <div className="flex items-center gap-2">
            {doc.signed_download_url && (
              <button
                type="button"
                onClick={() => (onDownloadPdf ? onDownloadPdf(doc) : window.open(doc.signed_download_url, '_self'))}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <Download className="h-4 w-4" /> Download PDF
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close document viewer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Sub-navigation */}
        <div className="flex border-b border-slate-200 bg-white px-5">
          <button
            type="button"
            onClick={() => setTab('document')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
              tab === 'document' ? 'border-emerald-700 text-emerald-800' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileText className="h-4 w-4" /> Clinical Document Details
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
              tab === 'history' ? 'border-emerald-700 text-emerald-800' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <History className="h-4 w-4" /> Document History & Audit Trail
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {tab === 'document' ? (
            <>
              {/* Amendment Banner */}
              {doc.amended_from_document_id && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                  <span className="font-semibold">Amended Document (v{doc.version}):</span>{' '}
                  {doc.amendment_reason || 'Clinician issued an updated version. Original preserved in Document History.'}
                </div>
              )}

              {/* Metadata Summary */}
              <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Patient</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{doc.patient_name}</p>
                  <p className="text-xs text-slate-600">Phone: {doc.patient_phone || 'On record'} · Date Issued: {new Date(doc.issued_at).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Current Lifecycle Status</p>
                  <p className="mt-1 text-sm font-semibold text-emerald-800">{doc.status}</p>
                  <p className="text-xs text-slate-600">Results Status: {doc.results_status}</p>
                </div>
              </div>

              {/* Medication Prescription Details */}
              {doc.document_type === 'medication_prescription' && doc.prescription && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-slate-900">Prescribed Medications</h4>
                    <span className="text-xs text-slate-500">{doc.prescription.medications.length} item(s)</span>
                  </div>
                  <p className="text-xs text-slate-700">
                    <span className="font-semibold">Clinical Indication:</span> {doc.prescription.diagnosis_indication}
                  </p>
                  {doc.prescription.general_instructions && (
                    <p className="text-xs text-slate-700">
                      <span className="font-semibold">General Instructions:</span> {doc.prescription.general_instructions}
                    </p>
                  )}
                  <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {doc.prescription.medications.map((m: any, i: number) => (
                      <div key={i} className="p-3 text-xs">
                        <p className="font-semibold text-slate-900">
                          {i + 1}. {m.medicine_name} ({m.strength}) — Dosage: {m.dosage}
                        </p>
                        <p className="mt-1 text-slate-600">
                          Route: {m.route} · Frequency: {m.frequency} · Duration: {m.duration} · Quantity: {m.quantity}
                        </p>
                        {(m.refill_instructions || m.clinical_instructions || m.additional_instructions) && (
                          <p className="mt-1 text-slate-600">
                            {[m.refill_instructions && `Refills: ${m.refill_instructions}`, m.clinical_instructions, m.additional_instructions]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                  {doc.prescription.practitioner_notes && (
                    <p className="text-xs text-slate-600">
                      <span className="font-semibold">Practitioner Notes:</span> {doc.prescription.practitioner_notes}
                    </p>
                  )}
                </div>
              )}

              {/* Laboratory or Imaging Request Details */}
              {(doc.document_type === 'laboratory_request' || doc.document_type === 'imaging_request') && doc.lab_request && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-slate-900">
                      {doc.document_type === 'imaging_request' ? 'Requested Imaging / Diagnostic Studies' : 'Requested Laboratory Investigations'}
                    </h4>
                    <span className={`text-xs font-semibold ${doc.lab_request.priority === 'Urgent' ? 'text-red-700' : 'text-slate-600'}`}>
                      Priority: {doc.lab_request.priority}
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {doc.lab_request.investigations.map((inv: any, idx: number) => (
                      <div key={idx} className="p-3 text-xs">
                        <p className="font-semibold text-slate-900">
                          {idx + 1}. {inv.test_name}
                          {inv.specimen_or_modality ? ` (${inv.specimen_or_modality})` : ''}
                        </p>
                        {inv.notes && <p className="mt-0.5 text-slate-600">{inv.notes}</p>}
                      </div>
                    ))}
                  </div>
                  <div className="space-y-1.5 text-xs text-slate-700">
                    <p><span className="font-semibold">Clinical Indication:</span> {doc.lab_request.clinical_indication}</p>
                    {doc.lab_request.relevant_clinical_notes && (
                      <p><span className="font-semibold">Relevant Clinical Notes:</span> {doc.lab_request.relevant_clinical_notes}</p>
                    )}
                    {doc.lab_request.additional_instructions && (
                      <p><span className="font-semibold">Additional Instructions:</span> {doc.lab_request.additional_instructions}</p>
                    )}
                  </div>
                </div>
              )}

              {/* Specialist Referral Details */}
              {(doc.document_type === 'specialist_referral' || doc.document_type === 'other_clinical_referral') && doc.referral && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-700">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-slate-900">Specialist Referral Summary</h4>
                    <span className={`font-semibold ${doc.referral.priority === 'Urgent' ? 'text-red-700' : 'text-slate-600'}`}>
                      Priority: {doc.referral.priority}
                    </span>
                  </div>
                  <p><span className="font-semibold">Specialty Required:</span> {doc.referral.specialty_required}</p>
                  {doc.referral.preferred_facility_or_specialist && (
                    <p><span className="font-semibold">Preferred Facility / Specialist:</span> {doc.referral.preferred_facility_or_specialist}</p>
                  )}
                  {doc.referral.working_diagnosis && (
                    <p><span className="font-semibold">Working Diagnosis:</span> {doc.referral.working_diagnosis}</p>
                  )}
                  <p><span className="font-semibold">Reason for Referral:</span> {doc.referral.reason_for_referral}</p>
                  <p><span className="font-semibold">Relevant Clinical History:</span> {doc.referral.relevant_clinical_history}</p>
                  <p><span className="font-semibold">Requested Assessment / Intervention:</span> {doc.referral.requested_assessment_or_intervention}</p>
                  {doc.referral.attachments && doc.referral.attachments.length > 0 && (
                    <div className="pt-1">
                      <p className="font-semibold text-slate-900">Attached Referral Files:</p>
                      <div className="mt-1.5 flex flex-wrap gap-2">
                        {doc.referral.attachments.map((att: any) => (
                          <a
                            key={att.id}
                            href={att.signed_download_url}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-medium text-emerald-800 hover:bg-emerald-50"
                          >
                            <Download className="h-3.5 w-3.5" /> {att.file_name}
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Electronic Signature & Embedded QR */}
              <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center">
                <div className="space-y-1 text-xs text-slate-700">
                  <p className="inline-flex items-center gap-1.5 font-semibold text-emerald-900">
                    <ShieldCheck className="h-4 w-4 text-emerald-700" />
                    Electronic Practitioner Authentication
                  </p>
                  <p className="font-semibold text-slate-900">{doc.practitioner_signature}</p>
                  <p className="text-slate-600">Signed at {new Date(doc.signed_at).toLocaleString()}</p>
                  <p className="text-[11px] text-slate-500">
                    Protected under Kenya Data Protection Act 2019. Amendments may only be made by an authorised practitioner.
                  </p>
                </div>
                <ClinicalDocumentQrBadge
                  qrPayload={doc.qr_payload}
                  documentReference={doc.document_reference}
                  verificationCode={doc.verification_code}
                />
              </div>
            </>
          ) : (
            /* History & Continuity Timeline */
            <div className="space-y-4">
              {/* Practitioner Reviews */}
              {doc.reviews && doc.reviews.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Practitioner Clinical Interpretation & Review</h4>
                  {doc.reviews.map((rev: any) => (
                    <div
                      key={rev.id}
                      className={`rounded-xl border p-4 text-xs ${
                        rev.escalation_triggered
                          ? 'border-red-300 bg-red-50'
                          : 'border-emerald-200 bg-emerald-50/50'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                          {rev.escalation_triggered ? (
                            <AlertTriangle className="h-4 w-4 text-red-600" />
                          ) : (
                            <UserCheck className="h-4 w-4 text-emerald-700" />
                          )}
                          {rev.review_status} · {rev.practitioner_name}
                        </span>
                        <span className="text-slate-600">{new Date(rev.reviewed_at).toLocaleString()}</span>
                      </div>
                      <p className="mt-2 font-medium text-slate-900">{rev.interpretation_guidance}</p>
                      {rev.next_step_guidance && <p className="mt-1 text-slate-700">Next steps: {rev.next_step_guidance}</p>}
                      {rev.escalation_triggered && rev.escalation_reason && (
                        <p className="mt-1.5 font-semibold text-red-800">Urgent Escalation Note: {rev.escalation_reason}</p>
                      )}
                      {rev.follow_up_recommended_date && (
                        <p className="mt-1 font-semibold text-slate-800">Recommended Follow-up Date: {rev.follow_up_recommended_date}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Partner Facility Submissions */}
              {doc.submissions && doc.submissions.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Partner Facility Tracking & Responses</h4>
                  {doc.submissions.map((sub: any) => (
                    <div key={sub.id} className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                          <Building2 className="h-4 w-4 text-slate-500" />
                          {sub.target_facility_name} ({sub.tracking_id})
                        </span>
                        <span className="font-semibold text-emerald-800">{sub.consent_revoked ? 'Consent Revoked / Cancelled' : sub.status}</span>
                      </div>
                      {sub.ticket_status && (
                        <p className="mt-1 text-slate-600">Pharmacy Ticket Status: {sub.ticket_status}{sub.quotation_total_kes ? ` · Quoted KES ${sub.quotation_total_kes.toLocaleString()}` : ''}</p>
                      )}
                      {sub.responses && sub.responses.length > 0 && (
                        <div className="mt-2 space-y-1.5 border-t border-slate-100 pt-2">
                          {sub.responses.map((resp: any) => (
                            <p key={resp.id} className="text-slate-700">
                              <span className="font-semibold">{resp.responder_name}:</span> {resp.message}{' '}
                              <span className="text-slate-400">({new Date(resp.created_at).toLocaleString()})</span>
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Uploaded Results Provenance */}
              {doc.results_uploads && doc.results_uploads.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Uploaded Results & Reports</h4>
                  {doc.results_uploads.map((u: any) => (
                    <div key={u.id} className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">{u.result_document_type} — {u.external_facility_name}</span>
                        <span className="font-semibold text-amber-800">{u.classification_label}</span>
                      </div>
                      <p className="mt-1 text-slate-600">
                        Service Date: {u.service_date} · Workflow Status: {u.status} · Clinically Reviewed: {u.verified_clinically ? 'Yes' : 'Pending Practitioner Review'}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {(u.files || []).map((f: any) => (
                          <a
                            key={f.id}
                            href={f.signed_download_url}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-emerald-800 hover:bg-emerald-50"
                          >
                            <Download className="h-3.5 w-3.5" /> {f.file_name}
                          </a>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Version Amendments */}
              {doc.version_history && doc.version_history.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Document Version Trail</h4>
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                    {doc.version_history.map((vh: any, idx: number) => (
                      <div key={idx} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                        <div>
                          <span className="font-mono font-semibold text-slate-900">v{vh.version} ({vh.document_reference})</span>
                          <span className="ml-2 text-slate-600">{vh.reason || 'Document update'}</span>
                        </div>
                        <span className="text-slate-500">{vh.updated_by_name} · {new Date(vh.timestamp).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Immutable Audit Trail */}
              {doc.access_logs && doc.access_logs.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Access & Continuity Audit Log</h4>
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                    {doc.access_logs.map((log: any) => (
                      <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                        <div className="min-w-0">
                          <span className="font-semibold text-slate-900">{log.action}</span>
                          <span className="ml-2 text-slate-600">{log.details}</span>
                        </div>
                        <span className="shrink-0 text-slate-500">{log.actor_name} · {new Date(log.created_at).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
