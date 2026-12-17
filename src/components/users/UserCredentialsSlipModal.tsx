import React, { useState } from 'react';
import {
  Key,
  Shield,
  Copy,
  Check,
  Send,
  Eye,
  EyeOff,
  RefreshCw,
  Building2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  Lock,
} from 'lucide-react';
import { UserSession, PharmacyTenant } from '../../types';
import { api } from '../../services/api';

interface UserCredentialsSlipModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserSession | null;
  pharmacy: PharmacyTenant | null;
  onUserUpdated?: (updated: UserSession) => void;
}

export const UserCredentialsSlipModal: React.FC<UserCredentialsSlipModalProps> = ({
  isOpen,
  onClose,
  user,
  pharmacy,
  onUserUpdated,
}) => {
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const [isResetting, setIsResetting] = useState(false);
  const [showPassword, setShowPassword] = useState(true);
  const [copied, setCopied] = useState(false);
  const [smsSent, setSmsSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (isOpen && user) {
      setTempPassword(user.temp_password || null);
      setError(null);
      setCopied(false);
      setSmsSent(false);
    }
  }, [isOpen, user]);

  if (!isOpen || !user) return null;

  const handleResetPassword = async () => {
    setIsResetting(true);
    setError(null);
    try {
      const res = await api.resetUserPassword(user.id);
      setTempPassword(res.temp_password);
      if (onUserUpdated) {
        onUserUpdated({ ...user, temp_password: res.temp_password, must_change_password: true });
      }
    } catch (err: any) {
      setError(err.message || 'Failed to reset password');
    } finally {
      setIsResetting(false);
    }
  };

  const copyCredentials = () => {
    const pwd = tempPassword || '[Hidden for security - Click Reset to issue new password]';
    const text = `AfyaCare User Credentials\nName: ${user.name}\nUsername/Email: ${user.email}\nRole: ${user.role.toUpperCase()}\nTemporary Password: ${pwd}\nFacility: ${pharmacy?.name || 'AfyaCare'}\nPortal URL: ${window.location.origin}`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full flex flex-col border border-slate-200 animate-in fade-in zoom-in-95 duration-150 max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-200 bg-slate-50/50 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="p-2 bg-slate-900 text-white rounded-lg shrink-0">
              <Key className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 truncate">User Login Credentials</h2>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate">{user.name} ({user.role})</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-md hover:bg-slate-100 cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Credential Slip Card */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-900 text-slate-100 space-y-3 font-mono text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800 text-slate-400 text-[11px]">
              <span>AUTHENTICATION RECORD</span>
              <span className="text-emerald-400 font-semibold uppercase">{user.role}</span>
            </div>

            <div className="space-y-2 text-xs">
              <div>
                <span className="text-slate-400 text-[10px] block font-sans">Full Name</span>
                <span className="text-slate-100 font-semibold">{user.name}</span>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block font-sans">Username / Email</span>
                <span className="text-emerald-300 font-bold">{user.email}</span>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block font-sans">Temporary Initial Password</span>
                <div className="flex items-center justify-between bg-black/40 px-3 py-2 rounded border border-slate-800 mt-1">
                  <span className="text-amber-300 font-bold">
                    {tempPassword ? (showPassword ? tempPassword : '••••••••••••') : '••••••••••••'}
                  </span>
                  {tempPassword && (
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="text-slate-400 hover:text-white p-1"
                    >
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  )}
                </div>
              </div>
              <div className="flex justify-between items-center text-[11px] pt-1">
                <div>
                  <span className="text-slate-400 text-[10px] block font-sans">Facility</span>
                  <span className="text-slate-300">{pharmacy?.name || user.pharmacy_id}</span>
                </div>
                <div className="text-right">
                  <span className="text-slate-400 text-[10px] block font-sans">MFA Enforced</span>
                  <span className="text-emerald-400 font-medium">{user.mfa_enabled ? 'Active (SMS)' : 'Disabled'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={copyCredentials}
              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer min-h-[44px] shadow-2xs"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4 text-slate-600" />}
              <span>{copied ? 'Copied to Clipboard' : 'Copy Credentials'}</span>
            </button>
            <button
              type="button"
              onClick={handleResetPassword}
              disabled={isResetting}
              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer min-h-[44px] shadow-xs"
            >
              {isResetting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4" />
                  Reset Password
                </>
              )}
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-4 sm:px-6 py-3 sm:py-4 border-t border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer min-h-[40px]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
