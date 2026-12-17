import React, { useState, useEffect } from 'react';
import {
  UserCheck,
  Mail,
  Phone,
  X,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { Role, UserSession } from '../../types';
import { api } from '../../services/api';
import { validateAndNormalizePhoneNumber } from '../../utils/phoneValidation';
import {
  useCreateForm,
  emitAppToast,
  FRIENDLY_FORM_ERRORS,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface EditUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserSession | null;
  currentUserRole: Role;
  currentUserId: string;
  onUserUpdated: (updatedUser: UserSession) => void;
}

export const EditUserModal: React.FC<EditUserModalProps> = ({
  isOpen,
  onClose,
  user,
  currentUserRole,
  currentUserId,
  onUserUpdated,
}) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<Role>('pharmacist');
  const [status, setStatus] = useState<'active' | 'suspended'>('active');
  const [employeeId, setEmployeeId] = useState('');
  const [showDeactivateConfirm, setShowDeactivateConfirm] = useState(false);

  const form = useCreateForm<'name' | 'email' | 'phone' | 'employee_id'>({
    identifierLabel: 'Employee ID',
  });

  useEffect(() => {
    if (user && isOpen) {
      setName(user.name || '');
      setEmail(user.email || '');
      setPhone(user.phone || '');
      setRole(user.role);
      setStatus(user.status === 'suspended' ? 'suspended' : 'active');
      setEmployeeId(user.employee_id || '');
      form.resetFormState();
      setShowDeactivateConfirm(false);
    }
  }, [user, isOpen, form.resetFormState]);

  if (!isOpen || !user) return null;

  const isEditingSelf = user.id === currentUserId;

  const handleClose = () => {
    if (form.isSubmitting) return;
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
    ]);
    if (!valid) return;

    const phoneVal = validateAndNormalizePhoneNumber(cleanPhone);
    if (!phoneVal.valid) {
      form.failField('phone', FRIENDLY_FORM_ERRORS.INVALID_PHONE, false);
      return;
    }

    if (currentUserRole === 'admin' && (role === 'admin' || role === 'superadmin') && user.role !== role) {
      form.setFieldError('form', FRIENDLY_FORM_ERRORS.PERMISSION);
      emitAppToast(FRIENDLY_FORM_ERRORS.PERMISSION, 'error');
      return;
    }

    if (user.status === 'active' && status === 'suspended' && !showDeactivateConfirm) {
      setShowDeactivateConfirm(true);
      return;
    }

    await form.runSubmit(async () => {
      const updated = await api.updateUser(user.id, {
        name: cleanName,
        email: cleanEmail,
        phone: phoneVal.normalized,
        role: isEditingSelf ? user.role : role,
        status,
        employee_id: employeeId.trim() || undefined,
      });

      emitAppToast(`Staff ${updated.name} updated successfully`, 'success');
      onUserUpdated(updated);
      form.resetFormState();
      setShowDeactivateConfirm(false);
      onClose();
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full flex flex-col border border-slate-200 animate-in fade-in zoom-in-95 duration-150 max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 bg-slate-900 text-white rounded-lg shrink-0">
              <UserCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 truncate">
                Edit Staff Profile &amp; Role Access
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                Update account details, contact phone, and operational clearance
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => form.formRef.current?.requestSubmit()}
              disabled={form.isSubmitting}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg text-xs shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span>{form.isSubmitting ? 'Saving...' : 'Save'}</span>
            </button>
            <button
              type="button"
              onClick={handleClose}
              disabled={form.isSubmitting}
              className="text-slate-400 hover:text-slate-700 p-1.5 rounded-md hover:bg-slate-100 cursor-pointer disabled:opacity-50"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Confirmation Banner for Deactivation */}
        {showDeactivateConfirm && (
          <div className="p-4 bg-amber-50 border-b border-amber-200 text-xs text-amber-950 space-y-2 shrink-0">
            <div className="flex items-center gap-2 font-bold text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>Confirm Account Deactivation</span>
            </div>
            <p className="text-[11px] text-amber-900 leading-relaxed">
              Are you sure you want to suspend access for <strong>{user.name}</strong>? They will be immediately blocked from signing in or dispensing medications until reactivated.
            </p>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleSubmit}
                disabled={form.isSubmitting}
                className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white font-medium rounded-lg text-xs cursor-pointer disabled:opacity-50"
              >
                {form.isSubmitting ? 'Saving...' : 'Yes, Suspend Account'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowDeactivateConfirm(false);
                  setStatus('active');
                }}
                disabled={form.isSubmitting}
                className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-medium rounded-lg text-xs cursor-pointer disabled:opacity-50"
              >
                Keep Active
              </button>
            </div>
          </div>
        )}

        {/* Form */}
        <form ref={form.formRef} onSubmit={handleSubmit} noValidate className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
            <FormBannerError message={form.fieldErrors.form} />

            {isEditingSelf && (
              <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-lg text-[11px] text-blue-900">
                * Notice: You are editing your own administrator profile. Role and privilege modifications are restricted to prevent self-privilege escalation.
              </div>
            )}

            {/* Full Name & Employee ID */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  name="name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    form.clearFieldError('name');
                  }}
                  placeholder="Staff full name"
                  className={getInputErrorClass(
                    form.fieldErrors.name,
                    'w-full px-3 py-2 border rounded-lg text-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none'
                  )}
                />
                <FormFieldError message={form.fieldErrors.name} />
              </div>
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Staff / Employee ID
                </label>
                <input
                  name="employee_id"
                  type="text"
                  value={employeeId}
                  onChange={(e) => {
                    setEmployeeId(e.target.value);
                    form.clearFieldError('employee_id');
                  }}
                  placeholder="EMP-1234"
                  className={getInputErrorClass(
                    form.fieldErrors.employee_id,
                    'w-full px-3 py-2 border rounded-lg text-slate-900 font-mono focus:ring-1 focus:ring-slate-900 focus:outline-none'
                  )}
                />
                <FormFieldError message={form.fieldErrors.employee_id} />
              </div>
            </div>

            {/* Email & Mandatory Phone Number */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Email / Login Username <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    name="email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      form.clearFieldError('email');
                    }}
                    placeholder="staff@pharmacy.co.ke"
                    className={getInputErrorClass(
                      form.fieldErrors.email,
                      'w-full pl-9 pr-3 py-2 border rounded-lg text-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none'
                    )}
                  />
                </div>
                <FormFieldError message={form.fieldErrors.email} />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Phone Number <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    name="phone"
                    type="text"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      form.clearFieldError('phone');
                    }}
                    placeholder="0712 345 678 or +254712345678"
                    className={getInputErrorClass(
                      form.fieldErrors.phone,
                      'w-full pl-9 pr-3 py-2 border rounded-lg text-slate-900 font-mono focus:ring-1 focus:ring-slate-900 focus:outline-none'
                    )}
                  />
                </div>
                <FormFieldError message={form.fieldErrors.phone} />
                <p className="text-[10px] text-slate-400 mt-1">
                  Mandatory Kenyan format (+2547XXXXXXXX or 07XXXXXXXX) for SMS/calls.
                </p>
              </div>
            </div>

            {/* Role and Account Status */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Assigned Role &amp; Clearance
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as Role)}
                  disabled={isEditingSelf}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none bg-white disabled:bg-slate-100 cursor-pointer"
                >
                  <option value="pharmacist">Clinical Pharmacist</option>
                  <option value="pharmTech">Pharmacy Technician</option>
                  <option value="assistant">Pharmacy Assistant</option>
                  <option value="patient">Patient Portal User</option>
                  {currentUserRole === 'superadmin' && (
                    <>
                      <option value="admin">Pharmacy Administrator</option>
                      <option value="superadmin">SuperAdmin</option>
                    </>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Account Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'active' | 'suspended')}
                  disabled={isEditingSelf}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none bg-white disabled:bg-slate-100 cursor-pointer"
                >
                  <option value="active">Active (Access Granted)</option>
                  <option value="suspended">Suspended / Deactivated</option>
                </select>
              </div>
            </div>
          </div>

          {/* Fixed Sticky Footer - ALWAYS VISIBLE */}
          <div className="shrink-0 flex items-center justify-between px-5 py-3 border-t border-slate-200 bg-slate-50/95 backdrop-blur-xs shadow-xs">
            <button
              type="button"
              onClick={handleClose}
              disabled={form.isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-200/60 transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <FormSubmitButton
              isSubmitting={form.isSubmitting}
              isSlow={form.isSlow}
              label="Save Staff Details →"
              loadingLabel="Saving..."
              icon={<Check className="w-3.5 h-3.5 text-emerald-400" />}
              className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg text-xs shadow-sm"
            />
          </div>
        </form>
      </div>
    </div>
  );
};
