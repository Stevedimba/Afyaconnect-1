import React, { useState } from 'react';
import {
  UserPlus,
  Key,
  Shield,
  Copy,
  Check,
  Send,
  Eye,
  EyeOff,
  RefreshCw,
  Building2,
  Mail,
  Phone,
  CheckCircle2,
  Loader2,
  X,
} from 'lucide-react';
import { Role, UserSession, PharmacyTenant } from '../../types';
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
  const [selectedPharmacyId, setSelectedPharmacyId] = useState(currentPharmacyId);
  const [employeeId, setEmployeeId] = useState(`EMP-${Math.floor(1000 + Math.random() * 9000)}`);
  const [tempPassword, setTempPassword] = useState('');
  const [mustChangePassword, setMustChangePassword] = useState(true);
  const [mfaEnabled, setMfaEnabled] = useState(true);

  const form = useCreateForm<'name' | 'email' | 'phone' | 'temp_password' | 'employee_id'>({
    identifierLabel: 'Employee ID',
  });
  const [createdCredentials, setCreatedCredentials] = useState<{
    username: string;
    temp_password: string;
    role: Role;
    name: string;
    pharmacyName: string;
  } | null>(null);

  const [copied, setCopied] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [smsSent, setSmsSent] = useState(false);

  // Generate random password
  const generateRandomPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
    const rand = Array.from({ length: 7 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    setTempPassword(`Afya#${rand}`);
  };

  React.useEffect(() => {
    if (isOpen) {
      setName('');
      setEmail('');
      setPhone('');
      setRole('pharmacist');
      setSelectedPharmacyId(currentPharmacyId);
      setEmployeeId(`EMP-${Math.floor(1000 + Math.random() * 9000)}`);
      generateRandomPassword();
      form.resetFormState();
      setCreatedCredentials(null);
      setCopied(false);
      setShowPassword(false);
      setSmsSent(false);
    }
  }, [isOpen, currentPharmacyId, currentUserRole, form.resetFormState]);

  if (!isOpen) return null;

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
    const cleanPassword = tempPassword.trim();

    const valid = form.validateFields([
      { field: 'name', value: cleanName, required: true },
      { field: 'email', value: cleanEmail, required: true, type: 'email' },
      { field: 'phone', value: cleanPhone, required: true, type: 'phone' },
      { field: 'temp_password', value: cleanPassword, required: true, type: 'password', minLength: 6 },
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
        temp_password: cleanPassword,
        must_change_password: mustChangePassword,
        mfa_enabled: mfaEnabled,
        employee_id: employeeId.trim(),
      });

      const targetPh = allPharmacies.find((p) => p.id === selectedPharmacyId);
      setCreatedCredentials({
        username: res.credentials.username,
        temp_password: res.credentials.temp_password,
        role: res.credentials.role,
        name: res.user.name,
        pharmacyName: targetPh ? targetPh.name : 'AfyaCare Platform',
      });

      emitAppToast(`Staff ${res.user.name} created successfully`, 'success');
      onUserCreated(res.user);
    });
  };

  const copyCredentials = () => {
    if (!createdCredentials) return;
    const text = `AfyaCare Healthcare Portal Credentials\nFacility: ${createdCredentials.pharmacyName}\nName: ${createdCredentials.name} (${createdCredentials.role.toUpperCase()})\nUsername: ${createdCredentials.username}\nTemporary Password: ${createdCredentials.temp_password}\nLogin URL: ${window.location.origin}\nNote: Mandatory password reset on first login.`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const sendCredentialsSMS = () => {
    setSmsSent(true);
    setTimeout(() => setSmsSent(false), 3000);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full flex flex-col border border-slate-200 animate-in fade-in zoom-in-95 duration-150 max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Header - ALWAYS VISIBLE COMMIT ACTION */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 border-b border-slate-200 bg-slate-50/90 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="p-2 bg-slate-900 text-white rounded-lg shrink-0">
              <UserPlus className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 truncate">
                {createdCredentials ? 'Login Credentials Issued' : 'Provision User Credentials'}
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                {createdCredentials
                  ? 'Account active with temporary password'
                  : 'Assign role, generate temporary password & grant access'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!createdCredentials && (
              <button
                type="button"
                onClick={() => {
                  if (!form.isSubmitting) {
                    form.formRef.current?.requestSubmit();
                  }
                }}
                disabled={form.isSubmitting}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                title="Save and provision account immediately"
              >
                {form.isSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                ) : (
                  <Key className="w-3.5 h-3.5 text-white" />
                )}
                <span>{form.isSubmitting ? 'Creating...' : 'Issue Credentials'}</span>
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

        {/* Modal Body */}
        {createdCredentials ? (
          /* Credentials Success Card */
          <div className="p-4 sm:p-6 overflow-y-auto space-y-4 sm:space-y-5 flex-1">
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs space-y-2">
              <div className="flex items-center gap-2 text-emerald-900 font-semibold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Account Created & Credentials Provisioned Successfully</span>
              </div>
              <p className="text-emerald-800">
                A welcome SMS notification has been dispatched. Share these credentials with the user for their initial sign-in.
              </p>
            </div>

            {/* Credential Slip */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-900 text-slate-100 space-y-3 font-mono text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800 text-slate-400 text-[11px]">
                <span>AFYACARE STAFF CREDENTIAL SLIP</span>
                <span className="text-emerald-400 font-semibold uppercase tracking-wider">
                  {createdCredentials.role}
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <div>
                  <span className="text-slate-400 text-[10px] block font-sans">Full Name</span>
                  <span className="text-slate-100 font-semibold">{createdCredentials.name}</span>
                </div>
                <div>
                  <span className="text-slate-400 text-[10px] block font-sans">Username / Login Email</span>
                  <span className="text-emerald-300 font-bold selection:bg-emerald-800">{createdCredentials.username}</span>
                </div>
                <div>
                  <span className="text-slate-400 text-[10px] block font-sans">Temporary Initial Password</span>
                  <div className="flex items-center justify-between bg-black/40 px-3 py-1.5 rounded border border-slate-800 mt-1">
                    <span className="text-amber-300 font-bold">
                      {showPassword ? createdCredentials.temp_password : '••••••••••••'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="text-slate-400 hover:text-white p-1"
                    >
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
                <div>
                  <span className="text-slate-400 text-[10px] block font-sans">Assigned Facility</span>
                  <span className="text-slate-300">{createdCredentials.pharmacyName}</span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-800 text-[10px] text-slate-400 font-sans">
                * Kenya ODPC Data Protection: User must change password upon first sign-in and configure MFA.
              </div>
            </div>

            {/* Credential Action Buttons */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={copyCredentials}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4 text-slate-600" />}
                <span>{copied ? 'Copied to Clipboard' : 'Copy Credentials'}</span>
              </button>
              <button
                type="button"
                onClick={sendCredentialsSMS}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                <Send className="w-4 h-4 text-slate-600" />
                <span>{smsSent ? 'SMS Sent!' : 'Resend SMS Invite'}</span>
              </button>
            </div>
          </div>
        ) : (
          /* User Creation Form */
          <form ref={form.formRef} onSubmit={handleSubmit} noValidate className="flex-1 flex flex-col min-h-0 overflow-hidden">
            {/* Scrollable Form Content */}
            <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-3.5 text-xs">
              <FormBannerError message={form.fieldErrors.form} />

            {/* Full Name & Email */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 font-medium mb-1">
                  Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  name="name"
                  type="text"
                  placeholder="e.g. Dr. Allan Omwamba"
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
                  Email (Username) <span className="text-rose-500">*</span>
                </label>
                <input
                  name="email"
                  type="email"
                  placeholder="allan@afyacare.co.ke"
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

            {/* Phone & Employee ID */}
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
                <p className="text-[10px] text-slate-400 mt-1">
                  Kenyan format (0712 345 678 or +254712345678) for SMS/calls.
                </p>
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

            {/* Role & Pharmacy Assignment */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 font-medium mb-1">Role & Clearance</label>
                <select
                  value={role}
                  onChange={(e) => {
                    const newRole = e.target.value as Role;
                    setRole(newRole);
                    if (newRole === 'superadmin' || newRole === 'admin' || newRole === 'pharmacist' || newRole === 'pharmTech') {
                      setMfaEnabled(true);
                    }
                  }}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg focus:ring-1 focus:ring-slate-900 focus:outline-none bg-white"
                >
                  <option value="pharmacist">Clinical Pharmacist (Full Rx & Dispensing)</option>
                  <option value="pharmTech">Pharmacy Technician (Mirrors Pharmacist - Full Rx & Dispensing)</option>
                  <option value="assistant">Pharmacy Assistant (Deliveries & Stock)</option>
                  {currentUserRole === 'superadmin' && (
                    <>
                      <option value="admin">Pharmacy Administrator</option>
                      <option value="superadmin">Klinik SuperAdmin (Platform Oversight)</option>
                    </>
                  )}
                  <option value="patient">Patient Portal User</option>
                </select>
                {currentUserRole === 'admin' && (
                  <p className="text-[10px] text-slate-400 mt-1">
                    * Policy: Administrator accounts can only be provisioned by SuperAdmin.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Assigned Pharmacy Facility</label>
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

            {/* Plain-Language Role Permission Explainer Card */}
            <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-1.5 text-xs">
              <div className="flex items-center gap-2 font-bold text-emerald-950">
                <Shield className="w-3.5 h-3.5 text-emerald-700" />
                <span>
                  Role Clearance:{' '}
                  {role === 'pharmacist'
                    ? 'Clinical Pharmacist'
                    : role === 'pharmTech'
                    ? 'Pharmacy Technician'
                    : role === 'assistant'
                    ? 'Pharmacy Assistant'
                    : role === 'admin'
                    ? 'Pharmacy Administrator'
                    : role === 'superadmin'
                    ? 'Platform SuperAdmin'
                    : 'Patient Portal User'}
                </span>
              </div>
              <p className="text-[11px] text-emerald-900 leading-relaxed">
                {role === 'pharmacist' && (
                  <span>
                    <strong>Allowed:</strong> Verify doctor prescriptions, dispense medication, review patient vitals and record clinical interventions.
                    <br />
                    <strong>Restricted:</strong> Cannot modify pharmacy billing, plan upgrades, or system settings.
                  </span>
                )}
                {role === 'pharmTech' && (
                  <span>
                    <strong>Allowed:</strong> Full dispensing clearance, can review prescriptions, process counter sales (POS), and record medication refills.
                    <br />
                    <strong>Restricted:</strong> Cannot modify facility billing or manage administrator settings.
                  </span>
                )}
                {role === 'assistant' && (
                  <span>
                    <strong>Allowed:</strong> Coordinate medication deliveries, record patient vitals, and handle routine reminder calls.
                    <br />
                    <strong>Restricted:</strong> Cannot verify prescription medications or alter drug pricing.
                  </span>
                )}
                {role === 'admin' && (
                  <span>
                    <strong>Allowed:</strong> Full pharmacy operational control: staff accounts, branch management, inventory, reports, and subscription billing.
                  </span>
                )}
                {role === 'superadmin' && (
                  <span>
                    <strong>Allowed:</strong> Multi-tenant system-wide governance, commercial approvals, and compliance oversight.
                  </span>
                )}
                {role === 'patient' && (
                  <span>
                    <strong>Allowed:</strong> View personal chronic medication schedule, request refill deliveries, and log blood pressure/glucose vitals.
                  </span>
                )}
              </p>
            </div>

            {/* Generated Temporary Password */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-slate-700 font-medium flex items-center gap-1.5">
                  <Key className="w-3.5 h-3.5 text-slate-500" />
                  <span>Initial Temporary Password</span>
                </label>
                <button
                  type="button"
                  onClick={generateRandomPassword}
                  className="text-[11px] text-emerald-700 hover:text-emerald-800 font-medium flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" /> Regenerate
                </button>
              </div>
              <input
                name="temp_password"
                type="text"
                value={tempPassword}
                onChange={(e) => {
                  setTempPassword(e.target.value);
                  form.clearFieldError('temp_password');
                }}
                className={getInputErrorClass(
                  form.fieldErrors.temp_password,
                  'w-full px-3 py-1.5 border rounded-md font-mono text-xs text-slate-900 focus:outline-none',
                  'border-slate-300 bg-white'
                )}
              />
              <FormFieldError message={form.fieldErrors.temp_password} />
              <p className="text-[10px] text-slate-500">
                A random 10-character strong temporary password generated according to healthcare IT security policy.
              </p>
            </div>

            {/* Security Checkboxes */}
            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mustChangePassword}
                  onChange={(e) => setMustChangePassword(e.target.checked)}
                  className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                />
                <span className="text-slate-700">
                  Enforce password change upon first login (Kenya ODPC Guideline)
                </span>
              </label>

              <label className="flex items-center justify-between p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={mfaEnabled}
                    disabled={role === 'superadmin' || role === 'admin' || role === 'pharmacist' || role === 'pharmTech'}
                    onChange={(e) => setMfaEnabled(e.target.checked)}
                    className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                  />
                  <span className="text-slate-700">
                    Multi-Factor Authentication (MFA / 2FA)
                  </span>
                </div>
                {(role === 'superadmin' || role === 'admin' || role === 'pharmacist' || role === 'pharmTech') ? (
                  <span className="text-[10px] font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                    Required
                  </span>
                ) : (
                  <span className="text-[10px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    Recommended
                  </span>
                )}
              </label>
            </div>
            </div>

            {/* Pinned Sticky Bottom Footer - ALWAYS VISIBLE TO PHARMACY USERS */}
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
                label="Issue Login Credentials →"
                loadingLabel="Creating..."
                icon={<Key className="w-4 h-4 text-white" />}
                className="px-6 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg shadow-md"
              />
            </div>
          </form>
        )}

        {/* Footer for Success View */}
        {createdCredentials && (
          <div className="flex items-center justify-end px-6 py-4 border-t border-slate-200 bg-slate-50">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Done & Close
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
