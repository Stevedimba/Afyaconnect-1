import React, { useState, useEffect } from 'react';
import {
  UserCheck,
  UserX,
  Mail,
  Phone,
  Shield,
  AlertCircle,
  Loader2,
  X,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { Role, UserSession } from '../../types';
import { api } from '../../services/api';
import { validateAndNormalizePhoneNumber } from '../../utils/phoneValidation';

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

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDeactivateConfirm, setShowDeactivateConfirm] = useState(false);

  useEffect(() => {
    if (user && isOpen) {
      setName(user.name || '');
      setEmail(user.email || '');
      setPhone(user.phone || '');
      setRole(user.role);
      setStatus(user.status === 'suspended' ? 'suspended' : 'active');
      setEmployeeId(user.employee_id || '');
      setError(null);
      setShowDeactivateConfirm(false);
    }
  }, [user, isOpen]);

  if (!isOpen || !user) return null;

  const isEditingSelf = user.id === currentUserId;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Staff member full name is required.');
      return;
    }

    if (!email.trim()) {
      setError('Email address is required.');
      return;
    }

    // Validate phone number with Kenyan & International E.164 rules
    const phoneVal = validateAndNormalizePhoneNumber(phone);
    if (!phoneVal.valid) {
      setError(phoneVal.error || 'Please provide a valid phone number.');
      return;
    }

    // Role safety: Pharmacy Admin cannot promote anyone to Admin or SuperAdmin
    if (currentUserRole === 'admin' && (role === 'admin' || role === 'superadmin') && user.role !== role) {
      setError('Permission denied: Pharmacy Administrators cannot assign Admin or SuperAdmin privileges.');
      return;
    }

    // If changing status from active to suspended, show confirmation dialog first
    if (user.status === 'active' && status === 'suspended' && !showDeactivateConfirm) {
      setShowDeactivateConfirm(true);
      return;
    }

    setIsSubmitting(true);

    try {
      const updated = await api.updateUser(user.id, {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phoneVal.normalized,
        role: isEditingSelf ? user.role : role,
        status,
        employee_id: employeeId.trim() || undefined,
      });

      onUserUpdated(updated);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to update staff details');
    } finally {
      setIsSubmitting(false);
      setShowDeactivateConfirm(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full max-h-[90vh] sm:max-h-[85vh] flex flex-col overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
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
              onClick={(e) => {
                const form = (e.currentTarget.closest('.bg-white') as HTMLElement)?.querySelector('form');
                if (form) form.requestSubmit();
              }}
              disabled={isSubmitting}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg text-xs shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span>Save</span>
            </button>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-700 p-1.5 rounded-md hover:bg-slate-100 cursor-pointer"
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
                disabled={isSubmitting}
                className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white font-medium rounded-lg text-xs cursor-pointer"
              >
                {isSubmitting ? 'Suspending...' : 'Yes, Suspend Account'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowDeactivateConfirm(false);
                  setStatus('active');
                }}
                className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-medium rounded-lg text-xs cursor-pointer"
              >
                Keep Active
              </button>
            </div>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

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
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Staff full name"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">
                Staff / Employee ID
              </label>
              <input
                type="text"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                placeholder="EMP-1234"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 font-mono focus:ring-1 focus:ring-slate-900 focus:outline-none"
              />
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
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="staff@pharmacy.co.ke"
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">
                Phone Number <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+254 7XX XXX XXX or 07XXXXXXXX"
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-slate-900 font-mono focus:ring-1 focus:ring-slate-900 focus:outline-none"
                  required
                />
              </div>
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
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-200/60 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold rounded-lg text-xs transition-colors flex items-center gap-2 cursor-pointer shadow-sm"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving Changes...</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Save Staff Details &rarr;</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
