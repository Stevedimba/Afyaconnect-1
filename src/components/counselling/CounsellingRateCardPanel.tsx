import React, { useState } from 'react';
import {
  Plus,
  Edit3,
  Archive,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  History,
  FileSpreadsheet,
  SlidersHorizontal,
  Building2,
  X,
} from 'lucide-react';
import {
  CorporateClient,
  CounsellingBillingTerm,
  CounsellingCorporateNegotiatedRate,
  CounsellingRateCardAuditLog,
  CounsellingRateCardEntry,
  CounsellingRateCardSettings,
  CounsellingRateUnit,
  CounsellingServiceCategory,
  ConsultationMode,
} from '../../types';
import { api } from '../../services/api';
import {
  emitAppToast,
  sanitizeFriendlyErrorMessage,
  useCreateForm,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface CounsellingRateCardPanelProps {
  facilityId: string;
  entries: CounsellingRateCardEntry[];
  settings: CounsellingRateCardSettings;
  negotiatedRates: CounsellingCorporateNegotiatedRate[];
  auditLogs: CounsellingRateCardAuditLog[];
  corporateClients: CorporateClient[];
  canEdit: boolean;
  initialSubTab?: 'rate_card' | 'settings';
  onRefresh: () => void;
}

const SERVICE_CATEGORIES: Array<{ value: CounsellingServiceCategory; label: string }> = [
  { value: 'intake', label: 'Intake Session' },
  { value: 'individual', label: 'Individual Counselling' },
  { value: 'tele_counselling', label: 'Tele Counselling' },
  { value: 'onsite_provision', label: 'On-Site Counsellor Provision' },
  { value: 'couple', label: 'Couple Counselling' },
  { value: 'home_visit', label: 'Home Visits' },
  { value: 'family', label: 'Family Counselling' },
  { value: 'group', label: 'Group Counselling / Debriefing' },
  { value: 'training', label: 'Corporate Training' },
  { value: 'personal_development', label: 'Personal Development Groups' },
  { value: 'assessment', label: 'Mental Health / Psychosocial Assessment' },
  { value: 'eap_corporate', label: 'Corporate EAP Programme' },
];

const UNIT_OPTIONS: CounsellingRateUnit[] = ['session', 'hour', 'day', 'individual', 'group', 'programme'];
const BILLING_TERMS: Array<{ value: CounsellingBillingTerm; label: string }> = [
  { value: 'immediate', label: 'Immediate / Pre-Session' },
  { value: 'monthly_invoice', label: 'Monthly Billing (Corporate)' },
  { value: 'upon_completion', label: 'Immediately After Completion (Training)' },
  { value: 'prepaid', label: 'Prepaid Package' },
  { value: 'custom', label: 'Custom Contract Terms' },
];

export const CounsellingRateCardPanel: React.FC<CounsellingRateCardPanelProps> = ({
  facilityId,
  entries,
  settings,
  negotiatedRates,
  auditLogs,
  corporateClients,
  canEdit,
  initialSubTab = 'rate_card',
  onRefresh,
}) => {
  const [subTab, setSubTab] = useState<'rate_card' | 'corporate_rates' | 'settings' | 'audit'>(initialSubTab);
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Add / Edit Service Modal
  const [editingEntry, setEditingEntry] = useState<CounsellingRateCardEntry | null>(null);
  const [showServiceModal, setShowServiceModal] = useState(false);
  const [showPriceConfirmModal, setShowPriceConfirmModal] = useState(false);
  const [svcForm, setSvcForm] = useState({
    service_code: '',
    service_name: '',
    description: '',
    service_category: 'individual' as CounsellingServiceCategory,
    client_type_scope: 'both' as 'individual' | 'corporate' | 'both',
    unit_of_measurement: 'session' as CounsellingRateUnit,
    unit_price_kes: '3500',
    corporate_unit_price_kes: '',
    promotional_price_kes: '',
    promotional_label: '',
    session_duration_label: '1 hour',
    duration_minutes: '60',
    min_participants: '',
    max_participants: '',
    vat_applicable: false,
    vat_rate_percent: '16',
    price_is_vat_inclusive: false,
    facilitation_fee_included: true,
    transport_within_nairobi_included: true,
    transport_outside_nairobi_excluded: true,
    accommodation_outside_nairobi_excluded: true,
    payment_terms: 'immediate' as CounsellingBillingTerm,
    supported_modes: ['physical', 'video', 'phone'] as ConsultationMode[],
    is_active: true,
  });

  // Corporate Negotiated Rate Form
  const [negForm, setNegForm] = useState({
    corporate_client_id: corporateClients[0]?.id || '',
    rate_card_entry_id: entries[0]?.id || '',
    negotiated_price_kes: '',
    notes: '',
  });

  // Settings Draft
  const [settingsDraft, setSettingsDraft] = useState({
    included_items: settings.included_items.join('\n'),
    excluded_items: settings.excluded_items.join('\n'),
    require_payment_before_confirmation: settings.require_payment_before_confirmation,
    allow_client_pre_intake_completion: settings.allow_client_pre_intake_completion,
    billing_arrangements: settings.billing_arrangements,
  });

  const negFormHook = useCreateForm<
    'corporate_client_id' | 'rate_card_entry_id' | 'negotiated_price_kes'
  >();
  const settingsFormHook = useCreateForm<'included_items' | 'excluded_items'>();
  const svcFormHook = useCreateForm<
    'service_code' | 'service_name' | 'unit_price_kes'
  >();

  const notify = (msg: string) => {
    setSuccessMsg(msg);
    emitAppToast(msg, 'success');
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const openCreateModal = () => {
    setEditingEntry(null);
    setSvcForm({
      service_code: `COUN-${String(entries.length + 1).padStart(2, '0')}`,
      service_name: '',
      description: '',
      service_category: 'individual',
      client_type_scope: 'both',
      unit_of_measurement: 'session',
      unit_price_kes: '3500',
      corporate_unit_price_kes: '',
      promotional_price_kes: '',
      promotional_label: '',
      session_duration_label: '1 hour',
      duration_minutes: '60',
      min_participants: '',
      max_participants: '',
      vat_applicable: false,
      vat_rate_percent: '16',
      price_is_vat_inclusive: false,
      facilitation_fee_included: true,
      transport_within_nairobi_included: true,
      transport_outside_nairobi_excluded: true,
      accommodation_outside_nairobi_excluded: true,
      payment_terms: 'immediate',
      supported_modes: ['physical', 'video', 'phone'],
      is_active: true,
    });
    svcFormHook.resetFormState();
    setShowServiceModal(true);
  };

  const openEditModal = (entry: CounsellingRateCardEntry) => {
    setEditingEntry(entry);
    setSvcForm({
      service_code: entry.service_code,
      service_name: entry.service_name,
      description: entry.description || '',
      service_category: entry.service_category,
      client_type_scope: entry.client_type_scope,
      unit_of_measurement: entry.unit_of_measurement,
      unit_price_kes: String(entry.unit_price_kes),
      corporate_unit_price_kes:
        entry.corporate_unit_price_kes !== undefined ? String(entry.corporate_unit_price_kes) : '',
      promotional_price_kes:
        entry.promotional_price_kes !== undefined ? String(entry.promotional_price_kes) : '',
      promotional_label: entry.promotional_label || '',
      session_duration_label: entry.session_duration_label,
      duration_minutes: String(entry.duration_minutes),
      min_participants: entry.min_participants !== undefined ? String(entry.min_participants) : '',
      max_participants: entry.max_participants !== undefined ? String(entry.max_participants) : '',
      vat_applicable: entry.tax_config.vat_applicable,
      vat_rate_percent: String(entry.tax_config.vat_rate_percent),
      price_is_vat_inclusive: entry.tax_config.price_is_vat_inclusive,
      facilitation_fee_included: entry.transport_accommodation_config.facilitation_fee_included,
      transport_within_nairobi_included: entry.transport_accommodation_config.transport_within_nairobi_included,
      transport_outside_nairobi_excluded: entry.transport_accommodation_config.transport_outside_nairobi_excluded,
      accommodation_outside_nairobi_excluded: entry.transport_accommodation_config.accommodation_outside_nairobi_excluded,
      payment_terms: entry.payment_terms,
      supported_modes: entry.supported_modes,
      is_active: entry.is_active,
    });
    svcFormHook.resetFormState();
    setShowServiceModal(true);
  };

  const handleImportDefaults = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await api.importDefaultCounsellingRateCard(facilityId);
      notify(
        res.imported_count > 0
          ? `Imported ${res.imported_count} Counselling Corporate Rate Card services cleanly.`
          : 'All 15 baseline Corporate Rate Card services are already configured for this centre.'
      );
      onRefresh();
    } catch (err: any) {
      const friendly = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(friendly);
      emitAppToast(friendly, 'error');
    } finally {
      setBusy(false);
    }
  };

  const buildPayload = () => ({
    service_code: svcForm.service_code,
    service_name: svcForm.service_name,
    description: svcForm.description,
    service_category: svcForm.service_category,
    client_type_scope: svcForm.client_type_scope,
    unit_of_measurement: svcForm.unit_of_measurement,
    unit_price_kes: Number(svcForm.unit_price_kes),
    corporate_unit_price_kes: svcForm.corporate_unit_price_kes ? Number(svcForm.corporate_unit_price_kes) : undefined,
    promotional_price_kes: svcForm.promotional_price_kes ? Number(svcForm.promotional_price_kes) : undefined,
    promotional_label: svcForm.promotional_label || undefined,
    session_duration_label: svcForm.session_duration_label,
    duration_minutes: Number(svcForm.duration_minutes || 60),
    min_participants: svcForm.min_participants ? Number(svcForm.min_participants) : undefined,
    max_participants: svcForm.max_participants ? Number(svcForm.max_participants) : undefined,
    tax_config: {
      vat_applicable: svcForm.vat_applicable,
      vat_rate_percent: Number(svcForm.vat_rate_percent || 16),
      tax_label: svcForm.vat_applicable ? `VAT ${svcForm.vat_rate_percent}%` : 'VAT Exclusive',
      price_is_vat_inclusive: svcForm.price_is_vat_inclusive,
    },
    transport_accommodation_config: {
      facilitation_fee_included: svcForm.facilitation_fee_included,
      transport_within_nairobi_included: svcForm.transport_within_nairobi_included,
      transport_outside_nairobi_excluded: svcForm.transport_outside_nairobi_excluded,
      accommodation_outside_nairobi_excluded: svcForm.accommodation_outside_nairobi_excluded,
    },
    payment_terms: svcForm.payment_terms,
    supported_modes: svcForm.supported_modes,
    is_active: svcForm.is_active,
  });

  const handleSaveService = async (e: React.FormEvent, priceConfirmed = false) => {
    e.preventDefault();
    setErrorMsg(null);

    const valid = svcFormHook.validateFields([
      { field: 'service_code', value: svcForm.service_code, required: true },
      { field: 'service_name', value: svcForm.service_name, required: true },
      {
        field: 'unit_price_kes',
        value: svcForm.unit_price_kes,
        required: true,
        custom: (v) => (Number(v) < 0 || Number.isNaN(Number(v)) ? 'Enter a valid KES amount' : null),
      },
    ]);
    if (!valid) return;

    if (editingEntry) {
      const priceChanged =
        Number(svcForm.unit_price_kes) !== editingEntry.unit_price_kes ||
        (svcForm.corporate_unit_price_kes ? Number(svcForm.corporate_unit_price_kes) : undefined) !== editingEntry.corporate_unit_price_kes ||
        (svcForm.promotional_price_kes ? Number(svcForm.promotional_price_kes) : undefined) !== editingEntry.promotional_price_kes;

      if (priceChanged && !priceConfirmed) {
        setShowPriceConfirmModal(true);
        return;
      }
    }

    await svcFormHook.runSubmit(async () => {
      const payload = buildPayload();
      if (editingEntry) {
        await api.updateCounsellingRateCardEntry(facilityId, editingEntry.id, {
          ...payload,
          price_change_confirmed: priceConfirmed,
        });
        notify(`Updated "${svcForm.service_name}". Existing confirmed bookings retain their locked rates.`);
      } else {
        await api.createCounsellingRateCardEntry(facilityId, payload);
        notify(`Added "${svcForm.service_name}" to rate card.`);
      }
      setShowPriceConfirmModal(false);
      setShowServiceModal(false);
      svcFormHook.resetFormState();
      onRefresh();
    });
  };

  const handleToggleActive = async (entry: CounsellingRateCardEntry) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await api.updateCounsellingRateCardEntry(facilityId, entry.id, { is_active: !entry.is_active });
      notify(`${entry.is_active ? 'Deactivated' : 'Activated'} "${entry.service_name}".`);
      onRefresh();
    } catch (err: any) {
      const friendly = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(friendly);
      emitAppToast(friendly, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleArchiveOrDelete = async (entry: CounsellingRateCardEntry) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      if (entry.has_transactions) {
        await api.archiveCounsellingRateCardEntry(facilityId, entry.id);
        notify(`Archived "${entry.service_name}" (historical booking snapshots preserved).`);
      } else {
        await api.deleteCounsellingRateCardEntry(facilityId, entry.id);
        notify(`Deleted unused service "${entry.service_name}".`);
      }
      onRefresh();
    } catch (err: any) {
      const friendly = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(friendly);
      emitAppToast(friendly, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    await settingsFormHook.runSubmit(async () => {
      await api.updateCounsellingRateCardSettings(facilityId, {
        included_items: settingsDraft.included_items.split('\n').map((s) => s.trim()).filter(Boolean),
        excluded_items: settingsDraft.excluded_items.split('\n').map((s) => s.trim()).filter(Boolean),
        require_payment_before_confirmation: settingsDraft.require_payment_before_confirmation,
        allow_client_pre_intake_completion: settingsDraft.allow_client_pre_intake_completion,
        billing_arrangements: settingsDraft.billing_arrangements,
      });
      notify('Rate card conditions, billing arrangements, and workflow policies saved.');
      onRefresh();
    });
  };

  const handleSaveNegotiatedRate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const valid = negFormHook.validateFields([
      { field: 'corporate_client_id', value: negForm.corporate_client_id, required: true },
      { field: 'rate_card_entry_id', value: negForm.rate_card_entry_id, required: true },
      {
        field: 'negotiated_price_kes',
        value: negForm.negotiated_price_kes,
        required: true,
        custom: (v) => (Number(v) < 0 || Number.isNaN(Number(v)) ? 'Enter a valid KES amount' : null),
      },
    ]);
    if (!valid) return;

    await negFormHook.runSubmit(async () => {
      await api.upsertCounsellingNegotiatedRate(facilityId, {
        corporate_client_id: negForm.corporate_client_id,
        rate_card_entry_id: negForm.rate_card_entry_id,
        negotiated_price_kes: Number(negForm.negotiated_price_kes),
        notes: negForm.notes,
      });
      notify('Corporate negotiated rate saved.');
      setNegForm((prev) => ({ ...prev, negotiated_price_kes: '', notes: '' }));
      negFormHook.resetFormState();
      onRefresh();
    });
  };

  const filteredEntries = entries.filter((e) => {
    if (!showArchived && e.is_archived) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        e.service_name.toLowerCase().includes(q) ||
        e.service_code.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-5">
      {/* Sub-navigation & Actions */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'rate_card', label: `Dynamic Rate Card (${entries.filter((e) => !e.is_archived).length})` },
            { id: 'corporate_rates', label: `Corporate Negotiated Rates (${negotiatedRates.length})` },
            { id: 'settings', label: 'Pricing Conditions & Policies' },
            { id: 'audit', label: `Audit Log (${auditLogs.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as any)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === tab.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleImportDefaults}
              className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Import 15-Service Corporate Rate Card</span>
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Counselling Service</span>
            </button>
          </div>
        )}
      </div>

      <FormBannerError message={errorMsg} onDismiss={() => setErrorMsg(null)} />
      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* TAB 1: DYNAMIC RATE CARD TABLE */}
      {subTab === 'rate_card' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search service code, counselling service, or description..."
              className="w-full sm:max-w-sm px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            />
            <label className="flex items-center gap-2 text-slate-600 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Show Archived Services</span>
            </label>
          </div>

          {filteredEntries.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3 text-xs">
              <FileSpreadsheet className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-900">No Counselling Rate Card Services Configured</p>
              <p className="text-slate-500 max-w-md mx-auto">
                Import the initial 15-service Corporate Rate Card configuration or add custom counselling, assessment, and corporate wellness services for this centre.
              </p>
              {canEdit && (
                <button
                  type="button"
                  onClick={handleImportDefaults}
                  className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer"
                >
                  Import Initial 15 Services Now
                </button>
              )}
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4">Code &amp; Service</th>
                      <th className="py-3 px-4">Unit &amp; Duration</th>
                      <th className="py-3 px-4 text-right">Standard (KES)</th>
                      <th className="py-3 px-4 text-right">Corporate / Promo</th>
                      <th className="py-3 px-4">Billing &amp; Scope</th>
                      <th className="py-3 px-4">Status</th>
                      {canEdit && <th className="py-3 px-4 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredEntries.map((entry) => (
                      <tr key={entry.id} className="hover:bg-slate-50/70 align-top">
                        <td className="py-3 px-4 max-w-xs">
                          <div className="font-mono text-[11px] text-slate-500">{entry.service_code}</div>
                          <div className="font-bold text-slate-900">{entry.service_name}</div>
                          {entry.description && (
                            <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{entry.description}</p>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-semibold text-slate-800 capitalize">Per {entry.unit_of_measurement}</div>
                          <div className="text-[11px] text-slate-500">{entry.session_duration_label}</div>
                          {entry.max_participants && (
                            <div className="text-[11px] text-slate-500">Max {entry.max_participants} participants</div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          KES {entry.unit_price_kes.toLocaleString()}
                          <div className="text-[10px] font-normal text-slate-500">{entry.tax_config.tax_label}</div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          {entry.corporate_unit_price_kes !== undefined ? (
                            <div className="text-slate-800 font-semibold">
                              Corp: KES {entry.corporate_unit_price_kes.toLocaleString()}
                            </div>
                          ) : (
                            <div className="text-slate-400">Standard rate</div>
                          )}
                          {entry.promotional_price_kes !== undefined && (
                            <div className="text-emerald-700 font-semibold text-[11px]">
                              Promo: KES {entry.promotional_price_kes.toLocaleString()}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-800 capitalize">
                            {entry.payment_terms.replace(/_/g, ' ')}
                          </div>
                          <div className="text-[11px] text-slate-500 capitalize">
                            Scope: {entry.client_type_scope} · {entry.supported_modes.join(', ')}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div
                            className={`text-[11px] font-bold uppercase ${
                              entry.is_archived
                                ? 'text-slate-400'
                                : entry.is_active
                                  ? 'text-emerald-700'
                                  : 'text-amber-700'
                            }`}
                          >
                            {entry.is_archived ? 'Archived' : entry.is_active ? 'Active' : 'Inactive'}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {entry.has_transactions ? 'Has transactions' : 'Unused'}
                          </div>
                        </td>
                        {canEdit && (
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {!entry.is_archived && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(entry)}
                                    className="px-2 py-1 border border-slate-200 rounded-md hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer inline-flex items-center gap-1"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                    <span>Edit</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleActive(entry)}
                                    className="px-2 py-1 border border-slate-200 rounded-md hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                                  >
                                    {entry.is_active ? 'Deactivate' : 'Activate'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleArchiveOrDelete(entry)}
                                    className="px-2 py-1 border border-rose-200 text-rose-700 hover:bg-rose-50 rounded-md font-semibold cursor-pointer inline-flex items-center gap-1"
                                    title={entry.has_transactions ? 'Archive service (used in transactions)' : 'Delete unused service'}
                                  >
                                    {entry.has_transactions ? <Archive className="w-3 h-3" /> : <Trash2 className="w-3 h-3" />}
                                    <span>{entry.has_transactions ? 'Archive' : 'Delete'}</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Included / Excluded / Billing Terms Summary */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Included in Pricing</p>
              <ul className="space-y-1 text-slate-700">
                {settings.included_items.map((item) => (
                  <li key={item}>· {item}</li>
                ))}
              </ul>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700">Excluded / Separate Billing</p>
              <ul className="space-y-1 text-slate-700">
                {settings.excluded_items.map((item) => (
                  <li key={item}>· {item}</li>
                ))}
              </ul>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">Billing Arrangements</p>
              <ul className="space-y-1 text-slate-700">
                {settings.billing_arrangements.map((b) => (
                  <li key={b.category_label}>
                    <strong>{b.category_label}:</strong> {b.description}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CORPORATE NEGOTIATED RATES */}
      {subTab === 'corporate_rates' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-xs">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 font-bold text-slate-900 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-emerald-600" />
              <span>Corporate Negotiated Counselling Rates</span>
            </div>
            {negotiatedRates.length === 0 ? (
              <div className="p-8 text-center text-slate-500">No negotiated corporate rates configured yet.</div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                    <th className="py-2.5 px-4">Corporate Client</th>
                    <th className="py-2.5 px-4">Service</th>
                    <th className="py-2.5 px-4 text-right">Standard</th>
                    <th className="py-2.5 px-4 text-right">Negotiated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {negotiatedRates.map((nr) => (
                    <tr key={nr.id}>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{nr.corporate_client_name}</td>
                      <td className="py-2.5 px-4 text-slate-700">{nr.service_name}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500">
                        KES {nr.standard_price_kes.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-emerald-700">
                        KES {nr.negotiated_price_kes.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {canEdit && (
            <form
              ref={negFormHook.formRef}
              noValidate
              onSubmit={handleSaveNegotiatedRate}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
            >
              <h4 className="font-bold text-slate-900 text-sm">Set Negotiated Corporate Rate</h4>
              <FormBannerError
                message={negFormHook.fieldErrors.form}
                onDismiss={() => negFormHook.clearFieldError('form')}
              />
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Corporate Client</label>
                <select
                  name="corporate_client_id"
                  value={negForm.corporate_client_id}
                  onChange={(e) => {
                    setNegForm((p) => ({ ...p, corporate_client_id: e.target.value }));
                    negFormHook.clearFieldError('corporate_client_id');
                  }}
                  className={getInputErrorClass(
                    Boolean(negFormHook.fieldErrors.corporate_client_id),
                    'w-full px-3 py-2 border rounded-lg bg-white'
                  )}
                >
                  <option value="">Select corporate client...</option>
                  {corporateClients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.organization_name}
                    </option>
                  ))}
                </select>
                <FormFieldError message={negFormHook.fieldErrors.corporate_client_id} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Counselling Service</label>
                <select
                  name="rate_card_entry_id"
                  value={negForm.rate_card_entry_id}
                  onChange={(e) => {
                    setNegForm((p) => ({ ...p, rate_card_entry_id: e.target.value }));
                    negFormHook.clearFieldError('rate_card_entry_id');
                  }}
                  className={getInputErrorClass(
                    Boolean(negFormHook.fieldErrors.rate_card_entry_id),
                    'w-full px-3 py-2 border rounded-lg bg-white'
                  )}
                >
                  <option value="">Select service...</option>
                  {entries.filter((e) => !e.is_archived).map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.service_name} (KES {e.unit_price_kes.toLocaleString()})
                    </option>
                  ))}
                </select>
                <FormFieldError message={negFormHook.fieldErrors.rate_card_entry_id} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Negotiated Unit Price (KES)</label>
                <input
                  type="number"
                  name="negotiated_price_kes"
                  min={0}
                  value={negForm.negotiated_price_kes}
                  onChange={(e) => {
                    setNegForm((p) => ({ ...p, negotiated_price_kes: e.target.value }));
                    negFormHook.clearFieldError('negotiated_price_kes');
                  }}
                  className={getInputErrorClass(
                    Boolean(negFormHook.fieldErrors.negotiated_price_kes),
                    'w-full px-3 py-2 border rounded-lg font-mono'
                  )}
                />
                <FormFieldError message={negFormHook.fieldErrors.negotiated_price_kes} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Contract Notes</label>
                <input
                  type="text"
                  value={negForm.notes}
                  onChange={(e) => setNegForm((p) => ({ ...p, notes: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  placeholder="Optional SLA / MOU ref"
                />
              </div>
              <div className="w-full [&>div]:items-stretch">
                <FormSubmitButton
                  isSubmitting={negFormHook.isSubmitting}
                  isSlow={negFormHook.isSlow}
                  label="Save Negotiated Rate"
                  loadingLabel="Saving..."
                  className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-60"
                />
              </div>
            </form>
          )}
        </div>
      )}

      {/* TAB 3: PRICING CONDITIONS & WORKFLOW POLICIES */}
      {subTab === 'settings' && (
        <form
          ref={settingsFormHook.formRef}
          noValidate
          onSubmit={handleSaveSettings}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 text-xs"
        >
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
            <SlidersHorizontal className="w-4 h-4 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Pricing Conditions, Billing Arrangements &amp; Intake Workflow Rules
            </h3>
          </div>
          <FormBannerError
            message={settingsFormHook.fieldErrors.form}
            onDismiss={() => settingsFormHook.clearFieldError('form')}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Included in Pricing (one per line)</label>
              <textarea
                rows={4}
                value={settingsDraft.included_items}
                onChange={(e) => setSettingsDraft((p) => ({ ...p, included_items: e.target.value }))}
                disabled={!canEdit}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Excluded from Pricing (one per line)</label>
              <textarea
                rows={4}
                value={settingsDraft.excluded_items}
                onChange={(e) => setSettingsDraft((p) => ({ ...p, excluded_items: e.target.value }))}
                disabled={!canEdit}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <label className="flex items-start gap-2.5 p-3 border border-slate-200 rounded-lg cursor-pointer">
              <input
                type="checkbox"
                checked={settingsDraft.require_payment_before_confirmation}
                onChange={(e) =>
                  setSettingsDraft((p) => ({ ...p, require_payment_before_confirmation: e.target.checked }))
                }
                disabled={!canEdit}
                className="mt-0.5"
              />
              <div>
                <div className="font-bold text-slate-900">Require Payment Before Booking Confirmation</div>
                <div className="text-slate-500">
                  Blocks confirming individual counselling bookings until payment is verified (corporate monthly billing exempt).
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3 border border-slate-200 rounded-lg cursor-pointer">
              <input
                type="checkbox"
                checked={settingsDraft.allow_client_pre_intake_completion}
                onChange={(e) =>
                  setSettingsDraft((p) => ({ ...p, allow_client_pre_intake_completion: e.target.checked }))
                }
                disabled={!canEdit}
                className="mt-0.5"
              />
              <div>
                <div className="font-bold text-slate-900">Allow Client Pre-Intake Form Completion</div>
                <div className="text-slate-500">
                  Permits verified clients to pre-fill demographic &amp; background intake sections ahead of the Intake Counsellor interview.
                </div>
              </div>
            </label>
          </div>

          {canEdit && (
            <div className="flex justify-end">
              <FormSubmitButton
                isSubmitting={settingsFormHook.isSubmitting}
                isSlow={settingsFormHook.isSlow}
                label="Save Pricing & Workflow Policies"
                loadingLabel="Saving..."
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold cursor-pointer inline-flex items-center gap-2 disabled:opacity-60"
              />
            </div>
          )}
        </form>
      )}

      {/* TAB 4: AUDIT LOG */}
      {subTab === 'audit' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden text-xs">
          <div className="px-5 py-3.5 border-b border-slate-200 font-bold text-slate-900 flex items-center gap-2">
            <History className="w-4 h-4 text-slate-600" />
            <span>Rate Card Price &amp; Configuration Audit Log</span>
          </div>
          {auditLogs.length === 0 ? (
            <div className="p-8 text-center text-slate-500">No rate card modifications recorded yet.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <div key={log.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">
                      {log.action} {log.service_name ? `· ${log.service_name}` : ''}
                    </div>
                    <div className="text-slate-600">{log.changes_summary}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      By {log.actor_name} ({log.actor_role})
                    </div>
                  </div>
                  <div className="font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                    {log.timestamp.slice(0, 19).replace('T', ' ')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ADD / EDIT SERVICE MODAL */}
      {showServiceModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingEntry ? `Edit Service: ${editingEntry.service_name}` : 'Add Counselling Rate Card Service'}
              </h3>
              <button type="button" onClick={() => setShowServiceModal(false)} className="text-slate-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              ref={svcFormHook.formRef}
              noValidate
              onSubmit={(e) => handleSaveService(e, false)}
              className="space-y-3"
            >
              <FormBannerError
                message={svcFormHook.fieldErrors.form}
                onDismiss={() => svcFormHook.clearFieldError('form')}
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Service Code</label>
                  <input
                    type="text"
                    name="service_code"
                    value={svcForm.service_code}
                    onChange={(e) => {
                      setSvcForm((p) => ({ ...p, service_code: e.target.value }));
                      svcFormHook.clearFieldError('service_code');
                    }}
                    className={getInputErrorClass(
                      Boolean(svcFormHook.fieldErrors.service_code),
                      'w-full px-3 py-2 border rounded-lg font-mono'
                    )}
                  />
                  <FormFieldError message={svcFormHook.fieldErrors.service_code} />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Service Name</label>
                  <input
                    type="text"
                    name="service_name"
                    value={svcForm.service_name}
                    onChange={(e) => {
                      setSvcForm((p) => ({ ...p, service_name: e.target.value }));
                      svcFormHook.clearFieldError('service_name');
                    }}
                    className={getInputErrorClass(
                      Boolean(svcFormHook.fieldErrors.service_name),
                      'w-full px-3 py-2 border rounded-lg'
                    )}
                  />
                  <FormFieldError message={svcFormHook.fieldErrors.service_name} />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Service Description</label>
                <textarea
                  rows={2}
                  value={svcForm.description}
                  onChange={(e) => setSvcForm((p) => ({ ...p, description: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={svcForm.service_category}
                    onChange={(e) => setSvcForm((p) => ({ ...p, service_category: e.target.value as any }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {SERVICE_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Charge Unit</label>
                  <select
                    value={svcForm.unit_of_measurement}
                    onChange={(e) => setSvcForm((p) => ({ ...p, unit_of_measurement: e.target.value as any }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {UNIT_OPTIONS.map((u) => (
                      <option key={u} value={u}>
                        Per {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Client Scope</label>
                  <select
                    value={svcForm.client_type_scope}
                    onChange={(e) => setSvcForm((p) => ({ ...p, client_type_scope: e.target.value as any }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="both">Both Individual &amp; Corporate</option>
                    <option value="individual">Individual Only</option>
                    <option value="corporate">Corporate Only</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Standard Price (KES)</label>
                  <input
                    type="number"
                    name="unit_price_kes"
                    min={0}
                    value={svcForm.unit_price_kes}
                    onChange={(e) => {
                      setSvcForm((p) => ({ ...p, unit_price_kes: e.target.value }));
                      svcFormHook.clearFieldError('unit_price_kes');
                    }}
                    className={getInputErrorClass(
                      Boolean(svcFormHook.fieldErrors.unit_price_kes),
                      'w-full px-3 py-2 border rounded-lg font-mono'
                    )}
                  />
                  <FormFieldError message={svcFormHook.fieldErrors.unit_price_kes} />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Corporate Price (KES)</label>
                  <input
                    type="number"
                    min={0}
                    value={svcForm.corporate_unit_price_kes}
                    onChange={(e) => setSvcForm((p) => ({ ...p, corporate_unit_price_kes: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    placeholder="Optional override"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Promotional Price (KES)</label>
                  <input
                    type="number"
                    min={0}
                    value={svcForm.promotional_price_kes}
                    onChange={(e) => setSvcForm((p) => ({ ...p, promotional_price_kes: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    placeholder="Optional promo"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Duration Label</label>
                  <input
                    type="text"
                    value={svcForm.session_duration_label}
                    onChange={(e) => setSvcForm((p) => ({ ...p, session_duration_label: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Max Participants</label>
                  <input
                    type="number"
                    min={1}
                    value={svcForm.max_participants}
                    onChange={(e) => setSvcForm((p) => ({ ...p, max_participants: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    placeholder="Optional"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Billing / Payment Terms</label>
                  <select
                    value={svcForm.payment_terms}
                    onChange={(e) => setSvcForm((p) => ({ ...p, payment_terms: e.target.value as any }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {BILLING_TERMS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={svcForm.vat_applicable}
                    onChange={(e) => setSvcForm((p) => ({ ...p, vat_applicable: e.target.checked }))}
                  />
                  <span>VAT Applicable (16%)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={svcForm.transport_within_nairobi_included}
                    onChange={(e) =>
                      setSvcForm((p) => ({ ...p, transport_within_nairobi_included: e.target.checked }))
                    }
                  />
                  <span>Transport Within Nairobi Included</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowServiceModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={svcFormHook.isSubmitting}
                  isSlow={svcFormHook.isSlow}
                  label={editingEntry ? 'Save Service Updates' : 'Create Service'}
                  loadingLabel="Saving..."
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold cursor-pointer inline-flex items-center gap-2 disabled:opacity-60"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRICE UPDATE CONFIRMATION MODAL */}
      {showPriceConfirmModal && editingEntry && (
        <div className="fixed inset-0 z-[60] bg-slate-950/75 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-slate-900">Confirm Rate Card Price Change</h4>
                <p className="text-slate-600 leading-relaxed">
                  You are changing <strong>{editingEntry.service_name}</strong> from{' '}
                  <strong className="font-mono">KES {editingEntry.unit_price_kes.toLocaleString()}</strong> to{' '}
                  <strong className="font-mono">KES {Number(svcForm.unit_price_kes).toLocaleString()}</strong>.
                </p>
                <p className="text-emerald-800 font-medium">
                  Existing confirmed bookings and issued invoices retain their original locked pricing snapshot. This change applies only to future bookings.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowPriceConfirmModal(false)}
                className="px-3.5 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
              >
                Go Back
              </button>
              <FormSubmitButton
                type="button"
                isSubmitting={svcFormHook.isSubmitting}
                isSlow={svcFormHook.isSlow}
                onClick={() => handleSaveService({ preventDefault: () => {} } as any, true)}
                label="Confirm & Update Future Rate"
                loadingLabel="Updating..."
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold cursor-pointer inline-flex items-center gap-2 disabled:opacity-60"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
