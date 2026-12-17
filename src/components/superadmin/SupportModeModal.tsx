import React, { useState } from 'react';
import {
  ShieldAlert,
  AlertTriangle,
  Clock,
  Lock,
  X,
  Building2,
  FileText,
  KeyRound,
} from 'lucide-react';
import { PharmacyTenant, SupportModeSession } from '../../types';
import { api } from '../../services/api';
import { emitAppToast, useCreateForm } from '../../hooks/useCreateForm';
import { FormBannerError, FormFieldError, FormSubmitButton, getInputErrorClass } from '../common/FormError';

interface SupportModeModalProps {
  tenant?: PharmacyTenant | null;
  allPharmacies: PharmacyTenant[];
  onClose: () => void;
  onSessionStarted: (session: SupportModeSession) => void;
}

export const SupportModeModal: React.FC<SupportModeModalProps> = ({
  tenant,
  allPharmacies,
  onClose,
  onSessionStarted,
}) => {
  const [selectedTenantId, setSelectedTenantId] = useState<string>(tenant?.id || allPharmacies[0]?.id || '');
  const [reason, setReason] = useState('');
  const [ticketReference, setTicketReference] = useState('HD-2026-');
  const [durationMinutes, setDurationMinutes] = useState<number>(30);
  const [acknowledged, setAcknowledged] = useState(false);

  const supportForm = useCreateForm<'selectedTenantId' | 'ticketReference' | 'reason' | 'acknowledged'>();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = supportForm.validateFields([
      { field: 'selectedTenantId', value: selectedTenantId, required: true },
      {
        field: 'ticketReference',
        value: ticketReference,
        required: true,
        custom: (val) =>
          String(val || '').trim().length >= 5
            ? null
            : 'A valid customer support ticket or change request reference is required.',
      },
      {
        field: 'reason',
        value: reason,
        required: true,
        custom: (val) =>
          String(val || '').trim().length >= 10
            ? null
            : 'Please provide a rigorous operational justification (minimum 10 characters).',
      },
      {
        field: 'acknowledged',
        value: acknowledged ? 'yes' : '',
        required: true,
        requiredMessage: 'You must acknowledge that all actions performed during Support Mode are immutably audited.',
      },
    ]);
    if (!ok) return;

    await supportForm.runSubmit(async () => {
      const res = await api.startSupportMode({
        target_tenant_id: selectedTenantId,
        reason: reason.trim(),
        ticket_reference: ticketReference.trim(),
        duration_minutes: durationMinutes,
      });
      emitAppToast('Audited Support Mode session activated.', 'success');
      supportForm.resetFormState();
      onSessionStarted(res.session);
      onClose();
    });
  };

  const selectedTenant = allPharmacies.find((p) => p.id === selectedTenantId) || tenant;

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full border border-slate-200 animate-in fade-in zoom-in-95 duration-150 max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        <form ref={supportForm.formRef} onSubmit={handleSubmit} noValidate>
          {/* Header */}
          <div className="px-6 py-4 bg-amber-500 text-slate-950 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="w-5 h-5 text-slate-950" />
              <div>
                <h3 className="text-sm font-bold tracking-tight">
                  Controlled SuperAdmin Support Mode
                </h3>
                <p className="text-[11px] font-medium text-amber-950">
                  Zero-Tolerance for Silent Impersonation (ODPC Rule 22 Compliance)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-amber-950 hover:text-black p-1 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 space-y-4 text-xs">
            <FormBannerError message={supportForm.fieldErrors.form} />

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
                <span>Audited Administrative Intervention</span>
              </div>
              <p className="text-[11px] leading-relaxed">
                Platform SuperAdmins must never silently impersonate tenant users. Entering Support Mode creates a high-priority, time-bounded session logged directly in the national tamper-evident audit ledger.
              </p>
            </div>

            {/* Target Tenant Selector */}
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Target Pharmacy Tenant *
              </label>
              <select
                name="selectedTenantId"
                value={selectedTenantId}
                onChange={(e) => {
                  supportForm.clearFieldError('selectedTenantId');
                  setSelectedTenantId(e.target.value);
                }}
                className={getInputErrorClass(
                  supportForm.fieldErrors.selectedTenantId,
                  'w-full px-3 py-2 border rounded-lg font-medium text-slate-900 focus:outline-none focus:ring-2',
                  'border-slate-300 bg-white focus:ring-slate-900'
                )}
              >
                {allPharmacies.map((pharmacy) => (
                  <option key={pharmacy.id} value={pharmacy.id}>
                    {pharmacy.name} ({pharmacy.pharmacy_code} · {pharmacy.county})
                  </option>
                ))}
              </select>
              <FormFieldError message={supportForm.fieldErrors.selectedTenantId} />
            </div>

            {/* Support Ticket Reference */}
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Authorized Support Ticket / CR Reference *
              </label>
              <input
                name="ticketReference"
                type="text"
                value={ticketReference}
                onChange={(e) => {
                  supportForm.clearFieldError('ticketReference');
                  setTicketReference(e.target.value);
                }}
                placeholder="e.g. HD-2026-8812 or CR-AFYA-09"
                className={getInputErrorClass(
                  supportForm.fieldErrors.ticketReference,
                  'w-full px-3 py-2 border rounded-lg font-mono text-slate-900 focus:outline-none focus:ring-2',
                  'border-slate-300 bg-white focus:ring-slate-900'
                )}
              />
              <FormFieldError message={supportForm.fieldErrors.ticketReference} />
            </div>

            {/* Reason / Justification */}
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Clinical / Technical Justification *
              </label>
              <textarea
                name="reason"
                rows={3}
                value={reason}
                onChange={(e) => {
                  supportForm.clearFieldError('reason');
                  setReason(e.target.value);
                }}
                placeholder="Specify precise issue (e.g. Investigating RP Digital voice webhook delivery latency for chronic refill outreach)..."
                className={getInputErrorClass(
                  supportForm.fieldErrors.reason,
                  'w-full px-3 py-2 border rounded-lg text-slate-900 focus:outline-none focus:ring-2 font-sans',
                  'border-slate-300 bg-white focus:ring-slate-900'
                )}
              />
              <FormFieldError message={supportForm.fieldErrors.reason} />
            </div>

            {/* Time limit */}
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Authorized Session Duration *
              </label>
              <div className="grid grid-cols-4 gap-2">
                {[15, 30, 60, 120].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setDurationMinutes(mins)}
                    className={`py-2 px-1 text-center font-semibold rounded-lg border transition-all cursor-pointer ${
                      durationMinutes === mins
                        ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {mins >= 60 ? `${mins / 60} hour` : `${mins} mins`}
                  </button>
                ))}
              </div>
              <span className="text-[10px] text-slate-400 mt-1 block">
                Session automatically self-terminates upon expiration.
              </span>
            </div>

            {/* Acknowledgment */}
            <div>
              <label className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer ${supportForm.fieldErrors.acknowledged ? 'border-rose-500 bg-rose-50/40' : 'border-slate-200 bg-slate-50/80'}`}>
                <input
                  name="acknowledged"
                  type="checkbox"
                  checked={acknowledged}
                  onChange={(e) => {
                    supportForm.clearFieldError('acknowledged');
                    setAcknowledged(e.target.checked);
                  }}
                  className="mt-0.5 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                />
                <span className="text-[11px] text-slate-700 leading-snug">
                  I attest that this support intervention is lawful, authorized under customer SLA, and will not be used to view patient telemetry without clinical cause.
                </span>
              </label>
              <FormFieldError message={supportForm.fieldErrors.acknowledged} />
            </div>
          </div>

          <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <FormSubmitButton
              isSubmitting={supportForm.isSubmitting}
              isSlow={supportForm.isSlow}
              label="Activate Audited Support Session"
              loadingLabel="Authorizing..."
              className="px-4 py-1.5 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg shadow-2xs"
            />
          </div>
        </form>
      </div>
    </div>
  );
};
