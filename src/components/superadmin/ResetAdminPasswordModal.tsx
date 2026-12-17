import React, { useState, useEffect } from 'react';
import {
  Lock,
  Key,
  RefreshCw,
  Copy,
  Check,
  Eye,
  EyeOff,
  Building2,
  Users,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  X,
  Search,
  Sparkles,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react';
import { UserSession, PharmacyTenant } from '../../types';
import { api } from '../../services/api';
import { useCreateForm, emitAppToast } from '../../hooks/useCreateForm';
import { FormBannerError, FormFieldError, FormSubmitButton, getInputErrorClass } from '../common/FormError';

interface ResetAdminPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetUser?: UserSession | null;
  targetPharmacyId?: string | null;
  pharmacies: PharmacyTenant[];
  onSuccess?: (updatedUser: UserSession) => void;
}

export const ResetAdminPasswordModal: React.FC<ResetAdminPasswordModalProps> = ({
  isOpen,
  onClose,
  targetUser,
  targetPharmacyId,
  pharmacies,
  onSuccess,
}) => {
  const [allUsers, setAllUsers] = useState<UserSession[]>([]);
  const [selectedUser, setSelectedUser] = useState<UserSession | null>(targetUser || null);
  const [selectedPharmacyFilter, setSelectedPharmacyFilter] = useState<string>(targetPharmacyId || 'all');
  const [passwordMode, setPasswordMode] = useState<'auto' | 'custom'>('auto');
  const [customPassword, setCustomPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [requireChangeOnLogin, setRequireChangeOnLogin] = useState(true);
  const [reason, setReason] = useState('SuperAdmin credential recovery & authorization reset');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterRole, setFilterRole] = useState<'all' | 'admin' | 'staff'>('admin');
  const [fetchingUsers, setFetchingUsers] = useState(false);
  const resetForm = useCreateForm<'custom_password' | 'user_select'>();
  const [result, setResult] = useState<{
    user: UserSession;
    newPassword: string;
    pharmacyName: string;
    resetAt: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      resetForm.resetFormState();
      setResult(null);
      setCopied(false);
      setCustomPassword('');
      setPasswordMode('auto');
      if (targetPharmacyId) {
        setSelectedPharmacyFilter(targetPharmacyId);
      } else {
        setSelectedPharmacyFilter('all');
      }
      if (targetUser) {
        setSelectedUser(targetUser);
      }
      loadUsers();
    }
  }, [isOpen, targetUser, targetPharmacyId]);

  const loadUsers = async () => {
    setFetchingUsers(true);
    try {
      const list = await api.getUsers();
      setAllUsers(list);
      if (targetUser) {
        setSelectedUser(targetUser);
      } else if (targetPharmacyId) {
        const pharmAdmin =
          list.find((u) => u.pharmacy_id === targetPharmacyId && u.role === 'admin') ||
          list.find((u) => u.pharmacy_id === targetPharmacyId);
        if (pharmAdmin) {
          setSelectedUser(pharmAdmin);
        } else if (list.length > 0) {
          setSelectedUser(list.find((u) => u.role === 'admin') || list[0]);
        }
      } else if (list.length > 0) {
        // Pre-select first admin if available
        const firstAdmin = list.find((u) => u.role === 'admin') || list[0];
        setSelectedUser(firstAdmin);
      }
    } catch (err: any) {
      console.error('Failed to load user list', err);
    } finally {
      setFetchingUsers(false);
    }
  };

  if (!isOpen) return null;

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const isValid = resetForm.validateFields([
      {
        field: 'user_select',
        value: selectedUser?.id || '',
        required: true,
        requiredMessage: 'Please select an administrator or staff member',
      },
      ...(passwordMode === 'custom'
        ? [
            {
              field: 'custom_password' as const,
              value: customPassword,
              required: true,
              type: 'password' as const,
              minLength: 6,
            },
          ]
        : []),
    ]);
    if (!isValid || !selectedUser) return;

    await resetForm.runSubmit(async () => {
      const payloadPassword = passwordMode === 'custom' ? customPassword.trim() : undefined;
      const res = await api.resetUserPassword(selectedUser.id, payloadPassword, requireChangeOnLogin, reason);

      const targetPharmacy = pharmacies.find((p) => p.id === selectedUser.pharmacy_id);
      const pharmName = targetPharmacy ? targetPharmacy.name : 'AfyaCare Platform';

      const updatedUser: UserSession = {
        ...selectedUser,
        temp_password: res.temp_password,
        must_change_password: requireChangeOnLogin,
      };

      setResult({
        user: updatedUser,
        newPassword: res.temp_password,
        pharmacyName: pharmName,
        resetAt: new Date().toLocaleTimeString(),
      });
      emitAppToast(`Password reset for ${selectedUser.name} successfully`, 'success');

      if (onSuccess) {
        onSuccess(updatedUser);
      }
    });
  };

  const copyCredentialsSlip = () => {
    if (!result) return;
    const slipText = `=========================================
AFYACARE CLINICAL PORTAL CREDENTIALS SLIP
=========================================
Facility:        ${result.pharmacyName}
User Name:       ${result.user.name}
Assigned Role:   ${result.user.role.toUpperCase()}
Email / Login:   ${result.user.email}
New Password:    ${result.newPassword}
Password Policy: Must change on next sign in
Portal URL:      ${window.location.origin}
Reset By:        SuperAdmin Authority
Timestamp:       ${new Date().toISOString()}
=========================================
Notice: Share securely with authorized administrator only.`;

    navigator.clipboard.writeText(slipText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const filteredUsers = allUsers.filter((u) => {
    const matchesSearch =
      u.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.role.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (u.pharmacy_id && u.pharmacy_id.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesPharmacy =
      selectedPharmacyFilter === 'all' || u.pharmacy_id === selectedPharmacyFilter;

    if (!matchesPharmacy) return false;

    if (filterRole === 'admin') {
      return matchesSearch && u.role === 'admin';
    }
    if (filterRole === 'staff') {
      return matchesSearch && u.role !== 'admin' && u.role !== 'superadmin';
    }
    return matchesSearch;
  });

  const getPharmacyName = (pharmacyId: string) => {
    const ph = pharmacies.find((p) => p.id === pharmacyId);
    return ph ? ph.name : pharmacyId;
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150 items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white shadow-2xl w-full flex flex-col border border-slate-200 my-auto rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center shrink-0">
              <Key className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold tracking-tight">
                  Reset Administrator Password
                </h2>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-amber-400 text-slate-950 uppercase">
                  SuperAdmin
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Privileged credential regeneration with automated audit trail logging
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          <FormBannerError message={resetForm.fieldErrors.form || resetForm.fieldErrors.user_select} />

          {result ? (
            /* SUCCESS STATE: Credentials Slip */
            <div className="space-y-4 animate-in fade-in zoom-in-95 duration-150">
              <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="text-xs">
                  <div className="font-bold text-emerald-950">
                    Administrator Password Successfully Reset
                  </div>
                  <div className="text-emerald-800 mt-0.5">
                    Credentials have been updated and synced to the secure database. You can now copy and dispatch this slip.
                  </div>
                </div>
              </div>

              {/* Printable / Copyable Credential Slip Card */}
              <div className="bg-slate-950 text-slate-100 rounded-xl p-4.5 border border-slate-800 font-mono text-xs space-y-3 relative overflow-hidden shadow-inner">
                <div className="flex items-center justify-between pb-2.5 border-b border-slate-800 text-slate-400 text-[11px]">
                  <span className="flex items-center gap-1.5 font-sans font-semibold text-slate-300">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    OFFICIAL AUTHENTICATION SLIP
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 uppercase font-bold">
                    {result.user.role}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-slate-400 text-[10px] block font-sans uppercase tracking-wider">Facility / Tenant</span>
                    <span className="text-slate-200 font-bold font-sans text-xs truncate block">{result.pharmacyName}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[10px] block font-sans uppercase tracking-wider">Administrator</span>
                    <span className="text-slate-200 font-bold font-sans text-xs">{result.user.name}</span>
                  </div>
                </div>

                <div>
                  <span className="text-slate-400 text-[10px] block font-sans uppercase tracking-wider">Login Username / Email</span>
                  <span className="text-emerald-400 font-bold text-xs select-all">{result.user.email}</span>
                </div>

                <div className="p-3 rounded-lg bg-black/60 border border-slate-800">
                  <span className="text-amber-400 text-[10px] block font-sans uppercase tracking-wider font-bold mb-1">
                    New Temporary Password
                  </span>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-amber-300 text-sm font-bold tracking-wider select-all">
                      {showPassword ? result.newPassword : '••••••••••••••••'}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="p-1.5 text-slate-400 hover:text-white rounded cursor-pointer transition-colors"
                        title={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(result.newPassword);
                          setCopied(true);
                          setTimeout(() => setCopied(false), 2000);
                        }}
                        className="px-2 py-1 text-[11px] font-sans font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded cursor-pointer transition-colors flex items-center gap-1"
                      >
                        {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>Copy</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 pt-1 font-sans">
                  <span>Mandatory change upon sign in: <strong className="text-emerald-400">Enforced</strong></span>
                  <span>Reset at: {result.resetAt}</span>
                </div>
              </div>

              {/* Action Buttons for Result */}
              <div className="flex flex-col sm:flex-row items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={copyCredentialsSlip}
                  className="w-full sm:flex-1 py-2 px-3.5 text-xs font-semibold text-slate-900 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-950" /> : <Copy className="w-4 h-4 text-emerald-950" />}
                  <span>{copied ? 'Slip Copied to Clipboard!' : 'Copy Full Credentials Slip'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setResult(null);
                    setCustomPassword('');
                    setPasswordMode('auto');
                  }}
                  className="w-full sm:w-auto py-2 px-3.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  Reset Another Account
                </button>
              </div>
            </div>
          ) : (
            /* RESET FORM */
            <form ref={resetForm.formRef} noValidate onSubmit={handleReset} className="space-y-4 text-xs font-sans">
              {/* Select Target Administrator */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-semibold text-slate-800">Select Administrator / Staff Account</label>
                  <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded">
                    <button
                      type="button"
                      onClick={() => setFilterRole('admin')}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer transition-colors ${
                        filterRole === 'admin'
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Admins Only
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilterRole('all')}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer transition-colors ${
                        filterRole === 'all'
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      All Users
                    </button>
                  </div>
                </div>

                {/* Filter Controls: Facility Dropdown & Search Bar */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-2">
                  <div className="relative">
                    <Building2 className="w-3.5 h-3.5 absolute left-2.5 top-3 text-slate-400 pointer-events-none" />
                    <select
                      value={selectedPharmacyFilter}
                      onChange={(e) => {
                        const newPharmId = e.target.value;
                        setSelectedPharmacyFilter(newPharmId);
                        if (newPharmId !== 'all') {
                          const match =
                            allUsers.find((u) => u.pharmacy_id === newPharmId && u.role === 'admin') ||
                            allUsers.find((u) => u.pharmacy_id === newPharmId);
                          if (match) setSelectedUser(match);
                        }
                      }}
                      className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-900 font-sans min-h-[40px] truncate"
                    >
                      <option value="all">All Facilities ({pharmacies.length})</option>
                      {pharmacies.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.county})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-3 text-slate-400 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Search admin name or email..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-900 font-sans min-h-[40px]"
                    />
                  </div>
                </div>

                {/* Users List Box */}
                <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 bg-white">
                  {fetchingUsers ? (
                    <div className="p-4 text-center text-slate-400">Loading user directory...</div>
                  ) : filteredUsers.length === 0 ? (
                    <div className="p-4 text-center text-slate-500">
                      No accounts found matching search filter.
                    </div>
                  ) : (
                    filteredUsers.map((u) => {
                      const isSelected = selectedUser?.id === u.id;
                      const pharmName = getPharmacyName(u.pharmacy_id);
                      return (
                        <div
                          key={u.id}
                          onClick={() => setSelectedUser(u)}
                          className={`p-2.5 flex items-center justify-between cursor-pointer transition-colors ${
                            isSelected ? 'bg-amber-50/80 border-l-3 border-amber-500' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-slate-900 text-xs truncate">{u.name}</span>
                              <span
                                className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${
                                  u.role === 'admin'
                                    ? 'bg-purple-100 text-purple-800'
                                    : u.role === 'superadmin'
                                    ? 'bg-amber-100 text-amber-900'
                                    : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {u.role}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 truncate mt-0.5">
                              {u.email} · <span className="font-medium text-slate-700">{pharmName}</span>
                            </div>
                          </div>
                          {isSelected && (
                            <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Selected Target Summary Card */}
              {selectedUser && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold text-xs shrink-0">
                      {selectedUser.name.charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 text-xs truncate">
                        {selectedUser.name} ({selectedUser.role.toUpperCase()})
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono truncate">
                        {selectedUser.email}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded font-bold font-mono bg-emerald-100 text-emerald-800 shrink-0">
                    Target Set
                  </span>
                </div>
              )}

              {/* Password Regeneration Mode */}
              <div className="space-y-2">
                <label className="font-semibold text-slate-800 block">Password Generation Mode</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPasswordMode('auto')}
                    className={`p-2.5 rounded-lg border text-left cursor-pointer transition-all ${
                      passwordMode === 'auto'
                        ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-bold text-xs">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      Auto-Generate
                    </div>
                    <div className={`text-[10px] mt-1 ${passwordMode === 'auto' ? 'text-slate-300' : 'text-slate-500'}`}>
                      High-entropy secure temporary password (e.g. Afya#9xK2!m)
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPasswordMode('custom')}
                    className={`p-2.5 rounded-lg border text-left cursor-pointer transition-all ${
                      passwordMode === 'custom'
                        ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-bold text-xs">
                      <Lock className="w-3.5 h-3.5 text-emerald-400" />
                      Custom Password
                    </div>
                    <div className={`text-[10px] mt-1 ${passwordMode === 'custom' ? 'text-slate-300' : 'text-slate-500'}`}>
                      Specify a custom temporary password directly
                    </div>
                  </button>
                </div>

                {passwordMode === 'custom' && (
                  <div className="pt-2 animate-in fade-in duration-150">
                    <label className="font-semibold text-slate-700 block mb-1">
                      Enter Custom Temporary Password (min 6 chars)
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        name="custom_password"
                        value={customPassword}
                        onChange={(e) => {
                          setCustomPassword(e.target.value);
                          resetForm.clearFieldError('custom_password');
                        }}
                        placeholder="e.g. AfyaCareAdmin#2026"
                        className={getInputErrorClass(
                          resetForm.fieldErrors.custom_password,
                          'w-full px-3 py-2 text-xs font-mono border rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-900 pr-9',
                          'bg-white border-slate-300'
                        )}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                      >
                        {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <FormFieldError message={resetForm.fieldErrors.custom_password} />
                  </div>
                )}
              </div>

              {/* Policy Enforcements */}
              <div className="space-y-2 pt-1 border-t border-slate-100">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requireChangeOnLogin}
                    onChange={(e) => setRequireChangeOnLogin(e.target.checked)}
                    className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                  />
                  <span className="text-slate-700 font-medium">
                    Require administrator to set new password upon next sign-in (Recommended)
                  </span>
                </label>

                <div>
                  <label className="text-slate-600 font-medium block mb-1">
                    Administrative Reason / Audit Note
                  </label>
                  <input
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g. Facility handover, lockout recovery"
                    className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-900 font-sans"
                  />
                </div>
              </div>

              {/* Submit Buttons */}
              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={resetForm.isSubmitting}
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer min-h-[42px] sm:min-h-0 text-center disabled:opacity-50"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={resetForm.isSubmitting}
                  isSlow={resetForm.isSlow}
                  disabled={!selectedUser}
                  label="Reset Administrator Password"
                  loadingLabel="Resetting Password..."
                  icon={<Lock className="w-3.5 h-3.5" />}
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shadow-xs min-h-[44px] sm:min-h-0"
                />
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
