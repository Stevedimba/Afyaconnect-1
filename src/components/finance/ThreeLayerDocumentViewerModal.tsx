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
        <div className="p-4 sm:p-6 border border-slate-200 rounded-xl bg-slate-50 text-xs sm:text-sm text-slate-600">
          Tax invoice record is not yet generated for this transaction.
        </div>
      );
    }

    const isIssued = inv.status === 'ISSUED' && Boolean(inv.invoice_number);

    return (
      <div className="border border-slate-200 rounded-xl bg-white overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 bg-slate-900 text-white flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] uppercase tracking-wider text-slate-300 font-semibold break-words">
              {isProvider ? 'Layer 2 · Independent Healthcare Provider Tax Invoice' : 'Layer 3 · Klinik Platform Fee Tax Invoice'}
            </p>
            <h3 className="text-base sm:text-lg font-bold tracking-tight mt-0.5 break-words">{inv.seller_legal_name}</h3>
            <p className="text-xs text-slate-300 mt-1 break-all">
              {isProvider
                ? `${inv.seller_licence_label || 'Licensed Healthcare Provider'} · KRA PIN: ${inv.seller_kra_pin || 'Pending Verification'}`
                : `AfyaConnect Marketplace · KRA PIN: ${inv.seller_kra_pin}${inv.seller_vat_number ? ` · VAT Reg: ${inv.seller_vat_number}` : ''}`}
            </p>
            <p className="text-xs text-slate-400 break-words">{inv.seller_address}</p>
          </div>

          <div className="sm:text-right shrink-0">
            <span className="inline-block px-2.5 py-1 rounded text-xs font-semibold border border-slate-600 bg-slate-800 text-white whitespace-nowrap">
              {isIssued ? 'eTIMS ISSUED' : inv.status.replace(/_/g, ' ')}
            </span>
            <p className="text-xs text-slate-300 font-mono mt-1.5 break-all">
              {isIssued ? inv.invoice_number : 'Pending eTIMS Issuance'}
            </p>
          </div>
        </div>

        {/* Metadata */}
        <div className="p-3 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm border border-slate-200 rounded-lg p-3 sm:p-4 bg-slate-50">
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Tax Invoice No</p>
              <p className="font-mono font-semibold text-slate-900 break-all">
                {isIssued ? inv.invoice_number : 'Pending eTIMS Issuance'}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-xs text-slate-500">eTIMS Control Unit (CU)</p>
              <p className="font-mono font-semibold text-slate-900 break-all">
                {isIssued && inv.etims_control_unit_number ? inv.etims_control_unit_number : 'Pending eTIMS Issuance'}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Bill To</p>
              <p className="font-medium text-slate-900 break-words">{inv.bill_to_name}</p>
            </div>
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Date &amp; Booking Reference</p>
              <p className="font-mono text-slate-900 break-all">
                {inv.issue_date} · {inv.booking_reference}
              </p>
            </div>
          </div>

          {/* Line Items */}
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full table-fixed text-xs sm:text-sm">
              <colgroup>
                <col className="w-[38%]" />
                <col className="w-[10%]" />
                <col className="w-[17%]" />
                <col className="w-[16%]" />
                <col className="w-[19%]" />
              </colgroup>
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] sm:text-xs text-slate-600 uppercase">
                <tr>
                  <th className="text-left px-2 sm:px-3 py-2 font-semibold">Description</th>
                  <th className="text-right px-1.5 sm:px-3 py-2 font-semibold">Qty</th>
                  <th className="text-right px-1.5 sm:px-3 py-2 font-semibold">Ex-VAT</th>
                  <th className="text-right px-1.5 sm:px-3 py-2 font-semibold">VAT</th>
                  <th className="text-right px-2 sm:px-3 py-2 font-semibold">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {(inv.line_items || []).map((li: any, idx: number) => (
                  <tr key={idx}>
                    <td className="px-2 sm:px-3 py-2.5 text-slate-900 break-words min-w-0 align-top">{li.description}</td>
                    <td className="px-1.5 sm:px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap align-top">{li.quantity}</td>
                    <td className="px-1.5 sm:px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap align-top">{fmtKes(li.subtotal_ex_vat_kes)}</td>
                    <td className="px-1.5 sm:px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap align-top">{fmtKes(li.vat_amount_kes)}</td>
                    <td className="px-2 sm:px-3 py-2.5 text-right font-mono font-semibold tabular-nums whitespace-nowrap align-top">{fmtKes(li.total_kes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="bg-slate-50 border-t border-slate-200 px-3 sm:px-4 py-3 flex flex-col items-end gap-1 text-xs sm:text-sm">
              <div className="flex items-center justify-between gap-4 w-full sm:max-w-xs">
                <span className="text-slate-600">Subtotal:</span>
                <span className="font-mono tabular-nums text-right whitespace-nowrap shrink-0">{fmtKes(inv.subtotal_ex_vat_kes)}</span>
              </div>
              <div className="flex items-center justify-between gap-4 w-full sm:max-w-xs">
                <span className="text-slate-600">VAT:</span>
                <span className="font-mono tabular-nums text-right whitespace-nowrap shrink-0">{fmtKes(inv.vat_amount_kes)}</span>
              </div>
              <div className="flex items-center justify-between gap-4 w-full sm:max-w-xs font-bold text-slate-900 pt-1 border-t border-slate-200">
                <span>TOTAL:</span>
                <span className="font-mono tabular-nums text-right whitespace-nowrap shrink-0">{fmtKes(inv.total_kes)}</span>
              </div>
            </div>
          </div>

          {/* VAT Classification & QR Block */}
          <div className="flex flex-col sm:flex-row gap-4 justify-between items-start border border-slate-200 rounded-lg p-3 sm:p-4 bg-slate-50">
            <div className="space-y-1.5 text-xs text-slate-700 min-w-0 flex-1">
              <p className="break-words">
                <span className="font-semibold text-slate-900">VAT Classification: </span>
                {inv.vat_classification_label}
              </p>
              <p className="break-all">
                <span className="font-semibold text-slate-900">M-Pesa Reference: </span>
                <span className="font-mono">{inv.mpesa_reference}</span>
              </p>
              <p className="text-slate-600 pt-1 break-words">{inv.seller_note}</p>
              {inv.failure_reason && !isIssued && (
                <p className="text-amber-900 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5 mt-2 break-words">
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
              <div className="shrink-0 w-full sm:w-40 p-3 border border-dashed border-slate-300 rounded-lg bg-white text-center">
                <Clock className="w-5 h-5 text-amber-600 mx-auto mb-1" />
                <p className="text-[11px] font-semibold text-slate-700">Pending eTIMS Issuance</p>
                <p className="text-[10px] text-slate-500 mt-0.5">No QR or CU fabricated</p>
              </div>
            )}
          </div>

          {/* Provider Manual Upload or Retry Actions */}
          {isProvider && !isIssued && (viewerRole === 'provider' || viewerRole === 'superadmin') && (
            <div className="border border-slate-200 rounded-lg p-3 sm:p-4 bg-white space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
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
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 items-start">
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
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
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
        </div>
      </div>
    );
  };

  const activeDownloadAction = () => {
    if (activeLayer === 'receipt' && receipt) {
      api.downloadMarketplaceBinary(
        `/api/marketplace/receipts/${encodeURIComponent(receipt.id)}/pdf`,
        `${receipt.receipt_number}.pdf`
      );
    } else if (activeLayer === 'provider_invoice' && provInv) {
      api.downloadMarketplaceBinary(
        `/api/marketplace/tax-invoices/${encodeURIComponent(provInv.id)}/pdf`,
        `${provInv.invoice_number || provInv.id}.pdf`
      );
    } else if (activeLayer === 'klinik_invoice' && klinikInv) {
      api.downloadMarketplaceBinary(
        `/api/marketplace/tax-invoices/${encodeURIComponent(klinikInv.id)}/pdf`,
        `${klinikInv.invoice_number || klinikInv.id}.pdf`
      );
    }
  };

  const isUnderpaidReceipt =
    receipt && (receipt.payment_status === 'Underpaid' || Number(receipt.shortfall_kes || 0) > 0.01);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-start justify-center sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-3xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] flex flex-col overflow-hidden shadow-xl">
        {/* Modal Top Bar */}
        <div className="shrink-0 px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-200 flex items-start justify-between gap-3 bg-slate-50">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <Receipt className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 break-words">
                Three-Layer Marketplace Billing &amp; Tax Documents
              </h2>
              <p className="text-xs text-slate-500 break-words">
                Consolidated Patient Receipt + Independent Seller eTIMS Tax Invoices
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close billing documents modal"
            className="shrink-0 p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Layer Switcher Tabs — wrapped with clean separation from header content below */}
        <div className="shrink-0 px-3 sm:px-5 py-2 border-b border-slate-200 flex flex-wrap gap-1 bg-white">
          <button
            type="button"
            onClick={() => setActiveLayer('receipt')}
            className={`px-2.5 py-1.5 rounded-md border text-xs font-semibold transition text-left leading-tight whitespace-normal break-words cursor-pointer ${
              activeLayer === 'receipt'
                ? 'border-emerald-700 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
            }`}
          >
            1. Consolidated Booking Receipt
          </button>
          <button
            type="button"
            onClick={() => setActiveLayer('provider_invoice')}
            className={`px-2.5 py-1.5 rounded-md border text-xs font-semibold transition text-left leading-tight whitespace-normal break-words cursor-pointer ${
              activeLayer === 'provider_invoice'
                ? 'border-emerald-700 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
            }`}
          >
            2. Provider Medical Tax Invoice
          </button>
          {viewerRole !== 'provider' && (
            <button
              type="button"
              onClick={() => setActiveLayer('klinik_invoice')}
              className={`px-2.5 py-1.5 rounded-md border text-xs font-semibold transition text-left leading-tight whitespace-normal break-words cursor-pointer ${
                activeLayer === 'klinik_invoice'
                  ? 'border-emerald-700 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
              }`}
            >
              3. Klinik Platform Fee Tax Invoice
            </button>
          )}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3 sm:p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="break-words">{error}</span>
            </div>
          )}
          {notice && (
            <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="break-words">{notice}</span>
            </div>
          )}

          {loading ? (
            <div className="py-12 text-center text-sm text-slate-500">Loading billing documents...</div>
          ) : !receipt ? null : activeLayer === 'receipt' ? (
            <div className="border border-slate-200 rounded-xl bg-white overflow-hidden">
              {/* Receipt Header */}
              <div className={`px-4 sm:px-6 py-4 text-white flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${isUnderpaidReceipt ? 'bg-rose-900' : 'bg-emerald-900'}`}>
                <div className="min-w-0 flex-1">
                  <h3 className="text-base sm:text-lg font-bold tracking-tight break-words">AFYACONNECT – BOOKING RECEIPT</h3>
                  <p className="text-xs text-emerald-100 mt-0.5 break-words">
                    afyaconnect.co.ke · Operated by Klinik Telehealth Ltd
                  </p>
                </div>
                <div className="sm:text-right shrink-0">
                  <span className="inline-block px-2.5 py-1 rounded text-[11px] font-semibold bg-slate-950/60 border border-white/25 text-white whitespace-nowrap">
                    NOT AN eTIMS TAX INVOICE
                  </span>
                </div>
              </div>

              <div className="p-3 sm:p-5 space-y-4">
                {isUnderpaidReceipt && (
                  <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 text-xs text-rose-900 space-y-1">
                    <div className="font-bold flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>PARTIAL / UNDERPAID PAYMENT DETECTED</span>
                    </div>
                    <p className="break-words">
                      Requested: <strong className="font-mono">{fmtKes(receipt.amount_requested_kes)}</strong> ·
                      Collected from Gateway: <strong className="font-mono">{fmtKes(receipt.amount_paid_kes ?? receipt.total_paid_kes)}</strong> ·
                      Shortfall: <strong className="font-mono text-rose-700">{fmtKes(receipt.shortfall_kes)}</strong>
                    </p>
                  </div>
                )}

                {/* Metadata Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm border border-slate-200 rounded-lg p-3 sm:p-4 bg-slate-50">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">Receipt No</p>
                    <p className="font-mono font-bold text-slate-900 break-all">{receipt.receipt_number}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">Date</p>
                    <p className="font-mono text-slate-900 break-words">{new Date(receipt.issued_at).toLocaleString('en-KE')}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">Patient</p>
                    <p className="font-medium text-slate-900 break-words">{receipt.patient_name}</p>
                    <p className="text-xs font-mono text-slate-500 break-all">{receipt.patient_phone}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">Provider &amp; Appointment</p>
                    <p className="font-medium text-slate-900 break-words">
                      {receipt.provider_display_name} · {receipt.service_description}
                    </p>
                    <p className="text-xs text-slate-500 font-mono break-words">{receipt.appointment_datetime_label}</p>
                  </div>
                </div>

                {/* Multi-Seller Line Table — table-fixed so Amount/Total column never clips */}
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full table-fixed text-xs sm:text-sm">
                    <colgroup>
                      <col className="w-[46%]" />
                      <col className="w-[30%]" />
                      <col className="w-[24%]" />
                    </colgroup>
                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] sm:text-xs text-slate-600 uppercase">
                      <tr>
                        <th className="text-left px-2.5 sm:px-4 py-2 font-semibold">Description</th>
                        <th className="text-left px-2 sm:px-4 py-2 font-semibold">Seller</th>
                        <th className="text-right px-2.5 sm:px-4 py-2 font-semibold">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {(receipt.line_items || []).map((li: any, idx: number) => (
                        <tr key={idx}>
                          <td className="px-2.5 sm:px-4 py-2.5 text-slate-900 break-words min-w-0 align-top">{li.description}</td>
                          <td className="px-2 sm:px-4 py-2.5 text-slate-700 font-medium break-words min-w-0 align-top">{li.seller_name}</td>
                          <td className="px-2.5 sm:px-4 py-2.5 text-right font-mono tabular-nums font-semibold whitespace-nowrap align-top">
                            {fmtKes(li.amount_kes)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-slate-50 border-t border-slate-200">
                      <tr>
                        <td colSpan={2} className="px-2.5 sm:px-4 py-2.5 font-bold text-slate-900">
                          {isUnderpaidReceipt ? 'TOTAL COLLECTED (GATEWAY PAID)' : 'TOTAL PAID'}
                        </td>
                        <td className={`px-2.5 sm:px-4 py-2.5 text-right font-mono font-bold tabular-nums whitespace-nowrap ${isUnderpaidReceipt ? 'text-rose-700' : 'text-emerald-800'}`}>
                          {fmtKes(receipt.total_paid_kes)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Payment & Allocation Breakdown */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border border-slate-200 rounded-lg p-3 sm:p-4 bg-slate-50 text-xs">
                  <div className="space-y-1 min-w-0">
                    <p className="font-bold text-slate-900 uppercase tracking-wider">Payment Details</p>
                    <p>Method: <span className="font-medium text-slate-900">{receipt.payment_method}</span></p>
                    <p className="break-all">Transaction Code: <span className="font-mono font-semibold text-slate-900">{receipt.mpesa_transaction_code}</span></p>
                    <p>
                      Status:{' '}
                      <span className={`font-semibold ${isUnderpaidReceipt ? 'text-rose-700' : 'text-emerald-700'}`}>
                        {receipt.payment_status}
                      </span>
                    </p>
                    {receipt.amount_requested_kes !== undefined && (
                      <p>
                        Requested / Paid:{' '}
                        <span className="font-mono font-semibold text-slate-900">
                          {fmtKes(receipt.amount_requested_kes)} / {fmtKes(receipt.amount_paid_kes ?? receipt.total_paid_kes)}
                        </span>
                      </p>
                    )}
                  </div>
                  <div className="space-y-1 min-w-0">
                    <p className="font-bold text-slate-900 uppercase tracking-wider">Payment Allocation</p>
                    <div className="flex justify-between gap-2 w-full">
                      <span className="min-w-0 flex-1 break-words">Medical service amount:</span>
                      <span className="font-mono tabular-nums shrink-0 text-right whitespace-nowrap">{fmtKes(receipt.medical_service_amount_kes)}</span>
                    </div>
                    <div className="flex justify-between gap-2 w-full">
                      <span className="min-w-0 flex-1 break-words">Platform fee:</span>
                      <span className="font-mono tabular-nums shrink-0 text-right whitespace-nowrap">{fmtKes(receipt.platform_fee_kes)}</span>
                    </div>
                    <div className="flex justify-between gap-2 w-full font-semibold text-slate-900 pt-1 border-t border-slate-200">
                      <span className="min-w-0 flex-1 break-words">Provider payable:</span>
                      <span className="font-mono tabular-nums shrink-0 text-right whitespace-nowrap">{fmtKes(receipt.provider_payable_kes)}</span>
                    </div>
                    <div className="flex justify-between gap-2 w-full font-semibold text-slate-900">
                      <span className="min-w-0 flex-1 break-words">Klinik platform revenue ({receipt.klinik_vat_inclusive ? 'VAT-incl.' : 'Ex-VAT'}):</span>
                      <span className="font-mono tabular-nums shrink-0 text-right whitespace-nowrap">{fmtKes(receipt.klinik_platform_revenue_kes)}</span>
                    </div>
                  </div>
                </div>

                {/* Separate Seller Tax Invoice Links */}
                <div className="border border-slate-200 rounded-lg p-3 sm:p-4 space-y-2.5 bg-white">
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Independent eTIMS Tax Invoice References</h4>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs py-1.5 border-b border-slate-100">
                    <div className="min-w-0 flex-1">
                      <span className="font-semibold text-slate-800">1. Provider Medical Service Tax Invoice: </span>
                      <span className="font-mono text-slate-600 break-all">
                        {bundle.provider_invoice_reference?.label || 'Pending eTIMS Issuance'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveLayer('provider_invoice')}
                      className="text-emerald-700 font-semibold hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {bundle.provider_invoice_reference?.can_download ? 'View / Download →' : 'View Status →'}
                    </button>
                  </div>

                  {viewerRole !== 'provider' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs py-1.5">
                      <div className="min-w-0 flex-1">
                        <span className="font-semibold text-slate-800">2. Klinik Platform Fee Tax Invoice: </span>
                        <span className="font-mono text-slate-600 break-all">
                          {bundle.klinik_invoice_reference?.label || 'Pending eTIMS Issuance'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveLayer('klinik_invoice')}
                        className="text-emerald-700 font-semibold hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {bundle.klinik_invoice_reference?.can_download ? 'View / Download →' : 'View Status →'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Important Terms */}
                <div className="border border-slate-200 rounded-lg p-3 sm:p-4 bg-slate-50 text-xs text-slate-600 leading-relaxed">
                  <p className="font-bold text-slate-800 mb-1">IMPORTANT TERMS</p>
                  <p className="break-words">{receipt.terms_notice}</p>
                </div>
              </div>
            </div>
          ) : activeLayer === 'provider_invoice' ? (
            renderInvoiceCard(provInv, providerQrUrl, true)
          ) : (
            renderInvoiceCard(klinikInv, klinikQrUrl, false)
          )}
        </div>

        {/* Sticky Footer */}
        <div className="sticky bottom-0 z-10 bg-white border-t border-slate-200 p-3 shrink-0 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Close
          </button>
          {((activeLayer === 'receipt' && receipt) ||
            (activeLayer === 'provider_invoice' && provInv) ||
            (activeLayer === 'klinik_invoice' && klinikInv)) && (
            <button
              type="button"
              onClick={activeDownloadAction}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {activeLayer === 'receipt'
                  ? 'Download Receipt PDF'
                  : activeLayer === 'provider_invoice'
                    ? 'Download Provider Invoice PDF'
                    : 'Download Klinik Invoice PDF'}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
