import React, { useEffect, useState } from 'react';
import {
  Building,
  Users,
  FileSpreadsheet,
  CreditCard,
  Plus,
  Search,
  Upload,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Receipt,
  BarChart3,
  Trash2,
  Edit3,
  ShieldCheck,
  RefreshCw,
  HeartHandshake,
} from 'lucide-react';
import {
  CorporateClient,
  CorporateInvoice,
  CorporateMember,
  CorporatePayment,
  CorporateServiceCategory,
  CorporateServiceEntitlement,
  CorporateTransaction,
  CorporateWellnessPackage,
  FacilityTypeCode,
} from '../../types';
import { api } from '../../services/api';
import { CorporateClientPortalView } from '../finance/CorporateClientPortalView';
import {
  useCreateForm,
  FRIENDLY_FORM_ERRORS,
  phonesMatchKenyan,
  emitAppToast,
  sanitizeFriendlyErrorMessage,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface CorporateManagementViewProps {
  facilityId: string;
  facilityName: string;
  facilityType?: FacilityTypeCode;
  initialSubTab?: 'clients' | 'members' | 'billing' | 'analytics' | 'wellness' | 'portal';
  onOpenSubscription?: () => void;
}

const SERVICE_CATEGORY_LABELS: Array<{ value: CorporateServiceCategory; label: string }> = [
  { value: 'all_services', label: 'All Facility Services' },
  { value: 'consultations', label: 'Healthcare Consultations' },
  { value: 'prescription_medicines', label: 'Prescription Medicines' },
  { value: 'otc_medicines', label: 'OTC Medicines & Wellness' },
  { value: 'diagnostics', label: 'Diagnostics & Screening' },
  { value: 'delivery', label: 'Courier Delivery Fees' },
];

export const CorporateManagementView: React.FC<CorporateManagementViewProps> = ({
  facilityId,
  facilityName,
  facilityType = 'pharmacy',
  initialSubTab = 'clients',
  onOpenSubscription,
}) => {
  const [subTab, setSubTab] = useState<'clients' | 'members' | 'billing' | 'analytics' | 'wellness' | 'portal'>(initialSubTab);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [clients, setClients] = useState<
    Array<
      CorporateClient & {
        members_count: number;
        active_members_count: number;
        entitlements: CorporateServiceEntitlement[];
        available_credit_kes: number;
      }
    >
  >([]);
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [members, setMembers] = useState<CorporateMember[]>([]);
  const [transactions, setTransactions] = useState<CorporateTransaction[]>([]);
  const [invoices, setInvoices] = useState<CorporateInvoice[]>([]);
  const [payments, setPayments] = useState<CorporatePayment[]>([]);
  const [analytics, setAnalytics] = useState<{ summary: any; by_organization: any[] } | null>(null);
  const [wellnessPackages, setWellnessPackages] = useState<CorporateWellnessPackage[]>([]);
  const [utilizationReport, setUtilizationReport] = useState<{
    k_anonymity_threshold: number;
    privacy_guarantee: string;
    generated_at: string;
    organizations: Array<{
      corporate_client_id: string;
      organization_name: string;
      status: string;
      enrolled_employees: number | string;
      active_employees: number | string;
      utilizing_employees: number | string;
      k_anonymity_suppressed: boolean;
      suppression_threshold: number;
      suppression_notice: string;
      total_corporate_spend_kes: number;
      credit_limit_kes: number;
      current_balance_kes: number;
      active_wellness_packages_count: number;
      service_utilization_breakdown: Array<{
        service_category: string;
        sessions_count: number | string;
        total_covered_kes: number | string;
        suppressed: boolean;
      }>;
    }>;
  } | null>(null);
  const [showWellnessModal, setShowWellnessModal] = useState(false);
  const [wellnessForm, setWellnessForm] = useState({
    corporate_client_id: '',
    package_name: '',
    annual_benefit_per_employee_kes: '15000',
    sessions_per_employee: '6',
    cohort_department: '',
    covered_services: ['consultations', 'diagnostics'],
  });

  // Filters
  const [memberSearch, setMemberSearch] = useState('');
  const [memberStatusFilter, setMemberStatusFilter] = useState<'all' | 'active' | 'suspended' | 'expired'>('all');
  const [monthFilter, setMonthFilter] = useState('');

  // Modals / Drawers
  const [showClientModal, setShowClientModal] = useState(false);
  const [clientForm, setClientForm] = useState({
    organization_name: '',
    registration_number: '',
    contact_person: '',
    corporate_email: '',
    corporate_phone: '',
    billing_address: '',
    billing_contact: '',
    payment_terms: 'Net 30',
    credit_limit_kes: '250000',
    effective_date: new Date().toISOString().slice(0, 10),
    contract_attachment_name: '',
    contract_attachment_data_url: '',
    coverage_percentage: '100',
    agreed_consultation_rate: '',
    authorized_category: facilityType === 'professional_centre' ? ('consultations' as CorporateServiceCategory) : ('all_services' as CorporateServiceCategory),
  });

  const [showEntitlementModal, setShowEntitlementModal] = useState(false);
  const [entitlementDraft, setEntitlementDraft] = useState<Partial<CorporateServiceEntitlement>[]>([]);

  const [showMemberModal, setShowMemberModal] = useState(false);
  const [memberForm, setMemberForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    employee_member_number: '',
    department: '',
    benefit_limit_kes: '',
    start_date: new Date().toISOString().slice(0, 10),
    expiry_date: '',
    authorized_services: ['all_services'] as CorporateServiceCategory[],
  });

  const [showCsvModal, setShowCsvModal] = useState(false);
  const [csvText, setCsvText] = useState(
    'full_name,phone,email,employee_member_number,department,benefit_limit_kes,expiry_date,authorized_services\n'
  );

  const [showPaymentModal, setShowPaymentModal] = useState<CorporateInvoice | null>(null);
  const [paymentForm, setPaymentForm] = useState({
    amount_kes: '',
    payment_method: 'bank_transfer' as CorporatePayment['payment_method'],
    payment_reference: '',
    notes: '',
  });

  const clientFormHook = useCreateForm<
    'organization_name' | 'contact_person' | 'corporate_email' | 'corporate_phone' | 'credit_limit_kes'
  >({ identifierLabel: 'Organization' });
  const memberFormHook = useCreateForm<'full_name' | 'phone' | 'email' | 'employee_member_number'>({
    identifierLabel: 'Employee / Member ID',
  });
  const paymentFormHook = useCreateForm<'amount_kes' | 'payment_reference'>({
    identifierLabel: 'Transaction Reference',
  });
  const wellnessFormHook = useCreateForm<'corporate_client_id' | 'package_name'>({
    identifierLabel: 'Package',
  });
  const entitlementHook = useCreateForm<string>({ identifierLabel: 'Entitlement' });
  const csvHook = useCreateForm<'csv_text'>({ identifierLabel: 'CSV Import' });

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const loadAll = async () => {
    if (!facilityId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [clientsRes, txRes, invRes, anaRes] = await Promise.all([
        api.getCorporateClients(facilityId),
        api.getCorporateTransactions({ facility_id: facilityId, month: monthFilter || undefined }),
        api.getCorporateInvoices(facilityId),
        api.getCorporateAnalytics({ facility_id: facilityId, month: monthFilter || undefined }),
      ]);
      setClients(clientsRes.clients || []);
      setTransactions(txRes.transactions || []);
      setInvoices(invRes.invoices || []);
      setPayments(invRes.payments || []);
      setAnalytics(anaRes);

      const firstId = selectedClientId && clientsRes.clients.some((c) => c.id === selectedClientId)
        ? selectedClientId
        : clientsRes.clients[0]?.id || '';
      setSelectedClientId(firstId);
      if (firstId) {
        const memRes = await api.getCorporateMembers(firstId, {
          status: memberStatusFilter !== 'all' ? memberStatusFilter : undefined,
          search: memberSearch || undefined,
        });
        setMembers(memRes.members || []);
      } else {
        setMembers([]);
      }

      if (facilityType === 'professional_centre') {
        await Promise.all([
          api
            .getCorporateWellnessPackages(facilityId)
            .then((res) => setWellnessPackages(res.packages || []))
            .catch(() => {}),
          api
            .getCorporateUtilizationReport(facilityId)
            .then((res) => setUtilizationReport(res))
            .catch(() => {}),
        ]);
      }
    } catch (err: any) {
      setErrorMsg(sanitizeFriendlyErrorMessage(err?.message) || 'Failed to load corporate client workspace.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [facilityId, monthFilter]);

  useEffect(() => {
    if (!selectedClientId) {
      setMembers([]);
      return;
    }
    api
      .getCorporateMembers(selectedClientId, {
        status: memberStatusFilter !== 'all' ? memberStatusFilter : undefined,
        search: memberSearch || undefined,
      })
      .then((res) => setMembers(res.members || []))
      .catch(() => {});
  }, [selectedClientId, memberStatusFilter, memberSearch]);

  const selectedClient = clients.find((c) => c.id === selectedClientId) || null;

  const notifySuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const ok = clientFormHook.validateFields([
      { field: 'organization_name', value: clientForm.organization_name, required: true },
      { field: 'contact_person', value: clientForm.contact_person, required: true },
      { field: 'corporate_email', value: clientForm.corporate_email, required: true, type: 'email' },
      { field: 'corporate_phone', value: clientForm.corporate_phone, required: true, type: 'phone' },
      {
        field: 'credit_limit_kes',
        value: clientForm.credit_limit_kes,
        required: true,
        custom: (val) => (Number(val) < 0 ? 'Credit limit cannot be negative' : null),
      },
    ]);
    if (!ok) return;

    const cleanOrg = clientForm.organization_name.trim().toLowerCase();
    const cleanEmail = clientForm.corporate_email.trim().toLowerCase();
    if (clients.some((c) => c.organization_name.trim().toLowerCase() === cleanOrg)) {
      clientFormHook.failField('organization_name', FRIENDLY_FORM_ERRORS.duplicateIdentifier('Organization'));
      return;
    }
    if (clients.some((c) => phonesMatchKenyan(c.corporate_phone, clientForm.corporate_phone))) {
      clientFormHook.failField('corporate_phone', FRIENDLY_FORM_ERRORS.DUPLICATE_PHONE);
      return;
    }
    if (clients.some((c) => (c.corporate_email || '').trim().toLowerCase() === cleanEmail)) {
      clientFormHook.failField('corporate_email', FRIENDLY_FORM_ERRORS.DUPLICATE_EMAIL);
      return;
    }

    await clientFormHook.runSubmit(
      async () => {
        const pct = Math.min(100, Math.max(0, Number(clientForm.coverage_percentage) || 100));
        const res = await api.createCorporateClient({
          facility_id: facilityId,
          organization_name: clientForm.organization_name.trim(),
          registration_number: clientForm.registration_number.trim(),
          contact_person: clientForm.contact_person.trim(),
          corporate_email: clientForm.corporate_email.trim(),
          corporate_phone: clientForm.corporate_phone.trim(),
          billing_address: clientForm.billing_address.trim(),
          billing_contact: clientForm.billing_contact.trim(),
          payment_terms: clientForm.payment_terms,
          credit_limit_kes: Number(clientForm.credit_limit_kes) || 0,
          effective_date: clientForm.effective_date,
          contract_attachment_name: clientForm.contract_attachment_name || undefined,
          contract_attachment_data_url: clientForm.contract_attachment_data_url || undefined,
          entitlements: [
            {
              service_category: clientForm.authorized_category,
              is_authorized: true,
              coverage_percentage: pct,
              agreed_rate_kes: clientForm.agreed_consultation_rate
                ? Number(clientForm.agreed_consultation_rate)
                : undefined,
            },
          ],
        });
        setShowClientModal(false);
        clientFormHook.resetFormState();
        setClientForm({
          organization_name: '',
          registration_number: '',
          contact_person: '',
          corporate_email: '',
          corporate_phone: '',
          billing_address: '',
          billing_contact: '',
          payment_terms: 'Net 30',
          credit_limit_kes: '250000',
          effective_date: new Date().toISOString().slice(0, 10),
          contract_attachment_name: '',
          contract_attachment_data_url: '',
          coverage_percentage: '100',
          agreed_consultation_rate: '',
          authorized_category: facilityType === 'professional_centre' ? 'consultations' : 'all_services',
        });
        setSelectedClientId(res.client.id);
        emitAppToast(`Corporate client ${res.client.organization_name} created successfully`, 'success');
        notifySuccess(`Corporate client ${res.client.organization_name} created successfully`);
        loadAll();
      },
      {
        onError: (mapped) => {
          if (
            mapped.code === 'FEATURE_NOT_ENTITLED' ||
            mapped.code === 'SUBSCRIPTION_RESTRICTED' ||
            mapped.message.includes('Professional Centre Plus')
          ) {
            setShowClientModal(false);
            setErrorMsg(mapped.message);
          } else if (mapped.field) {
            const targetField =
              mapped.field === 'phone'
                ? 'corporate_phone'
                : mapped.field === 'email'
                  ? 'corporate_email'
                  : mapped.field;
            clientFormHook.setFieldError(targetField as any, mapped.message);
            clientFormHook.focusField(targetField);
          } else {
            clientFormHook.setFieldError('form', mapped.message);
          }
        },
      }
    );
  };

  const handleToggleClientStatus = async (client: CorporateClient) => {
    const nextStatus = client.status === 'active' ? 'suspended' : 'active';
    try {
      await api.updateCorporateClient(client.id, { status: nextStatus });
      notifySuccess(`${client.organization_name} marked ${nextStatus}.`);
      loadAll();
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(msg);
      emitAppToast(msg, 'error');
    }
  };

  const handleSaveEntitlements = async () => {
    if (!selectedClient) return;
    await entitlementHook.runSubmit(async () => {
      await api.updateCorporateEntitlements(selectedClient.id, entitlementDraft);
      setShowEntitlementModal(false);
      entitlementHook.resetFormState();
      emitAppToast(`Service entitlements updated for ${selectedClient.organization_name}`, 'success');
      notifySuccess(`Updated service entitlements & rates for ${selectedClient.organization_name}.`);
      loadAll();
    });
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClientId) return;
    setErrorMsg(null);

    const ok = memberFormHook.validateFields([
      { field: 'full_name', value: memberForm.full_name, required: true },
      { field: 'phone', value: memberForm.phone, required: true, type: 'phone' },
      { field: 'email', value: memberForm.email, type: 'email' },
    ]);
    if (!ok) return;

    if (members.some((m) => phonesMatchKenyan(m.phone, memberForm.phone))) {
      memberFormHook.failField('phone', FRIENDLY_FORM_ERRORS.DUPLICATE_PHONE);
      return;
    }
    const cleanEmail = memberForm.email.trim().toLowerCase();
    if (cleanEmail && members.some((m) => (m.email || '').trim().toLowerCase() === cleanEmail)) {
      memberFormHook.failField('email', FRIENDLY_FORM_ERRORS.DUPLICATE_EMAIL);
      return;
    }

    await memberFormHook.runSubmit(async () => {
      const res = await api.addCorporateMember(selectedClientId, {
        ...memberForm,
        full_name: memberForm.full_name.trim(),
        phone: memberForm.phone.trim(),
        email: memberForm.email.trim(),
        benefit_limit_kes: memberForm.benefit_limit_kes ? Number(memberForm.benefit_limit_kes) : undefined,
        expiry_date: memberForm.expiry_date || undefined,
      });
      setShowMemberModal(false);
      memberFormHook.resetFormState();
      setMemberForm({
        full_name: '',
        phone: '',
        email: '',
        employee_member_number: '',
        department: '',
        benefit_limit_kes: '',
        start_date: new Date().toISOString().slice(0, 10),
        expiry_date: '',
        authorized_services: ['all_services'],
      });
      emitAppToast(`Member ${res.member.full_name} created successfully`, 'success');
      notifySuccess(`Whitelisted member ${res.member.full_name} added.`);
      loadAll();
    });
  };

  const handleBulkImportCsv = async () => {
    if (!selectedClientId) return;
    setErrorMsg(null);
    const ok = csvHook.validateFields([
      { field: 'csv_text', value: csvText, required: true },
    ]);
    if (!ok) return;

    await csvHook.runSubmit(async () => {
      const res = await api.bulkImportCorporateMembers(selectedClientId, { csv_text: csvText });
      setShowCsvModal(false);
      csvHook.resetFormState();
      const msg = `Bulk import finished: ${res.imported_count} imported, ${res.skipped_count} skipped.`;
      emitAppToast(msg, 'success');
      notifySuccess(msg);
      loadAll();
    });
  };

  const handleMemberStatusToggle = async (member: CorporateMember) => {
    if (!selectedClientId) return;
    try {
      const next = member.status === 'active' ? 'suspended' : 'active';
      await api.updateCorporateMember(selectedClientId, member.id, { status: next });
      notifySuccess(`${member.full_name} is now ${next}.`);
      loadAll();
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(msg);
      emitAppToast(msg, 'error');
    }
  };

  const handleRemoveMember = async (member: CorporateMember) => {
    if (!selectedClientId) return;
    try {
      await api.deleteCorporateMember(selectedClientId, member.id);
      notifySuccess(`Removed ${member.full_name} from corporate whitelist.`);
      loadAll();
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(msg);
      emitAppToast(msg, 'error');
    }
  };

  const handleRemoveExpired = async () => {
    if (!selectedClientId) return;
    try {
      const res = await api.removeExpiredCorporateMembers(selectedClientId);
      notifySuccess(`Removed ${res.removed_count} expired corporate member(s).`);
      loadAll();
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(msg);
      emitAppToast(msg, 'error');
    }
  };

  const handleGenerateInvoice = async (clientId: string) => {
    try {
      const res = await api.createCorporateInvoice({ corporate_client_id: clientId });
      notifySuccess(`Invoice ${res.invoice.invoice_number} issued for KES ${res.invoice.total_amount_kes.toLocaleString()}.`);
      loadAll();
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(msg);
      emitAppToast(msg, 'error');
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showPaymentModal) return;

    const ok = paymentFormHook.validateFields([
      {
        field: 'amount_kes',
        value: paymentForm.amount_kes,
        required: true,
        custom: (v) => (Number(v) <= 0 ? 'Enter a valid amount greater than 0' : null),
      },
      { field: 'payment_reference', value: paymentForm.payment_reference, required: true },
    ]);
    if (!ok) return;

    await paymentFormHook.runSubmit(async () => {
      const invNumber = showPaymentModal.invoice_number;
      await api.recordCorporateInvoicePayment(showPaymentModal.id, {
        amount_kes: Number(paymentForm.amount_kes),
        payment_method: paymentForm.payment_method,
        payment_reference: paymentForm.payment_reference.trim(),
        notes: paymentForm.notes.trim(),
      });
      setShowPaymentModal(null);
      paymentFormHook.resetFormState();
      setPaymentForm({ amount_kes: '', payment_method: 'bank_transfer', payment_reference: '', notes: '' });
      emitAppToast(`Payment recorded against ${invNumber}`, 'success');
      notifySuccess(`Payment recorded against ${invNumber}.`);
      loadAll();
    });
  };

  const handleCreateWellnessPackage = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const targetClientId = wellnessForm.corporate_client_id || selectedClientId;
    const ok = wellnessFormHook.validateFields([
      { field: 'corporate_client_id', value: targetClientId, required: true },
      { field: 'package_name', value: wellnessForm.package_name, required: true },
    ]);
    if (!ok) return;

    await wellnessFormHook.runSubmit(async () => {
      const pkgName = wellnessForm.package_name.trim();
      await api.createCorporateWellnessPackage(facilityId, {
        corporate_client_id: targetClientId,
        package_name: pkgName,
        annual_benefit_per_employee_kes: Number(wellnessForm.annual_benefit_per_employee_kes) || 15000,
        sessions_per_employee: Number(wellnessForm.sessions_per_employee) || 6,
        cohort_department: wellnessForm.cohort_department.trim() || undefined,
        covered_services: wellnessForm.covered_services,
      });
      setShowWellnessModal(false);
      wellnessFormHook.resetFormState();
      setWellnessForm({
        corporate_client_id: '',
        package_name: '',
        annual_benefit_per_employee_kes: '15000',
        sessions_per_employee: '6',
        cohort_department: '',
        covered_services: ['consultations', 'diagnostics'],
      });
      emitAppToast(`Wellness package ${pkgName} created successfully`, 'success');
      notifySuccess('Corporate wellness package created.');
      loadAll();
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Corporate Client Whitelisting &amp; Receivables · {facilityName}
          </p>
          <h2 className="text-lg font-bold text-slate-900 mt-0.5">
            Corporate Accounts, Whitelisted Members &amp; Credit Billing
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage corporate healthcare agreements, employee whitelists, service entitlements, co-payments, and monthly receivables.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadAll}
            className="px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setShowClientModal(true)}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Corporate Client</span>
          </button>
        </div>
      </div>

      {/* Sub-Navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        {[
          { id: 'clients', label: `Corporate Clients (${clients.length})`, icon: Building },
          { id: 'members', label: 'Whitelisted Members', icon: Users },
          { id: 'billing', label: `Invoices & Receivables (${invoices.length})`, icon: Receipt },
          { id: 'analytics', label: 'Utilisation Reports', icon: BarChart3 },
          ...(facilityType === 'professional_centre'
            ? [{ id: 'wellness', label: `Wellness & K-Anonymity (${wellnessPackages.length})`, icon: HeartHandshake }]
            : []),
          { id: 'portal', label: 'Client Finance Portal View', icon: ShieldCheck },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as any)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex flex-wrap items-center justify-between gap-2">
          <span className="font-medium">{errorMsg}</span>
          <div className="flex items-center gap-2 shrink-0">
            {onOpenSubscription && (errorMsg.includes('FEATURE_NOT_ENTITLED') || errorMsg.includes('SUBSCRIPTION_RESTRICTED') || errorMsg.includes('Professional Centre Plus')) && (
              <button
                type="button"
                onClick={onOpenSubscription}
                className="px-3 py-1 bg-slate-900 text-white rounded-md font-semibold cursor-pointer"
              >
                Upgrade Subscription
              </button>
            )}
            <button type="button" onClick={() => setErrorMsg(null)} className="text-rose-600 font-semibold cursor-pointer">
              Dismiss
            </button>
          </div>
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* TAB 1: CORPORATE CLIENTS */}
      {subTab === 'clients' && (
        <div className="space-y-4">
          {loading ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
              Loading corporate organizations...
            </div>
          ) : clients.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
              <Building className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-900">No Corporate Clients Configured Yet</p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Onboard corporate employers, insurers, or NGOs to enable employee whitelisting, corporate rate cards, and direct receivables invoicing.
              </p>
              <button
                type="button"
                onClick={() => setShowClientModal(true)}
                className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Add First Corporate Client
              </button>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4">Organization</th>
                      <th className="py-3 px-4">Contact &amp; Terms</th>
                      <th className="py-3 px-4 text-right">Credit Limit</th>
                      <th className="py-3 px-4 text-right">Current Balance</th>
                      <th className="py-3 px-4 text-right">Members</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {clients.map((c) => {
                      const utilPct = c.credit_limit_kes > 0 ? Math.min(100, Math.round((c.current_balance_kes / c.credit_limit_kes) * 100)) : 0;
                      return (
                        <tr key={c.id} className="hover:bg-slate-50/70">
                          <td className="py-3.5 px-4">
                            <p className="font-bold text-slate-900">{c.organization_name}</p>
                            <p className="text-[11px] text-slate-500">
                              {c.registration_number || 'Reg N/A'} · Effective {c.effective_date}
                            </p>
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="font-medium text-slate-800">{c.contact_person}</p>
                            <p className="text-[11px] text-slate-500">
                              {c.corporate_phone} · {c.payment_terms}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                            KES {c.credit_limit_kes.toLocaleString()}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <p className="font-mono tabular-nums font-semibold text-slate-900">
                              KES {c.current_balance_kes.toLocaleString()}
                            </p>
                            <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                              {utilPct}% used · Avail KES {c.available_credit_kes.toLocaleString()}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                            <span className="font-bold text-slate-900">{c.active_members_count}</span>
                            <span className="text-slate-400"> / {c.members_count}</span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`text-[11px] font-semibold uppercase tracking-wide ${
                                c.status === 'active'
                                  ? 'text-emerald-700'
                                  : c.status === 'suspended'
                                    ? 'text-amber-700'
                                    : 'text-slate-500'
                              }`}
                            >
                              {c.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedClientId(c.id);
                                  setSubTab('members');
                                }}
                                className="px-2.5 py-1 border border-slate-200 rounded-md text-[11px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                Whitelist ({c.members_count})
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedClientId(c.id);
                                  setEntitlementDraft(
                                    c.entitlements && c.entitlements.length > 0
                                      ? c.entitlements
                                      : [{ service_category: 'all_services', is_authorized: true, coverage_percentage: 100 }]
                                  );
                                  setShowEntitlementModal(true);
                                }}
                                className="px-2.5 py-1 border border-slate-200 rounded-md text-[11px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                Rates &amp; Rules
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleClientStatus(c)}
                                className="px-2.5 py-1 border border-slate-200 rounded-md text-[11px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                {c.status === 'active' ? 'Suspend' : 'Activate'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: WHITELISTED MEMBERS */}
      {subTab === 'members' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={selectedClientId}
                onChange={(e) => setSelectedClientId(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 bg-white"
              >
                <option value="">-- Select Corporate Organization --</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.organization_name} ({c.status})
                  </option>
                ))}
              </select>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Search name, phone, email, member ID..."
                  className="pl-8 pr-3 py-2 border border-slate-300 rounded-lg text-xs w-64"
                />
              </div>

              <select
                value={memberStatusFilter}
                onChange={(e) => setMemberStatusFilter(e.target.value as any)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-xs text-slate-700 bg-white"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="expired">Expired</option>
              </select>
            </div>

            {selectedClientId && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCsvModal(true)}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Bulk CSV Upload</span>
                </button>
                <button
                  type="button"
                  onClick={handleRemoveExpired}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove Expired</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowMemberModal(true)}
                  className="px-3.5 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Whitelist Member</span>
                </button>
              </div>
            )}
          </div>

          {!selectedClientId ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
              Select or create a corporate client organization above to manage whitelisted members.
            </div>
          ) : members.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
              No corporate members match the current filter for {selectedClient?.organization_name}.
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4">Member</th>
                      <th className="py-3 px-4">Phone / Email</th>
                      <th className="py-3 px-4">Employee ID / Dept</th>
                      <th className="py-3 px-4">Authorized Services</th>
                      <th className="py-3 px-4 text-right">Benefit Used / Cap</th>
                      <th className="py-3 px-4">Validity</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {members.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-bold text-slate-900">{m.full_name}</td>
                        <td className="py-3 px-4">
                          <p className="font-mono text-slate-800">{m.phone}</p>
                          <p className="text-[11px] text-slate-500">{m.email || '—'}</p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-mono text-slate-800">{m.employee_member_number || '—'}</p>
                          <p className="text-[11px] text-slate-500">{m.department || 'General'}</p>
                        </td>
                        <td className="py-3 px-4 text-[11px] text-slate-700">
                          {m.authorized_services.join(', ')}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          <span className="font-semibold text-slate-900">
                            KES {m.used_benefit_kes.toLocaleString()}
                          </span>
                          <span className="text-slate-400">
                            {' '}
                            / {m.benefit_limit_kes ? `KES ${m.benefit_limit_kes.toLocaleString()}` : 'Org Cap'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-[11px] text-slate-600 font-mono">
                          {m.start_date} → {m.expiry_date || 'Ongoing'}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`text-[11px] font-semibold uppercase ${
                              m.status === 'active'
                                ? 'text-emerald-700'
                                : m.status === 'expired'
                                  ? 'text-rose-700'
                                  : 'text-amber-700'
                            }`}
                          >
                            {m.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleMemberStatusToggle(m)}
                              className="px-2 py-1 border border-slate-200 rounded text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              {m.status === 'active' ? 'Suspend' : 'Activate'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveMember(m)}
                              className="px-2 py-1 border border-rose-200 rounded text-[11px] font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: BILLING, INVOICES & RECEIVABLES */}
      {subTab === 'billing' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Corporate Receivables &amp; Monthly Invoicing</h3>
              <p className="text-xs text-slate-500">
                Consolidate posted corporate charges into formal corporate invoices and record incoming settlements.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="month"
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
              />
              {selectedClient && (
                <button
                  type="button"
                  onClick={() => handleGenerateInvoice(selectedClient.id)}
                  className="px-3.5 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Issue Invoice for {selectedClient.organization_name}
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Invoices */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Corporate Invoices ({invoices.length})
                </h4>
              </div>
              {invoices.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No corporate invoices issued yet. Posted charges appear in the transaction ledger first.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {invoices.map((inv) => (
                    <div key={inv.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-bold text-slate-900">
                          {inv.invoice_number} · {inv.organization_name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Period {inv.billing_period_start} to {inv.billing_period_end} · Due {inv.due_date}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono tabular-nums font-bold text-slate-900">
                          Total KES {inv.total_amount_kes.toLocaleString()}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-slate-500">
                          Due: KES {inv.balance_due_kes.toLocaleString()} · {inv.status.toUpperCase()}
                        </p>
                        {inv.balance_due_kes > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowPaymentModal(inv);
                              setPaymentForm({
                                amount_kes: String(inv.balance_due_kes),
                                payment_method: 'bank_transfer',
                                payment_reference: '',
                                notes: '',
                              });
                            }}
                            className="mt-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-semibold cursor-pointer"
                          >
                            Record Payment
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Posted Corporate Transactions */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Corporate Charge Ledger ({transactions.length})
                </h4>
              </div>
              {transactions.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">No corporate service charges recorded yet.</div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                  {transactions.map((tx) => (
                    <div key={tx.id} className="p-4 flex items-start justify-between gap-3 text-xs">
                      <div>
                        <p className="font-bold text-slate-900">
                          {tx.member_name} · {tx.organization_name}
                        </p>
                        <p className="text-[11px] text-slate-600">{tx.description}</p>
                        <p className="text-[11px] text-slate-400 font-mono">
                          {tx.id} · {tx.created_at.slice(0, 10)} · {tx.status.toUpperCase()}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono tabular-nums font-bold text-slate-900">
                          Corp: KES {tx.corporate_covered_kes.toLocaleString()}
                        </p>
                        {tx.customer_copay_kes > 0 && (
                          <p className="text-[11px] font-mono tabular-nums text-amber-700">
                            Co-pay: KES {tx.customer_copay_kes.toLocaleString()}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: ANALYTICS */}
      {subTab === 'analytics' && analytics && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Active Corporate Clients', value: `${analytics.summary.active_clients} / ${analytics.summary.total_clients}` },
              { label: 'Aggregate Credit Limit', value: `KES ${(analytics.summary.total_credit_limit_kes || 0).toLocaleString()}` },
              { label: 'Outstanding Receivables', value: `KES ${(analytics.summary.total_outstanding_kes || 0).toLocaleString()}` },
              { label: 'Collected Revenue', value: `KES ${(analytics.summary.total_collected_kes || 0).toLocaleString()}` },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{kpi.label}</p>
                <p className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-1">{kpi.value}</p>
              </div>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">Organization Credit Utilisation</h4>
            </div>
            <div className="divide-y divide-slate-100">
              {analytics.by_organization.map((row) => (
                <div key={row.corporate_client_id} className="p-4 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <p className="font-bold text-slate-900">{row.organization_name}</p>
                    <p className="text-[11px] text-slate-500">
                      {row.transactions_count} charges · Volume KES {(row.volume_kes || 0).toLocaleString()}
                    </p>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <p className="font-bold text-slate-900">
                      KES {row.current_balance_kes.toLocaleString()} / KES {row.credit_limit_kes.toLocaleString()}
                    </p>
                    <p className="text-[11px] text-slate-500">{row.utilization_pct}% Credit Utilised</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {subTab === 'wellness' && facilityType === 'professional_centre' && (
        <div className="space-y-5 text-xs">
          {/* Privacy Notice */}
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-2.5 text-emerald-950">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                K-Anonymity Privacy Threshold Enforced (k &ge; {utilizationReport?.k_anonymity_threshold ?? 5})
              </p>
              <p className="text-[11px] text-emerald-800 mt-0.5">
                {utilizationReport?.privacy_guarantee ||
                  'Individual employee diagnoses, clinical notes, prescriptions, and therapy narratives are excluded. Cohorts with fewer than 5 active utilizing members are automatically suppressed.'}
              </p>
            </div>
          </div>

          {/* Wellness Packages */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Corporate Wellness Programmes ({wellnessPackages.length})</h3>
                <p className="text-[11px] text-slate-500">Structured annual mental health, nutrition, and preventive wellness packages.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setWellnessForm((prev) => ({
                    ...prev,
                    corporate_client_id: selectedClientId || clients[0]?.id || '',
                  }));
                  setShowWellnessModal(true);
                }}
                className="px-3.5 py-2 bg-slate-900 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Wellness Package</span>
              </button>
            </div>
            {wellnessPackages.length === 0 ? (
              <div className="p-8 text-center text-slate-500">No corporate wellness packages configured yet.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {wellnessPackages.map((pkg) => (
                  <div key={pkg.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900">{pkg.package_name}</p>
                      <p className="text-[11px] text-slate-500">
                        {pkg.corporate_client_name} · Cohort: {pkg.cohort_department || 'All Employees'} · Services: {pkg.covered_services.join(', ')}
                      </p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <p className="font-bold text-slate-900">
                        KES {pkg.annual_benefit_per_employee_kes.toLocaleString()} / employee
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {pkg.sessions_per_employee} sessions · {pkg.status.toUpperCase()}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* K-Anonymity Utilization Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900">Aggregated Corporate Utilization Report (De-Identified)</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Organization</th>
                    <th className="py-3 px-4 text-right">Enrolled</th>
                    <th className="py-3 px-4 text-right">Active / Utilizing</th>
                    <th className="py-3 px-4">K-Anonymity Status</th>
                    <th className="py-3 px-4 text-right">Corporate Spend</th>
                    <th className="py-3 px-4">Service Breakdown</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(utilizationReport?.organizations || []).length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        No corporate utilization metrics available.
                      </td>
                    </tr>
                  ) : (
                    (utilizationReport?.organizations || []).map((row) => (
                      <tr key={row.corporate_client_id}>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{row.organization_name}</p>
                          <p className="text-[11px] text-slate-500">
                            {row.active_wellness_packages_count} active wellness plan(s) · {row.status.toUpperCase()}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                          {row.enrolled_employees}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                          <div>{row.active_employees} active</div>
                          <div className="text-[11px] text-slate-500">{row.utilizing_employees} utilizing</div>
                        </td>
                        <td className="py-3 px-4">
                          <p
                            className={
                              row.k_anonymity_suppressed
                                ? 'font-bold text-amber-700'
                                : 'font-semibold text-emerald-700'
                            }
                          >
                            {row.k_anonymity_suppressed ? 'Suppressed (k < 5)' : 'K-Anonymized (k >= 5)'}
                          </p>
                          <p className="text-[11px] text-slate-500 max-w-xs">{row.suppression_notice}</p>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                          KES {row.total_corporate_spend_kes.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-[11px] text-slate-600">
                          {row.service_utilization_breakdown.length === 0
                            ? 'No sessions recorded'
                            : row.service_utilization_breakdown
                                .map((s) => `${s.service_category}: ${s.sessions_count}`)
                                .join(' · ')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {showWellnessModal && (
            <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
              <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <h3 className="text-base font-bold text-slate-900">Create Corporate Wellness Package</h3>
                  <button
                    type="button"
                    disabled={wellnessFormHook.isSubmitting}
                    onClick={() => {
                      if (!wellnessFormHook.isSubmitting) {
                        wellnessFormHook.resetFormState();
                        setShowWellnessModal(false);
                      }
                    }}
                    className="text-slate-500 cursor-pointer disabled:opacity-50"
                  >
                    Close
                  </button>
                </div>
                <form ref={wellnessFormHook.formRef} onSubmit={handleCreateWellnessPackage} noValidate className="space-y-3">
                  <FormBannerError message={wellnessFormHook.fieldErrors.form} />
                  <div>
                    <label className="block font-semibold mb-1">Corporate Organization *</label>
                    <select
                      name="corporate_client_id"
                      value={wellnessForm.corporate_client_id}
                      onChange={(e) => {
                        setWellnessForm({ ...wellnessForm, corporate_client_id: e.target.value });
                        wellnessFormHook.clearFieldError('corporate_client_id');
                      }}
                      className={getInputErrorClass(wellnessFormHook.fieldErrors.corporate_client_id, 'w-full px-3 py-2 border rounded-lg bg-white focus:outline-none')}
                    >
                      <option value="">-- Select Corporate Client --</option>
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.organization_name}
                        </option>
                      ))}
                    </select>
                    <FormFieldError message={wellnessFormHook.fieldErrors.corporate_client_id} />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Package Name *</label>
                    <input
                      name="package_name"
                      value={wellnessForm.package_name}
                      onChange={(e) => {
                        setWellnessForm({ ...wellnessForm, package_name: e.target.value });
                        wellnessFormHook.clearFieldError('package_name');
                      }}
                      placeholder="e.g. Executive Mental Health & Nutrition Plan"
                      className={getInputErrorClass(wellnessFormHook.fieldErrors.package_name, 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                    />
                    <FormFieldError message={wellnessFormHook.fieldErrors.package_name} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">Annual Benefit / Employee (KES)</label>
                      <input
                        type="number"
                        min="0"
                        value={wellnessForm.annual_benefit_per_employee_kes}
                        onChange={(e) =>
                          setWellnessForm({ ...wellnessForm, annual_benefit_per_employee_kes: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Sessions / Employee</label>
                      <input
                        type="number"
                        min="1"
                        value={wellnessForm.sessions_per_employee}
                        onChange={(e) =>
                          setWellnessForm({ ...wellnessForm, sessions_per_employee: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Cohort Department (Optional)</label>
                    <input
                      value={wellnessForm.cohort_department}
                      onChange={(e) => setWellnessForm({ ...wellnessForm, cohort_department: e.target.value })}
                      placeholder="All Employees"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      disabled={wellnessFormHook.isSubmitting}
                      onClick={() => {
                        wellnessFormHook.resetFormState();
                        setShowWellnessModal(false);
                      }}
                      className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <FormSubmitButton
                      isSubmitting={wellnessFormHook.isSubmitting}
                      isSlow={wellnessFormHook.isSlow}
                      label="Save Package"
                      loadingLabel="Saving..."
                      className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold text-xs"
                    />
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'portal' && (
        <CorporateClientPortalView initialClientId={selectedClientId || undefined} />
      )}

      {/* MODAL: CREATE CORPORATE CLIENT */}
      {showClientModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 max-w-[calc(100vw-1rem)] sm:max-w-xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Add Corporate Client Organization</h3>
              <button
                type="button"
                disabled={clientFormHook.isSubmitting}
                onClick={() => {
                  if (!clientFormHook.isSubmitting) {
                    clientFormHook.resetFormState();
                    setShowClientModal(false);
                  }
                }}
                className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer disabled:opacity-50"
              >
                Close
              </button>
            </div>
            <form ref={clientFormHook.formRef} onSubmit={handleCreateClient} noValidate className="space-y-3 text-xs">
              <FormBannerError message={clientFormHook.fieldErrors.form} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Organization Name *</label>
                  <input
                    name="organization_name"
                    value={clientForm.organization_name}
                    onChange={(e) => {
                      setClientForm({ ...clientForm, organization_name: e.target.value });
                      clientFormHook.clearFieldError('organization_name');
                    }}
                    placeholder="e.g. Safaricom Staff Medical Scheme"
                    className={getInputErrorClass(clientFormHook.fieldErrors.organization_name, 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                  />
                  <FormFieldError message={clientFormHook.fieldErrors.organization_name} />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Registration / Business No.</label>
                  <input
                    value={clientForm.registration_number}
                    onChange={(e) => setClientForm({ ...clientForm, registration_number: e.target.value })}
                    placeholder="e.g. CPR/2020/11942"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Contact Person *</label>
                  <input
                    name="contact_person"
                    value={clientForm.contact_person}
                    onChange={(e) => {
                      setClientForm({ ...clientForm, contact_person: e.target.value });
                      clientFormHook.clearFieldError('contact_person');
                    }}
                    placeholder="HR / Benefits Manager"
                    className={getInputErrorClass(clientFormHook.fieldErrors.contact_person, 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                  />
                  <FormFieldError message={clientFormHook.fieldErrors.contact_person} />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Corporate Email *</label>
                  <input
                    name="corporate_email"
                    type="email"
                    value={clientForm.corporate_email}
                    onChange={(e) => {
                      setClientForm({ ...clientForm, corporate_email: e.target.value });
                      clientFormHook.clearFieldError('corporate_email');
                    }}
                    placeholder="benefits@company.co.ke"
                    className={getInputErrorClass(clientFormHook.fieldErrors.corporate_email, 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                  />
                  <FormFieldError message={clientFormHook.fieldErrors.corporate_email} />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Corporate Phone *</label>
                  <input
                    name="corporate_phone"
                    type="tel"
                    value={clientForm.corporate_phone}
                    onChange={(e) => {
                      setClientForm({ ...clientForm, corporate_phone: e.target.value });
                      clientFormHook.clearFieldError('corporate_phone');
                    }}
                    placeholder="0712 345 678"
                    className={getInputErrorClass(clientFormHook.fieldErrors.corporate_phone, 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                  />
                  <FormFieldError message={clientFormHook.fieldErrors.corporate_phone} />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Payment Terms</label>
                  <select
                    value={clientForm.payment_terms}
                    onChange={(e) => setClientForm({ ...clientForm, payment_terms: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Net 15">Net 15 Days</option>
                    <option value="Net 30">Net 30 Days</option>
                    <option value="Net 45">Net 45 Days</option>
                    <option value="Prepaid Deposit">Prepaid Deposit</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Credit / Billing Limit (KES) *</label>
                  <input
                    name="credit_limit_kes"
                    type="number"
                    min="0"
                    value={clientForm.credit_limit_kes}
                    onChange={(e) => {
                      setClientForm({ ...clientForm, credit_limit_kes: e.target.value });
                      clientFormHook.clearFieldError('credit_limit_kes');
                    }}
                    className={getInputErrorClass(clientFormHook.fieldErrors.credit_limit_kes, 'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none')}
                  />
                  <FormFieldError message={clientFormHook.fieldErrors.credit_limit_kes} />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Effective Date</label>
                  <input
                    type="date"
                    value={clientForm.effective_date}
                    onChange={(e) => setClientForm({ ...clientForm, effective_date: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Primary Covered Service</label>
                  <select
                    value={clientForm.authorized_category}
                    onChange={(e) => setClientForm({ ...clientForm, authorized_category: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {SERVICE_CATEGORY_LABELS.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Corporate Coverage % (0–100)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={clientForm.coverage_percentage}
                    onChange={(e) => setClientForm({ ...clientForm, coverage_percentage: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Billing Address</label>
                <input
                  value={clientForm.billing_address}
                  onChange={(e) => setClientForm({ ...clientForm, billing_address: e.target.value })}
                  placeholder="Head Office Tower, Waiyaki Way, Nairobi"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  disabled={clientFormHook.isSubmitting}
                  onClick={() => {
                    clientFormHook.resetFormState();
                    setShowClientModal(false);
                  }}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={clientFormHook.isSubmitting}
                  isSlow={clientFormHook.isSlow}
                  label="Save Corporate Client"
                  loadingLabel="Saving..."
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold text-xs"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ENTITLEMENTS & RATES */}
      {showEntitlementModal && selectedClient && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 max-w-[calc(100vw-1rem)] sm:max-w-xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Service Entitlements &amp; Agreed Rates · {selectedClient.organization_name}
              </h3>
              <button
                type="button"
                disabled={entitlementHook.isSubmitting}
                onClick={() => {
                  if (!entitlementHook.isSubmitting) {
                    entitlementHook.resetFormState();
                    setShowEntitlementModal(false);
                  }
                }}
                className="text-xs text-slate-500 cursor-pointer disabled:opacity-50"
              >
                Close
              </button>
            </div>
            <FormBannerError message={entitlementHook.fieldErrors.form} />
            <div className="space-y-3 text-xs max-h-80 overflow-y-auto">
              {entitlementDraft.map((ent, idx) => (
                <div key={idx} className="p-3 border border-slate-200 rounded-lg grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
                  <div>
                    <label className="block font-semibold mb-1">Service Category</label>
                    <select
                      value={ent.service_category || 'all_services'}
                      onChange={(e) => {
                        const copy = [...entitlementDraft];
                        copy[idx] = { ...copy[idx], service_category: e.target.value as any };
                        setEntitlementDraft(copy);
                      }}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                    >
                      {SERVICE_CATEGORY_LABELS.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Corp Coverage %</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={ent.coverage_percentage ?? 100}
                      onChange={(e) => {
                        const copy = [...entitlementDraft];
                        copy[idx] = { ...copy[idx], coverage_percentage: Number(e.target.value) };
                        setEntitlementDraft(copy);
                      }}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Agreed Rate (KES)</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="Optional"
                      value={ent.agreed_rate_kes ?? ''}
                      onChange={(e) => {
                        const copy = [...entitlementDraft];
                        copy[idx] = {
                          ...copy[idx],
                          agreed_rate_kes: e.target.value ? Number(e.target.value) : undefined,
                        };
                        setEntitlementDraft(copy);
                      }}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Per-Visit Cap (KES)</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="Optional"
                      value={ent.per_visit_cap_kes ?? ''}
                      onChange={(e) => {
                        const copy = [...entitlementDraft];
                        copy[idx] = {
                          ...copy[idx],
                          per_visit_cap_kes: e.target.value ? Number(e.target.value) : undefined,
                        };
                        setEntitlementDraft(copy);
                      }}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono"
                    />
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setEntitlementDraft([
                    ...entitlementDraft,
                    { service_category: 'consultations', is_authorized: true, coverage_percentage: 80 },
                  ])
                }
                className="text-xs font-semibold text-slate-700 hover:underline cursor-pointer"
              >
                + Add Service Entitlement Rule
              </button>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 text-xs">
              <button
                type="button"
                disabled={entitlementHook.isSubmitting}
                onClick={() => {
                  entitlementHook.resetFormState();
                  setShowEntitlementModal(false);
                }}
                className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <FormSubmitButton
                type="button"
                onClick={() => {
                  void handleSaveEntitlements();
                }}
                isSubmitting={entitlementHook.isSubmitting}
                isSlow={entitlementHook.isSlow}
                label="Save Entitlements"
                loadingLabel="Saving..."
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold text-xs"
              />
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD SINGLE MEMBER */}
      {showMemberModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Whitelist Corporate Member</h3>
              <button
                type="button"
                disabled={memberFormHook.isSubmitting}
                onClick={() => {
                  if (!memberFormHook.isSubmitting) {
                    memberFormHook.resetFormState();
                    setShowMemberModal(false);
                  }
                }}
                className="text-xs text-slate-500 cursor-pointer disabled:opacity-50"
              >
                Close
              </button>
            </div>
            <form ref={memberFormHook.formRef} onSubmit={handleAddMember} noValidate className="space-y-3 text-xs">
              <FormBannerError message={memberFormHook.fieldErrors.form} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Full Name *</label>
                  <input
                    name="full_name"
                    value={memberForm.full_name}
                    onChange={(e) => {
                      setMemberForm({ ...memberForm, full_name: e.target.value });
                      memberFormHook.clearFieldError('full_name');
                    }}
                    className={getInputErrorClass(memberFormHook.fieldErrors.full_name, 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                  />
                  <FormFieldError message={memberFormHook.fieldErrors.full_name} />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Phone Number *</label>
                  <input
                    name="phone"
                    type="tel"
                    value={memberForm.phone}
                    onChange={(e) => {
                      setMemberForm({ ...memberForm, phone: e.target.value });
                      memberFormHook.clearFieldError('phone');
                    }}
                    placeholder="0712 345 678"
                    className={getInputErrorClass(memberFormHook.fieldErrors.phone, 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                  />
                  <FormFieldError message={memberFormHook.fieldErrors.phone} />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Email</label>
                  <input
                    name="email"
                    type="email"
                    value={memberForm.email}
                    onChange={(e) => {
                      setMemberForm({ ...memberForm, email: e.target.value });
                      memberFormHook.clearFieldError('email');
                    }}
                    className={getInputErrorClass(memberFormHook.fieldErrors.email, 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                  />
                  <FormFieldError message={memberFormHook.fieldErrors.email} />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Employee / Member No.</label>
                  <input
                    name="employee_member_number"
                    value={memberForm.employee_member_number}
                    onChange={(e) => {
                      setMemberForm({ ...memberForm, employee_member_number: e.target.value });
                      memberFormHook.clearFieldError('employee_member_number');
                    }}
                    className={getInputErrorClass(memberFormHook.fieldErrors.employee_member_number, 'w-full px-3 py-2 border rounded-lg focus:outline-none')}
                  />
                  <FormFieldError message={memberFormHook.fieldErrors.employee_member_number} />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Department</label>
                  <input
                    value={memberForm.department}
                    onChange={(e) => setMemberForm({ ...memberForm, department: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Member Benefit Limit (KES)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="Blank = shared org limit"
                    value={memberForm.benefit_limit_kes}
                    onChange={(e) => setMemberForm({ ...memberForm, benefit_limit_kes: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Start Date</label>
                  <input
                    type="date"
                    value={memberForm.start_date}
                    onChange={(e) => setMemberForm({ ...memberForm, start_date: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Expiry Date</label>
                  <input
                    type="date"
                    value={memberForm.expiry_date}
                    onChange={(e) => setMemberForm({ ...memberForm, expiry_date: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Authorized Service Categories</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {SERVICE_CATEGORY_LABELS.map((cat) => {
                    const checked = memberForm.authorized_services.includes(cat.value);
                    return (
                      <label key={cat.value} className="flex items-center gap-2 p-2 border border-slate-200 rounded-lg cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...memberForm.authorized_services, cat.value]
                              : memberForm.authorized_services.filter((v) => v !== cat.value);
                            setMemberForm({ ...memberForm, authorized_services: next });
                          }}
                        />
                        <span>{cat.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  disabled={memberFormHook.isSubmitting}
                  onClick={() => {
                    memberFormHook.resetFormState();
                    setShowMemberModal(false);
                  }}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={memberFormHook.isSubmitting}
                  isSlow={memberFormHook.isSlow}
                  label="Whitelist Member"
                  loadingLabel="Creating..."
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold text-xs"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: BULK CSV IMPORT */}
      {showCsvModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Bulk CSV Whitelist Upload</h3>
              <button
                type="button"
                disabled={csvHook.isSubmitting}
                onClick={() => {
                  if (!csvHook.isSubmitting) {
                    csvHook.resetFormState();
                    setShowCsvModal(false);
                  }
                }}
                className="text-slate-500 cursor-pointer disabled:opacity-50"
              >
                Close
              </button>
            </div>
            <FormBannerError message={csvHook.fieldErrors.form} />
            <p className="text-slate-600">
              Upload a CSV file or paste rows below. Separate multiple authorized services with a semicolon (;).
            </p>
            <input
              type="file"
              accept=".csv,.txt"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  setCsvText(String(reader.result || ''));
                  csvHook.clearFieldError('csv_text');
                };
                reader.readAsText(file);
              }}
              className="block w-full text-xs text-slate-700"
            />
            <div>
              <textarea
                name="csv_text"
                rows={7}
                value={csvText}
                onChange={(e) => {
                  setCsvText(e.target.value);
                  csvHook.clearFieldError('csv_text');
                }}
                className={getInputErrorClass(csvHook.fieldErrors.csv_text, 'w-full p-3 border rounded-lg font-mono text-[11px] focus:outline-none')}
              />
              <FormFieldError message={csvHook.fieldErrors.csv_text} />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={csvHook.isSubmitting}
                onClick={() => {
                  csvHook.resetFormState();
                  setShowCsvModal(false);
                }}
                className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <FormSubmitButton
                type="button"
                onClick={() => {
                  void handleBulkImportCsv();
                }}
                isSubmitting={csvHook.isSubmitting}
                isSlow={csvHook.isSlow}
                label="Import Members"
                loadingLabel="Saving..."
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold text-xs"
              />
            </div>
          </div>
        </div>
      )}

      {/* MODAL: RECORD CORPORATE PAYMENT */}
      {showPaymentModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Record Payment · {showPaymentModal.invoice_number}</h3>
              <button
                type="button"
                disabled={paymentFormHook.isSubmitting}
                onClick={() => {
                  if (!paymentFormHook.isSubmitting) {
                    paymentFormHook.resetFormState();
                    setShowPaymentModal(null);
                  }
                }}
                className="text-slate-500 cursor-pointer disabled:opacity-50"
              >
                Close
              </button>
            </div>
            <form ref={paymentFormHook.formRef} onSubmit={handleRecordPayment} noValidate className="space-y-3">
              <FormBannerError message={paymentFormHook.fieldErrors.form} />
              <div>
                <label className="block font-semibold mb-1">Amount Received (KES) *</label>
                <input
                  name="amount_kes"
                  type="number"
                  min="1"
                  value={paymentForm.amount_kes}
                  onChange={(e) => {
                    setPaymentForm({ ...paymentForm, amount_kes: e.target.value });
                    paymentFormHook.clearFieldError('amount_kes');
                  }}
                  className={getInputErrorClass(paymentFormHook.fieldErrors.amount_kes, 'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none')}
                />
                <FormFieldError message={paymentFormHook.fieldErrors.amount_kes} />
              </div>
              <div>
                <label className="block font-semibold mb-1">Payment Method *</label>
                <select
                  value={paymentForm.payment_method}
                  onChange={(e) => setPaymentForm({ ...paymentForm, payment_method: e.target.value as any })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="bank_transfer">Bank Transfer / EFT / RTGS</option>
                  <option value="mpesa_paybill">M-Pesa Paybill</option>
                  <option value="cheque">Corporate Cheque</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Transaction Reference *</label>
                <input
                  name="payment_reference"
                  value={paymentForm.payment_reference}
                  onChange={(e) => {
                    setPaymentForm({ ...paymentForm, payment_reference: e.target.value });
                    paymentFormHook.clearFieldError('payment_reference');
                  }}
                  placeholder="e.g. EFT-9928412"
                  className={getInputErrorClass(paymentFormHook.fieldErrors.payment_reference, 'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none')}
                />
                <FormFieldError message={paymentFormHook.fieldErrors.payment_reference} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={paymentFormHook.isSubmitting}
                  onClick={() => {
                    paymentFormHook.resetFormState();
                    setShowPaymentModal(null);
                  }}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={paymentFormHook.isSubmitting}
                  isSlow={paymentFormHook.isSlow}
                  label="Confirm Payment"
                  loadingLabel="Saving..."
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold text-xs"
                />
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
