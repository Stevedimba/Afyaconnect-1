import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import {
  useCreateForm,
  sanitizeFriendlyErrorMessage,
  emitAppToast,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface ThreeLayerDocumentViewerModalProps {
  bookingOrReceiptId: string | null;
  onClose: () => void;
  viewerRole?: 'patient' | 'provider' | 'superadmin';
  facilityId?: string;
}

const fmtKes = (val: number | undefined | null) =>
  `KES ${Number(val || 0).toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const ThreeLayerDocumentViewerModal: React.FC<ThreeLayerDocumentViewerModalProps> = ({
  bookingOrReceiptId,
  onClose,
  viewerRole = 'patient',
  facilityId,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [bundle, setBundle] = useState<any>(null);
  const [activeLayer, setActiveLayer] = useState<'receipt' | 'provider_invoice' | 'klinik_invoice'>('receipt');
  const [providerQrUrl, setProviderQrUrl] = useState<string | null>(null);
  const [klinikQrUrl, setKlinikQrUrl] = useState<string | null>(null);

  const [manualForm, setManualForm] = useState({
    external_invoice_number: '',
    control_unit_number: '',
    qr_payload: '',
    file_name: 'provider-tax-invoice.pdf',
  });
  const [submittingAction, setSubmittingAction] = useState(false);
  const manualFormHook = useCreateForm<'external_invoice_number' | 'control_unit_number'>();

  const loadBundle = async () => {
    if (!bookingOrReceiptId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.getMarketplaceReceiptBundle(bookingOrReceiptId);
      setBundle(res);
      if (res.provider_invoice?.etims_qr_payload) {
        QRCode.toDataURL(res.provider_invoice.etims_qr_payload, { width: 136, margin: 1 })
          .then(setProviderQrUrl)
          .catch(() => setProviderQrUrl(null));
      } else {
        setProviderQrUrl(null);
      }
      if (res.klinik_invoice?.etims_qr_payload) {
        QRCode.toDataURL(res.klinik_invoice.etims_qr_payload, { width: 136, margin: 1 })
          .then(setKlinikQrUrl)
          .catch(() => setKlinikQrUrl(null));
      } else {
        setKlinikQrUrl(null);
      }
    } catch (err: any) {
      setError(sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setActiveLayer('receipt');
    loadBundle();
  }, [bookingOrReceiptId]);

  if (!bookingOrReceiptId) return null;

  const receipt = bundle?.receipt;
  const provInv = bundle?.provider_invoice;
  const klinikInv = bundle?.klinik_invoice;

  const handleManualUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!provInv || !facilityId) return;
    if (
      !manualFormHook.validateFields([
        { field: 'external_invoice_number', value: manualForm.external_invoice_number, required: true },
        { field: 'control_unit_number', value: manualForm.control_unit_number, required: true },
      ])
    ) {
      return;
    }

    setError(null);
    await manualFormHook.runSubmit(async () => {
      await api.submitManualProviderInvoiceUpload(facilityId, provInv.id, {
        external_invoice_number: manualForm.external_invoice_number.trim(),
        control_unit_number: manualForm.control_unit_number.trim(),
        qr_payload: manualForm.qr_payload.trim() || undefined,
        file_name: manualForm.file_name,
      });
      const msg = 'External eTIMS tax invoice submitted for SuperAdmin verification.';
      setNotice(msg);
      emitAppToast(msg, 'success');
      manualFormHook.resetFormState();
      await loadBundle();
    });
  };

  const handleRetryEtims = async (invoiceId: string, issuerType: 'provider' | 'platform') => {
    setSubmittingAction(true);
    setError(null);
    try {
      if (viewerRole === 'provider' && facilityId && issuerType === 'provider') {
        await api.retryProviderTaxInvoiceEtims(facilityId, invoiceId);
      } else {
        await api.retrySuperAdminEtimsInvoice(invoiceId);
      }
      const msg = 'eTIMS dispatch attempted.';
      setNotice(msg);
      emitAppToast(msg, 'success');
      await loadBundle();
    } catch (err: any) {
      const friendly = sanitizeFriendlyErrorMessage(err?.message);
      setError(friendly);
      emitAppToast(friendly, 'error');
    } finally {
      setSubmittingAction(false);
    }
  };

  const renderInvoiceCard = (
    inv: any,
    qrDataUrl: string | null,
    isProvider: boolean
  ) => {
    if (!inv) {
      return (
        <div className="p-6 border border-slate-200 rounded-xl bg-slate-50 text-sm text-slate-600">
          Tax invoice record is not yet generated for this transaction.
        </div>
      );
    }

    const isIssued = inv.status === 'ISSUED' && Boolean(inv.invoice_number);

    return (
      <div className="border border-slate-200 rounded-xl bg-white overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-300 font-semibold">
              {isProvider ? 'Layer 2 · Independent Healthcare Provider Tax Invoice' : 'Layer 3 · Klinik Platform Fee Tax Invoice'}
            </p>
            <h3 className="text-lg font-bold tracking-tight mt-0.5">{inv.seller_legal_name}</h3>
            <p className="text-xs text-slate-300 mt-1">
              {isProvider
                ? `${inv.seller_licence_label || 'Licensed Healthcare Provider'} · KRA PIN: ${inv.seller_kra_pin || 'Pending Verification'}`
                : `AfyaConnect Marketplace · KRA PIN: ${inv.seller_kra_pin}${inv.seller_vat_number ? ` · VAT Reg: ${inv.seller_vat_number}` : ''}`}
            </p>
            <p className="text-xs text-slate-400">{inv.seller_address}</p>
          </div>

          <div className="text-right">
            <span className="inline-block px-2.5 py-1 rounded text-xs font-semibold border border-slate-600 bg-slate-800 text-white">
              {isIssued ? 'eTIMS ISSUED' : inv.status.replace(/_/g, ' ')}
            </span>
            <p className="text-xs text-slate-300 font-mono mt-2">
              {isIssued ? inv.invoice_number : 'Pending eTIMS Issuance'}
            </p>
          </div>
        </div>

        {/* Metadata */}
        <div className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm border border-slate-200 rounded-lg p-4 bg-slate-50">
            <div>
              <p className="text-xs text-slate-500">Tax Invoice No</p>
              <p className="font-mono font-semibold text-slate-900">
                {isIssued ? inv.invoice_number : 'Pending eTIMS Issuance'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">eTIMS Control Unit (CU)</p>
              <p className="font-mono font-semibold text-slate-900">
                {isIssued && inv.etims_control_unit_number ? inv.etims_control_unit_number : 'Pending eTIMS Issuance'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Bill To</p>
              <p className="font-medium text-slate-900">{inv.bill_to_name}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Date & Booking Reference</p>
              <p className="font-mono text-slate-900">
                {inv.issue_date} · {inv.booking_reference}
              </p>
            </div>
          </div>

          {/* Line Items */}
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 uppercase">
                <tr>
                  <th className="text-left px-4 py-2.5 font-semibold">Description</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Qty</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Ex-VAT</th>
                  <th className="text-right px-4 py-2.5 font-semibold">VAT</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {(inv.line_items || []).map((li: any, idx: number) => (
                  <tr key={idx}>
                    <td className="px-4 py-3 text-slate-900">{li.description}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{li.quantity}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{fmtKes(li.subtotal_ex_vat_kes)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{fmtKes(li.vat_amount_kes)}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">{fmtKes(li.total_kes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="bg-slate-50 border-t border-slate-200 px-4 py-3 flex flex-col items-end gap-1 text-sm">
              <div className="flex items-center justify-between w-64">
                <span className="text-slate-600">Subtotal:</span>
                <span className="font-mono tabular-nums">{fmtKes(inv.subtotal_ex_vat_kes)}</span>
              </div>
              <div className="flex items-center justify-between w-64">
                <span className="text-slate-600">VAT:</span>
                <span className="font-mono tabular-nums">{fmtKes(inv.vat_amount_kes)}</span>
              </div>
              <div className="flex items-center justify-between w-64 font-bold text-slate-900 pt-1 border-t border-slate-200">
                <span>TOTAL:</span>
                <span className="font-mono tabular-nums">{fmtKes(inv.total_kes)}</span>
              </div>
            </div>
          </div>

          {/* VAT Classification & QR Block */}
          <div className="flex flex-col sm:flex-row gap-4 justify-between items-start border border-slate-200 rounded-lg p-4 bg-slate-50">
            <div className="space-y-1.5 text-xs text-slate-700">
              <p>
                <span className="font-semibold text-slate-900">VAT Classification: </span>
                {inv.vat_classification_label}
              </p>
              <p>
                <span className="font-semibold text-slate-900">M-Pesa Reference: </span>
                <span className="font-mono">{inv.mpesa_reference}</span>
              </p>
              <p className="text-slate-600 pt-1">{inv.seller_note}</p>
              {inv.failure_reason && !isIssued && (
                <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5 mt-2">
                  Status Note: {inv.failure_reason}
                </p>
              )}
            </div>

            {isIssued && qrDataUrl ? (
              <div className="shrink-0 flex flex-col items-center p-2 bg-white border border-slate-200 rounded-lg">
                <img src={qrDataUrl} alt="KRA eTIMS Verification QR" loading="lazy" decoding="async" className="w-28 h-28" />
                <span className="text-[10px] font-mono text-slate-600 mt-1">eTIMS VERIFIED QR</span>
              </div>
            ) : (
              <div className="shrink-0 w-36 p-3 border border-dashed border-slate-300 rounded-lg bg-white text-center">
                <Clock className="w-5 h-5 text-amber-600 mx-auto mb-1" />
                <p className="text-[11px] font-semibold text-slate-700">Pending eTIMS Issuance</p>
                <p className="text-[10px] text-slate-500 mt-0.5">No QR or CU fabricated</p>
              </div>
            )}
          </div>

          {/* Provider Manual Upload or Retry Actions */}
          {isProvider && !isIssued && (viewerRole === 'provider' || viewerRole === 'superadmin') && (
            <div className="border border-slate-200 rounded-lg p-4 bg-white space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">Authorised Provider Tax Invoice Actions</h4>
                  <p className="text-xs text-slate-500">
                    Retry connected eTIMS transmission or upload an authentic provider-issued KRA tax invoice for compliance verification.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={submittingAction}
                  onClick={() => handleRetryEtims(inv.id, 'provider')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry eTIMS
                </button>
              </div>

              {viewerRole === 'provider' && facilityId && (
                <form ref={manualFormHook.formRef} noValidate onSubmit={handleManualUpload} className="space-y-2 pt-2 border-t border-slate-100">
                  <FormBannerError message={manualFormHook.fieldErrors.form} />
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-start">
                    <div>
                      <input
                        name="external_invoice_number"
                        type="text"
                        placeholder="Provider Tax Invoice No"
                        value={manualForm.external_invoice_number}
                        onChange={(e) => {
                          setManualForm({ ...manualForm, external_invoice_number: e.target.value });
                          manualFormHook.clearFieldError('external_invoice_number');
                        }}
                        className={getInputErrorClass(
                          manualFormHook.fieldErrors.external_invoice_number,
                          'w-full px-2.5 py-1.5 text-xs border rounded-lg focus:outline-none',
                          'border-slate-300 bg-white'
                        )}
                      />
                      <FormFieldError message={manualFormHook.fieldErrors.external_invoice_number} />
                    </div>
                    <div>
                      <input
                        name="control_unit_number"
                        type="text"
                        placeholder="eTIMS Control Unit (CU)"
                        value={manualForm.control_unit_number}
                        onChange={(e) => {
                          setManualForm({ ...manualForm, control_unit_number: e.target.value });
                          manualFormHook.clearFieldError('control_unit_number');
                        }}
                        className={getInputErrorClass(
                          manualFormHook.fieldErrors.control_unit_number,
                          'w-full px-2.5 py-1.5 text-xs border rounded-lg focus:outline-none',
                          'border-slate-300 bg-white'
                        )}
                      />
                      <FormFieldError message={manualFormHook.fieldErrors.control_unit_number} />
                    </div>
                    <input
                      type="text"
                      placeholder="QR Payload (optional)"
                      value={manualForm.qr_payload}
                      onChange={(e) => setManualForm({ ...manualForm, qr_payload: e.target.value })}
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                    />
                    <div className="w-full [&>div]:items-stretch">
                      <FormSubmitButton
                        isSubmitting={manualFormHook.isSubmitting}
                        isSlow={manualFormHook.isSlow}
                        label="Submit Manual Invoice"
                        loadingLabel="Submitting..."
                        icon={<Upload className="w-3.5 h-3.5" />}
                        className="w-full px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white whitespace-nowrap"
                      />
                    </div>
                  </div>
                </form>
              )}
            </div>
          )}

          {!isProvider && !isIssued && viewerRole === 'superadmin' && (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={submittingAction}
                onClick={() => handleRetryEtims(inv.id, 'platform')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry Klinik eTIMS Submission
              </button>
            </div>
          )}

          {/* Download PDF */}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                api.downloadMarketplaceBinary(
                  `/api/marketplace/tax-invoices/${encodeURIComponent(inv.id)}/pdf`,
                  `${inv.invoice_number || inv.id}.pdf`
                )
              }
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Download {isProvider ? 'Provider Tax Invoice' : 'Klinik Tax Invoice'} PDF
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Modal Top Bar */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <Receipt className="w-5 h-5 text-emerald-700" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Three-Layer Marketplace Billing & Tax Documents
              </h2>
              <p className="text-xs text-slate-500">
                Consolidated Patient Receipt + Independent Seller eTIMS Tax Invoices
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Layer Switcher Tabs */}
        <div className="px-6 pt-3 border-b border-slate-200 flex flex-wrap gap-2 bg-white">
          <button
            type="button"
            onClick={() => setActiveLayer('receipt')}
            className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition whitespace-nowrap shrink-0 ${
              activeLayer === 'receipt'
                ? 'border-emerald-700 text-emerald-800'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            1. Consolidated Booking Receipt
          </button>
          <button
            type="button"
            onClick={() => setActiveLayer('provider_invoice')}
            className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition whitespace-nowrap shrink-0 ${
              activeLayer === 'provider_invoice'
                ? 'border-emerald-700 text-emerald-800'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            2. Provider Medical Tax Invoice
          </button>
          {viewerRole !== 'provider' && (
            <button
              type="button"
              onClick={() => setActiveLayer('klinik_invoice')}
              className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition whitespace-nowrap shrink-0 ${
                activeLayer === 'klinik_invoice'
                  ? 'border-emerald-700 text-emerald-800'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              3. Klinik Platform Fee Tax Invoice
            </button>
          )}
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-4">
          {error && (
            <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {loading ? (
            <div className="py-16 text-center text-sm text-slate-500">Loading billing documents...</div>
          ) : !receipt ? null : activeLayer === 'receipt' ? (
            <div className="border border-slate-200 rounded-xl bg-white overflow-hidden">
              {/* Receipt Header */}
              <div className="px-6 py-4 bg-emerald-900 text-white flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold tracking-tight">AFYACONNECT – BOOKING RECEIPT</h3>
                  <p className="text-xs text-emerald-200 mt-0.5">
                    afyaconnect.co.ke · Operated by Klinik Telehealth Ltd
                  </p>
                </div>
                <div className="text-right">
                  <span className="inline-block px-2.5 py-1 rounded text-[11px] font-semibold bg-emerald-950 border border-emerald-700 text-emerald-100">
                    NOT AN eTIMS TAX INVOICE
                  </span>
                </div>
              </div>

              <div className="p-6 space-y-5">
                {/* Metadata Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm border border-slate-200 rounded-lg p-4 bg-slate-50">
                  <div>
                    <p className="text-xs text-slate-500">Receipt No</p>
                    <p className="font-mono font-bold text-slate-900">{receipt.receipt_number}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Date</p>
                    <p className="font-mono text-slate-900">{new Date(receipt.issued_at).toLocaleString('en-KE')}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Patient</p>
                    <p className="font-medium text-slate-900">{receipt.patient_name} ({receipt.patient_phone})</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Provider & Appointment</p>
                    <p className="font-medium text-slate-900">
                      {receipt.provider_display_name} · {receipt.service_description}
                    </p>
                    <p className="text-xs text-slate-500 font-mono">{receipt.appointment_datetime_label}</p>
                  </div>
                </div>

                {/* Multi-Seller Line Table */}
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 uppercase">
                      <tr>
                        <th className="text-left px-4 py-2.5 font-semibold">Description</th>
                        <th className="text-left px-4 py-2.5 font-semibold">Seller</th>
                        <th className="text-right px-4 py-2.5 font-semibold">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {(receipt.line_items || []).map((li: any, idx: number) => (
                        <tr key={idx}>
                          <td className="px-4 py-3 text-slate-900">{li.description}</td>
                          <td className="px-4 py-3 text-slate-700 font-medium">{li.seller_name}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                            {fmtKes(li.amount_kes)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-slate-50 border-t border-slate-200">
                      <tr>
                        <td colSpan={2} className="px-4 py-3 font-bold text-slate-900">TOTAL PAID</td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-emerald-800 tabular-nums">
                          {fmtKes(receipt.total_paid_kes)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Payment & Allocation Breakdown */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border border-slate-200 rounded-lg p-4 bg-slate-50 text-xs">
                  <div className="space-y-1">
                    <p className="font-bold text-slate-900 uppercase tracking-wider">Payment Details</p>
                    <p>Method: <span className="font-medium text-slate-900">{receipt.payment_method}</span></p>
                    <p>Transaction Code: <span className="font-mono font-semibold text-slate-900">{receipt.mpesa_transaction_code}</span></p>
                    <p>Status: <span className="font-semibold text-emerald-700">{receipt.payment_status}</span></p>
                  </div>
                  <div className="space-y-1">
                    <p className="font-bold text-slate-900 uppercase tracking-wider">Payment Allocation</p>
                    <div className="flex justify-between">
                      <span>Medical service amount:</span>
                      <span className="font-mono tabular-nums">{fmtKes(receipt.medical_service_amount_kes)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Platform fee:</span>
                      <span className="font-mono tabular-nums">{fmtKes(receipt.platform_fee_kes)}</span>
                    </div>
                    <div className="flex justify-between font-semibold text-slate-900 pt-1 border-t border-slate-200">
                      <span>Provider payable:</span>
                      <span className="font-mono tabular-nums">{fmtKes(receipt.provider_payable_kes)}</span>
                    </div>
                    <div className="flex justify-between font-semibold text-slate-900">
                      <span>Klinik platform revenue ({receipt.klinik_vat_inclusive ? 'VAT-incl.' : 'Ex-VAT'}):</span>
                      <span className="font-mono tabular-nums">{fmtKes(receipt.klinik_platform_revenue_kes)}</span>
                    </div>
                  </div>
                </div>

                {/* Separate Seller Tax Invoice Links */}
                <div className="border border-slate-200 rounded-lg p-4 space-y-2.5 bg-white">
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Independent eTIMS Tax Invoice References</h4>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs py-1.5 border-b border-slate-100">
                    <div>
                      <span className="font-semibold text-slate-800">1. Provider Medical Service Tax Invoice: </span>
                      <span className="font-mono text-slate-600">
                        {bundle.provider_invoice_reference?.label || 'Pending eTIMS Issuance'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveLayer('provider_invoice')}
                      className="text-emerald-700 font-semibold hover:underline whitespace-nowrap shrink-0"
                    >
                      {bundle.provider_invoice_reference?.can_download ? 'View / Download →' : 'View Status →'}
                    </button>
                  </div>

                  {viewerRole !== 'provider' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs py-1.5">
                      <div>
                        <span className="font-semibold text-slate-800">2. Klinik Platform Fee Tax Invoice: </span>
                        <span className="font-mono text-slate-600">
                          {bundle.klinik_invoice_reference?.label || 'Pending eTIMS Issuance'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveLayer('klinik_invoice')}
                        className="text-emerald-700 font-semibold hover:underline whitespace-nowrap shrink-0"
                      >
                        {bundle.klinik_invoice_reference?.can_download ? 'View / Download →' : 'View Status →'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Important Terms */}
                <div className="border border-slate-200 rounded-lg p-4 bg-slate-50 text-xs text-slate-600 leading-relaxed">
                  <p className="font-bold text-slate-800 mb-1">IMPORTANT TERMS</p>
                  <p>{receipt.terms_notice}</p>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      api.downloadMarketplaceBinary(
                        `/api/marketplace/receipts/${encodeURIComponent(receipt.id)}/pdf`,
                        `${receipt.receipt_number}.pdf`
                      )
                    }
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Consolidated Receipt PDF
                  </button>
                </div>
              </div>
            </div>
          ) : activeLayer === 'provider_invoice' ? (
            renderInvoiceCard(provInv, providerQrUrl, true)
          ) : (
            renderInvoiceCard(klinikInv, klinikQrUrl, false)
          )}
        </div>
      </div>
    </div>
  );
};
