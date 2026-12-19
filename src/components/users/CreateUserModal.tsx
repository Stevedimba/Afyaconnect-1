import React, { useState } from 'react';
import {
  UserPlus,
  Shield,
  Mail,
  Phone,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Loader2,
  X,
} from 'lucide-react';
import { Role, UserSession, PharmacyTenant, PractitionerSubtype } from '../../types';
import { api } from '../../services/api';
import {
  useCreateForm,
  checkProfileDuplicatesInSupabase,
  emitAppToast,
  FRIENDLY_FORM_ERRORS,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';
import {
  formatAuthoritativeRoleBadge,
  PRACTITIONER_CLINICAL_DISCIPLINES,
} from '../../utils/identityDisplay';

interface CreateUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserRole: Role;
  currentPharmacyId: string;
  allPharmacies: PharmacyTenant[];
  onUserCreated: (user: UserSession) => void;
}

export const CreateUserModal: React.FC<CreateUserModalProps> = ({
  isOpen,
  onClose,
  currentUserRole,
  currentPharmacyId,
  allPharmacies,
  onUserCreated,
}) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<Role>('pharmacist');
  const [clinicalDiscipline, setClinicalDiscipline] = useState<PractitionerSubtype>('General Practitioner');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [licensingBody, setLicensingBody] = useState('KMPDC');
  const [justification, setJustification] = useState('');
  const [selectedPharmacyId, setSelectedPharmacyId] = useState(currentPharmacyId);
  const [employeeId, setEmployeeId] = useState(`EMP-${Math.floor(1000 + Math.random() * 9000)}`);
  const [mfaEnabled, setMfaEnabled] = useState(true);

  const form = useCreateForm<
    'name' | 'email' | 'phone' | 'employee_id' | 'registration_number' | 'licensing_body'
  >({
    identifierLabel: 'Employee ID',
  });

  const [provisioningResult, setProvisioningResult] = useState<{
    pendingApproval?: boolean;
    message: string;
    userName: string;
    email: string;
    roleDisplay: string;
    pharmacyName: string;
    deliveryStatus?: string;
    delivered?: boolean;
    errorMessage?: string;
  } | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      setName('');
      setEmail('');
      setPhone('');
      setRole('pharmacist');
      setClinicalDiscipline('General Practitioner');
      setRegistrationNumber('');
      setLicensingBody('KMPDC');
      setJustification('');
      setSelectedPharmacyId(currentPharmacyId);
      setEmployeeId(`EMP-${Math.floor(1000 + Math.random() * 9000)}`);
      setMfaEnabled(true);
      form.resetFormState();
      setProvisioningResult(null);
    }
  }, [isOpen, currentPharmacyId, currentUserRole, form.resetFormState]);

  if (!isOpen) return null;

  const isPractitionerRole = role === 'professional';
  const isAdminRoleSelected = role === 'admin' || role === 'centre_admin';
  const requiresSuperAdminApproval = currentUserRole !== 'superadmin' && isAdminRoleSelected;

  const handleClose = () => {
    form.resetFormState();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.isSubmitting) return;

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim();

    const valid = form.validateFields([
      { field: 'name', value: cleanName, required: true },
      { field: 'email', value: cleanEmail, required: true, type: 'email' },
      { field: 'phone', value: cleanPhone, required: true, type: 'phone' },
      ...(isPractitionerRole
        ? [
            { field: 'registration_number' as const, value: registrationNumber.trim(), required: true },
            { field: 'licensing_body' as const, value: licensingBody.trim(), required: true },
          ]
        : []),
    ]);

    if (!valid) return;

    await form.runSubmit(async () => {
      const dup = await checkProfileDuplicatesInSupabase({
        phone: cleanPhone,
        email: cleanEmail,
        roleFilter: 'any',
      });
      if (dup.duplicateField) {
        const dupErr: any = new Error(dup.message || FRIENDLY_FORM_ERRORS.DUPLICATE_PHONE);
        dupErr.field = dup.duplicateField;
        dupErr.code = dup.duplicateField === 'phone' ? 'DUPLICATE_PHONE' : 'DUPLICATE_EMAIL';
        throw dupErr;
      }

      const res = await api.createUser({
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        role,
        pharmacy_id: selectedPharmacyId,
        must_change_password: true,
        mfa_enabled: mfaEnabled,
        employee_id: employeeId.trim(),
        ...(isPractitionerRole
          ? {
              clinical_discipline: clinicalDiscipline,
              registration_number: registrationNumber.trim(),
              licensing_body: licensingBody.trim(),
            }
          : {}),
        ...(justification.trim() ? { justification: justification.trim() } : {}),
      });

      const targetPh = allPharmacies.find((p) => p.id === selectedPharmacyId);
      const roleDisplay = formatAuthoritativeRoleBadge({
        role,
        clinicalDiscipline: isPractitionerRole ? clinicalDiscipline : undefined,
        facilityType: targetPh?.facility_type,
      });

      if (res.pending_superadmin_approval) {
        setProvisioningResult({
          pendingApproval: true,
          message:
            res.message ||
            'Administrator request queued for Klinik SuperAdmin approval. No active admin credentials have been granted yet.',
          userName: cleanName,
          email: cleanEmail,
          roleDisplay,
          pharmacyName: targetPh ? targetPh.name : 'AfyaConnect Facility',
        });
        emitAppToast('Submitted for SuperAdmin approval', 'success');
        return;
      }

      const createdUser = res.user || res.data;
      setProvisioningResult({
        pendingApproval: false,
        message:
          res.message ||
          `Invitation created for ${cleanEmail}. Staff must activate via the secure link sent by email.`,
        userName: createdUser?.name || cleanName,
        email: createdUser?.email || cleanEmail,
        roleDisplay: createdUser?.role_display || roleDisplay,
        pharmacyName: targetPh ? targetPh.name : 'AfyaConnect Platform',
        deliveryStatus: res.invitation?.delivery_status,
        delivered: res.invitation?.delivered,
        errorMessage: res.invitation?.error_message,
      });

      if (createdUser) {
        emitAppToast(`Staff ${createdUser.name} provisioned`, 'success');
        onUserCreated(createdUser);
      }
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full flex flex-col border border-slate-200 animate-in fade-in zoom-in-95 duration-150 max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 border-b border-slate-200 bg-slate-50/90 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="p-2 bg-slate-900 text-white rounded-lg shrink-0">
              <UserPlus className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 truncate">
                {provisioningResult
                  ? provisioningResult.pendingApproval
                    ? 'Pending SuperAdmin Approval'
                    : 'Staff Invitation Issued'
                  : 'Invite & Provision Staff Account'}
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                {provisioningResult
                  ? 'Zero-plaintext password onboarding via single-use activation link'
                  : 'Assign official role & dispatch secure 48-hour activation email'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!provisioningResult && (
              <button
                type="button"
                onClick={() => {
                  if (!form.isSubmitting) {
                    form.formRef.current?.requestSubmit();
                  }
                }}
                disabled={form.isSubmitting}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs shadow-sm transition-colors cursor-pointer disabled:opacity-50"
              >
                {form.isSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                ) : (
                  <Mail className="w-3.5 h-3.5 text-white" />
                )}
                <span>{form.isSubmitting ? 'Sending...' : requiresSuperAdminApproval ? 'Submit Request' : 'Send Invite'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleClose}
              className="text-slate-400 hover:text-slate-700 p-1.5 rounded-md hover:bg-slate-100 cursor-pointer shrink-0"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {provisioningResult ? (
          <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1 text-xs">
            <div
              className={`p-4 border rounded-xl space-y-2 ${
                provisioningResult.pendingApproval
                  ? 'bg-amber-50 border-amber-200 text-amber-950'
                  : provisioningResult.delivered === false
                  ? 'bg-amber-50 border-amber-200 text-amber-950'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-950'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                {provisioningResult.pendingApproval ? (
                  <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                ) : provisioningResult.delivered === false ? (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
                <span>
                  {provisioningResult.pendingApproval
                    ? 'Awaiting Klinik SuperAdmin Approval'
                    : provisioningResult.delivered === false
                    ? 'Account Created — Activation Email Needs Attention'
                    : 'Account Provisioned & Activation Email Dispatched'}
                </span>
              </div>
              <p className="leading-relaxed">{provisioningResult.message}</p>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200 text-slate-500 text-[11px] font-semibold">
                <span>PROVISIONED IDENTITY SUMMARY</span>
                <span className="text-slate-900">{provisioningResult.roleDisplay}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-slate-500 block">Full Name</span>
                  <span className="font-semibold text-slate-900">{provisioningResult.userName}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-slate-500 block">Sign-In Email</span>
                  <span className="font-mono font-semibold text-slate-900">{provisioningResult.email}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-slate-500 block">Facility</span>
                  <span className="text-slate-800">{provisioningResult.pharmacyName}</span>
                </div>
                {!provisioningResult.pendingApproval && (
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-slate-500 block">Email Delivery</span>
                    <span
                      className={`font-mono font-bold ${
                        provisioningResult.delivered ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {provisioningResult.deliveryStatus || 'PENDING'}
                    </span>
                  </div>
                )}
              </div>
              {provisioningResult.errorMessage && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-[11px] text-rose-800">
                  <strong>Delivery Diagnostic:</strong> {provisioningResult.errorMessage}
                </div>
              )}
              <p className="text-[11px] text-slate-500 pt-1">
                Passwords are never generated in plaintext or sent over email. The invited user sets their own password via the single-use 48-hour link.
              </p>
            </div>
          </div>
        ) : (
          <form ref={form.formRef} onSubmit={handleSubmit} noValidate className="flex-1 flex flex-col min-h-0 overflow-hidden">
            <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-3.5 text-xs">
              <FormBannerError message={form.fieldErrors.form} />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">
                    Full Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    name="name"
                    type="text"
                    placeholder="e.g. Dr. Jane Test"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      form.clearFieldError('name');
                    }}
                    className={getInputErrorClass(
                      form.fieldErrors.name,
                      'w-full px-3 py-1.5 border rounded-lg focus:ring-1 focus:outline-none',
                      'border-slate-300 bg-white focus:ring-slate-900'
                    )}
                  />
                  <FormFieldError message={form.fieldErrors.name} />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">
                    Work Email (Login) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    name="email"
                    type="email"
                    placeholder="staff@facility.co.ke"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      form.clearFieldError('email');
                    }}
                    className={getInputErrorClass(
                      form.fieldErrors.email,
                      'w-full px-3 py-1.5 border rounded-lg focus:ring-1 focus:outline-none',
                      'border-slate-300 bg-white focus:ring-slate-900'
                    )}
                  />
                  <FormFieldError message={form.fieldErrors.email} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Phone Number <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2 pointer-events-none" />
                    <input
                      name="phone"
                      type="tel"
                      placeholder="0712 345 678"
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        form.clearFieldError('phone');
                      }}
                      className={getInputErrorClass(
                        form.fieldErrors.phone,
                        'w-full pl-9 pr-3 py-1.5 border rounded-lg focus:ring-1 focus:outline-none font-mono text-xs',
                        'border-slate-300 bg-white focus:ring-slate-900'
                      )}
                    />
                  </div>
                  <FormFieldError message={form.fieldErrors.phone} />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Staff / Employee ID</label>
                  <input
                    name="employee_id"
                    type="text"
                    value={employeeId}
                    onChange={(e) => {
                      setEmployeeId(e.target.value);
                      form.clearFieldError('employee_id');
                    }}
                    className={getInputErrorClass(
                      form.fieldErrors.employee_id,
                      'w-full px-3 py-1.5 border rounded-lg focus:ring-1 focus:outline-none font-mono',
                      'border-slate-300 bg-white focus:ring-slate-900'
                    )}
                  />
                  <FormFieldError message={form.fieldErrors.employee_id} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Official Role *</label>
                  <select
                    value={role}
                    onChange={(e) => {
                      const newRole = e.target.value as Role;
                      setRole(newRole);
                      if (
                        ['superadmin', 'admin', 'centre_admin', 'professional', 'pharmacist', 'pharmTech'].includes(
                          newRole
                        )
                      ) {
                        setMfaEnabled(true);
                      }
                    }}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg focus:ring-1 focus:ring-slate-900 focus:outline-none bg-white"
                  >
                    <option value="pharmacist">Clinical Pharmacist (Full Rx &amp; Dispensing)</option>
                    <option value="pharmTech">Pharmacy Technologist</option>
                    <option value="assistant">Pharmacy Assistant (Deliveries &amp; Stock)</option>
                    <option value="professional">Practitioner (Clinical Consultation)</option>
                    <option value="receptionist">Receptionist (Front Desk &amp; Booking)</option>
                    <option value="intake_officer">Intake Officer (Vitals &amp; Pre-Triage)</option>
                    <option value="centre_admin">Facility Administrator (Requires SuperAdmin Approval)</option>
                    {currentUserRole === 'superadmin' && (
                      <>
                        <option value="admin">Pharmacy Administrator (Direct SuperAdmin Grant)</option>
                        <option value="superadmin">Klinik SuperAdmin (Platform Oversight)</option>
                      </>
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 font-medium mb-1">Assigned Facility</label>
                  <select
                    value={selectedPharmacyId}
                    onChange={(e) => setSelectedPharmacyId(e.target.value)}
                    disabled={currentUserRole !== 'superadmin'}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg focus:ring-1 focus:ring-slate-900 focus:outline-none bg-white disabled:bg-slate-100"
                  >
                    {allPharmacies.map((ph) => (
                      <option key={ph.id} value={ph.id}>
                        {ph.name} ({ph.pharmacy_code})
                      </option>
                    ))}
                    {currentUserRole === 'superadmin' && (
                      <option value="klinik_platform">Klinik Telehealth Platform (HQ)</option>
                    )}
                  </select>
                </div>
              </div>

              {isPractitionerRole && (
                <div className="p-3 bg-sky-50/70 border border-sky-200 rounded-xl space-y-2.5">
                  <p className="font-bold text-sky-950">Practitioner Clinical Credentials (Required)</p>
                  <div>
                    <label className="block text-slate-700 font-medium mb-1">Clinical Discipline *</label>
                    <select
                      value={clinicalDiscipline}
                      onChange={(e) => setClinicalDiscipline(e.target.value as PractitionerSubtype)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
                    >
                      {PRACTITIONER_CLINICAL_DISCIPLINES.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-slate-700 font-medium mb-1">Registration / Licence No. *</label>
                      <input
                        name="registration_number"
                        value={registrationNumber}
                        onChange={(e) => {
                          setRegistrationNumber(e.target.value);
                          form.clearFieldError('registration_number');
                        }}
                        placeholder="e.g. A-89241"
                        className={getInputErrorClass(
                          form.fieldErrors.registration_number,
                          'w-full px-3 py-1.5 border rounded-lg bg-white font-mono'
                        )}
                      />
                      <FormFieldError message={form.fieldErrors.registration_number} />
                    </div>
                    <div>
                      <label className="block text-slate-700 font-medium mb-1">Licensing Body *</label>
                      <input
                        name="licensing_body"
                        value={licensingBody}
                        onChange={(e) => {
                          setLicensingBody(e.target.value);
                          form.clearFieldError('licensing_body');
                        }}
                        placeholder="e.g. KMPDC / NCK / PPB"
                        className={getInputErrorClass(
                          form.fieldErrors.licensing_body,
                          'w-full px-3 py-1.5 border rounded-lg bg-white'
                        )}
                      />
                      <FormFieldError message={form.fieldErrors.licensing_body} />
                    </div>
                  </div>
                </div>
              )}

              {requiresSuperAdminApproval && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-2 text-amber-950">
                  <div className="flex items-center gap-2 font-bold">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>SuperAdmin Approval Required for Administrator Role</span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-amber-900">
                    Facility Administrators cannot self-provision additional administrators. Submitting this form queues an approval request for Klinik SuperAdmin review.
                  </p>
                  <input
                    value={justification}
                    onChange={(e) => setJustification(e.target.value)}
                    placeholder="Operational justification for SuperAdmin review (optional)"
                    className="w-full px-3 py-1.5 border border-amber-300 rounded-lg bg-white text-slate-900"
                  />
                </div>
              )}

              <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-1 text-xs">
                <div className="flex items-center gap-2 font-bold text-emerald-950">
                  <Shield className="w-3.5 h-3.5 text-emerald-700" />
                  <span>
                    Authoritative Badge:{' '}
                    {formatAuthoritativeRoleBadge({
                      role,
                      clinicalDiscipline: isPractitionerRole ? clinicalDiscipline : undefined,
                    })}
                  </span>
                </div>
                <p className="text-[11px] text-emerald-900 leading-relaxed">
                  Sender identity: AfyaConnect | Klinik Telehealth &lt;info@klinik.co.ke&gt;. Account starts in PENDING INVITATION status with a single-use 48-hour activation link.
                </p>
              </div>
            </div>

            <div className="shrink-0 sticky bottom-0 z-20 flex items-center justify-between px-5 sm:px-6 py-3.5 border-t border-slate-200 bg-white/95 backdrop-blur-xs shadow-md">
              <button
                type="button"
                onClick={handleClose}
                disabled={form.isSubmitting}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <FormSubmitButton
                isSubmitting={form.isSubmitting}
                isSlow={form.isSlow}
                label={requiresSuperAdminApproval ? 'Submit for SuperAdmin Approval' : 'Provision & Send Invite →'}
                loadingLabel="Processing..."
                icon={<Mail className="w-4 h-4 text-white" />}
                className="px-5 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg shadow-md"
              />
            </div>
          </form>
        )}

        {provisioningResult && (
          <div className="flex items-center justify-end px-6 py-4 border-t border-slate-200 bg-slate-50">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Done &amp; Close
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
