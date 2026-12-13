import React, { useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, QrCode, Search } from 'lucide-react';
import { api } from '../../services/api';
import { useCreateForm, emitAppToast } from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface ClinicalDocumentQrBadgeProps {
  qrPayload: string;
  documentReference: string;
  verificationCode: string;
  size?: number;
}

export const ClinicalDocumentQrBadge: React.FC<ClinicalDocumentQrBadgeProps> = ({
  qrPayload,
  documentReference,
  verificationCode,
  size = 88,
}) => {
  const modules = useMemo(() => {
    try {
      const qr = QRCode.create(qrPayload || `${documentReference}:${verificationCode}`, {
        errorCorrectionLevel: 'M',
      });
      const count = qr.modules.size;
      const rects: Array<{ x: number; y: number }> = [];
      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (qr.modules.get(r, c)) {
            rects.push({ x: c, y: r });
          }
        }
      }
      return { count, rects };
    } catch {
      return null;
    }
  }, [qrPayload, documentReference, verificationCode]);

  if (!modules) return null;

  return (
    <div className="inline-flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-2.5">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${modules.count} ${modules.count}`}
        className="shrink-0 bg-white"
        aria-label={`QR verification code for ${documentReference}`}
      >
        <rect width={modules.count} height={modules.count} fill="#ffffff" />
        {modules.rects.map((pt, idx) => (
          <rect key={idx} x={pt.x} y={pt.y} width={1} height={1} fill="#0f172a" />
        ))}
      </svg>
      <div className="min-w-0 text-xs">
        <p className="font-semibold uppercase tracking-wide text-emerald-800">Verified QR</p>
        <p className="mt-0.5 font-mono font-semibold text-slate-900">{documentReference}</p>
        <p className="mt-0.5 font-mono text-slate-600">Code: {verificationCode}</p>
        <p className="mt-1 text-[11px] text-slate-500">Scan or verify in Partner Portal</p>
      </div>
    </div>
  );
};

export const PartnerDocumentQrVerifierCard: React.FC = () => {
  const [inputCode, setInputCode] = useState('');
  const [result, setResult] = useState<any>(null);
  const qrFormHook = useCreateForm<'code'>();

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = qrFormHook.validateFields([
      {
        field: 'code',
        value: inputCode,
        required: true,
        requiredMessage: 'Please enter a QR payload, document reference, or verification code',
      },
    ]);
    if (!ok) return;

    setResult(null);
    await qrFormHook.runSubmit(async () => {
      const trimmed = inputCode.trim();
      const payload = trimmed.startsWith('AFYA:DOC:')
        ? { qr_payload: trimmed }
        : trimmed.startsWith('DOC-')
          ? { document_reference: trimmed }
          : { verification_code: trimmed };
      const res = await api.verifyClinicalDocumentQr(payload);
      setResult(res);
      emitAppToast('Clinical document authenticity verified.', 'success');
    });
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <QrCode className="h-5 w-5 text-emerald-700" />
          <div>
            <h4 className="text-sm font-semibold text-slate-900">Clinical Document QR &amp; Authenticity Verifier</h4>
            <p className="text-xs text-slate-500">
              Enter a scanned QR payload, document reference (DOC-RX-...), or verification code (AFYA-DOC-...)
            </p>
          </div>
        </div>
      </div>

      <form ref={qrFormHook.formRef} onSubmit={handleVerify} noValidate className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-start">
        <div className="flex-1">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              name="code"
              type="text"
              value={inputCode}
              onChange={(e) => {
                setInputCode(e.target.value);
                qrFormHook.clearFieldError('code');
              }}
              placeholder="e.g. DOC-RX-2026-0101 or AFYA-DOC-XXXXXX or AFYA:DOC:..."
              className={getInputErrorClass(
                qrFormHook.fieldErrors.code,
                'w-full rounded-lg border py-2 pl-9 pr-3 text-sm text-slate-900 focus:outline-none',
                'border-slate-300 bg-slate-50 focus:border-emerald-600 focus:bg-white'
              )}
            />
          </div>
          <FormFieldError message={qrFormHook.fieldErrors.code} />
        </div>
        <FormSubmitButton
          isSubmitting={qrFormHook.isSubmitting}
          isSlow={qrFormHook.isSlow}
          label="Verify Authenticity"
          loadingLabel="Verifying..."
          icon={<CheckCircle2 className="h-4 w-4" />}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
        />
      </form>

      <FormBannerError message={qrFormHook.fieldErrors.form} className="mt-3" />

      {result?.verified && result.document_summary && (
        <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
              Authentic AfyaConnect Document (v{result.document_summary.version})
            </span>
            <span className="font-mono text-slate-700">
              {result.document_summary.document_reference} · {result.document_summary.verification_code}
            </span>
          </div>
          {result.superseded && (
            <p className="mt-1.5 rounded bg-amber-100 px-2 py-1 font-semibold text-amber-900">
              Note: A newer amended version of this document exists.
            </p>
          )}
          <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            <p><span className="text-slate-500">Issuing Practitioner:</span> {result.document_summary.practitioner_name} ({result.document_summary.practitioner_reg_number})</p>
            <p><span className="text-slate-500">Issuing Facility:</span> {result.document_summary.facility_name}</p>
            <p><span className="text-slate-500">Patient:</span> {result.document_summary.patient_name}</p>
            <p><span className="text-slate-500">Status:</span> {result.document_summary.status}</p>
          </div>
        </div>
      )}
    </div>
  );
};
