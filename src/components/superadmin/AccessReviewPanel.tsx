import React, { useState, useEffect } from 'react';
import {
  Users,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  Key,
  Clock,
  Search,
  Filter,
  CheckCircle2,
  Lock,
  UserX,
  RefreshCw,
} from 'lucide-react';
import { AccessReviewUser, PharmacyTenant, UserSession } from '../../types';
import { api } from '../../services/api';
import { ResetAdminPasswordModal } from './ResetAdminPasswordModal';
import { emitAppToast, sanitizeFriendlyErrorMessage } from '../../hooks/useCreateForm';

interface AccessReviewPanelProps {
  pharmacies?: PharmacyTenant[];
  onResetPassword?: (user: UserSession) => void;
}

export const AccessReviewPanel: React.FC<AccessReviewPanelProps> = ({
  pharmacies = [],
  onResetPassword,
}) => {
  const [users, setUsers] = useState<AccessReviewUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterRiskOnly, setFilterRiskOnly] = useState(false);
  const [filterAdminsOnly, setFilterAdminsOnly] = useState(false);
  const [enforcingUserId, setEnforcingUserId] = useState<string | null>(null);
  const [internalResetModalOpen, setInternalResetModalOpen] = useState(false);
  const [internalResetTarget, setInternalResetTarget] = useState<UserSession | null>(null);

  useEffect(() => {
    loadAccessReview();
  }, []);

  const loadAccessReview = async () => {
    try {
      setLoading(true);
      const data = await api.getAccessReview();
      setUsers(data);
    } catch (err) {
      console.error('Failed to load access review', err);
    } finally {
      setLoading(false);
    }
  };

  const handleEnforceMFA = async (userId: string) => {
    try {
      setEnforcingUserId(userId);
      await api.enforceUserMFA(userId);
      await loadAccessReview();
      emitAppToast('Mandatory MFA policy successfully enforced on user account.', 'success');
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    } finally {
      setEnforcingUserId(null);
    }
  };

  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      u.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.tenant_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.role.toLowerCase().includes(searchTerm.toLowerCase());

    if (filterAdminsOnly && u.role !== 'admin') {
      return false;
    }

    if (filterRiskOnly) {
      return matchesSearch && (u.risk_flags.length > 0 || !u.mfa_enabled || u.is_dormant);
    }
    return matchesSearch;
  });

  const missingMfaCount = users.filter((u) => !u.mfa_enabled).length;
  const dormantCount = users.filter((u) => u.is_dormant).length;
  const excessivePermCount = users.filter((u) => u.has_excessive_permissions).length;

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gradient-to-r from-slate-50 via-white to-slate-50">
        <div>
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-purple-600" />
            <h2 className="text-sm font-bold text-slate-900 tracking-tight">
              Platform Access Review & Privilege Auditing
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Identify excessive permissions, dormant user accounts (&gt;30 days), and missing MFA enrollments across all tenant environments.
          </p>
        </div>

        <button
          onClick={loadAccessReview}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer transition-colors shadow-2xs self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Re-scan Privileges</span>
        </button>
      </div>

      {/* Metric summary */}
      <div className="p-4 sm:p-5 border-b border-slate-100 bg-slate-50/50 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3 bg-white border border-slate-200 rounded-lg flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400">Missing MFA Enrollment</span>
            <div className="text-lg font-bold text-amber-600 font-mono mt-0.5">{missingMfaCount} Accounts</div>
          </div>
          <Key className="w-5 h-5 text-amber-500" />
        </div>

        <div className="p-3 bg-white border border-slate-200 rounded-lg flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400">Dormant Accounts (&gt;30d)</span>
            <div className="text-lg font-bold text-rose-600 font-mono mt-0.5">{dormantCount} Inactive</div>
          </div>
          <Clock className="w-5 h-5 text-rose-500" />
        </div>

        <div className="p-3 bg-white border border-slate-200 rounded-lg flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400">Excessive Privilege Flags</span>
            <div className="text-lg font-bold text-purple-600 font-mono mt-0.5">{excessivePermCount} Flagged</div>
          </div>
          <ShieldAlert className="w-5 h-5 text-purple-500" />
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by staff name, email, tenant or role..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={filterAdminsOnly}
              onChange={(e) => setFilterAdminsOnly(e.target.checked)}
              className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
            />
            <span className="flex items-center gap-1 text-slate-800">
              <Key className="w-3.5 h-3.5 text-amber-600" />
              <span>Admins Only</span>
            </span>
          </label>

          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={filterRiskOnly}
              onChange={(e) => setFilterRiskOnly(e.target.checked)}
              className="rounded border-slate-300 text-purple-600 focus:ring-purple-500"
            />
            <span>Show Flagged Risk Accounts Only</span>
          </label>
        </div>
      </div>

      {/* User Review Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold tracking-wider">
            <tr>
              <th className="px-4 py-3">Staff Identity</th>
              <th className="px-4 py-3">Tenant Scope</th>
              <th className="px-4 py-3">Assigned Role</th>
              <th className="px-4 py-3">MFA Enrollment</th>
              <th className="px-4 py-3">Last Login / Activity</th>
              <th className="px-4 py-3">Risk Assessment</th>
              <th className="px-4 py-3 text-right">Remediation Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-sans">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  Scanning user directory and role bindings...
                </td>
              </tr>
            ) : filteredUsers.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  No accounts matching search criteria.
                </td>
              </tr>
            ) : (
              filteredUsers.map((u) => {
                const hasRisk = u.risk_flags.length > 0;
                return (
                  <tr key={u.id} className={hasRisk ? 'bg-amber-50/20 hover:bg-amber-50/40' : 'hover:bg-slate-50'}>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{u.name}</div>
                      <div className="text-[11px] text-slate-500 font-mono">{u.email}</div>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-700">
                      {u.tenant_name}
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-800">
                        {u.role}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {u.mfa_enabled ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                          <ShieldCheck className="w-3 h-3 text-emerald-600" />
                          Enforced
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-800 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded">
                          <AlertTriangle className="w-3 h-3 text-rose-600" />
                          Missing MFA
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                      <div>{new Date(u.last_login).toLocaleDateString()}</div>
                      <span className={`text-[10px] ${u.is_dormant ? 'text-rose-600 font-bold' : 'text-slate-400'}`}>
                        {u.days_inactive} days ago
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {u.risk_flags.length > 0 ? (
                        <div className="space-y-1">
                          {u.risk_flags.map((flag, idx) => (
                            <span
                              key={idx}
                              className="inline-block text-[10px] font-semibold text-rose-800 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded mr-1 mb-0.5"
                            >
                              {flag}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          Clean Profile
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => {
                            const target: UserSession = {
                              id: u.id,
                              pharmacy_id: u.tenant_id,
                              name: u.name,
                              email: u.email,
                              role: u.role,
                              phone: '',
                              status: 'active',
                              mfa_enabled: u.mfa_enabled,
                            };
                            if (onResetPassword) {
                              onResetPassword(target);
                            } else {
                              setInternalResetTarget(target);
                              setInternalResetModalOpen(true);
                            }
                          }}
                          className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer flex items-center gap-1 shadow-2xs ${
                            u.role === 'admin'
                              ? 'bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100'
                              : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'
                          }`}
                          title={`Reset password for ${u.name} (${u.role})`}
                        >
                          <Key className="w-3 h-3 text-amber-600 shrink-0" />
                          <span>Reset Password</span>
                        </button>

                        {!u.mfa_enabled ? (
                          <button
                            onClick={() => handleEnforceMFA(u.id)}
                            disabled={enforcingUserId === u.id}
                            className="px-2.5 py-1 text-[11px] font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
                          >
                            {enforcingUserId === u.id ? 'Applying...' : 'Enforce MFA'}
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Internal Reset Modal fallback */}
      {internalResetModalOpen && (
        <ResetAdminPasswordModal
          isOpen={internalResetModalOpen}
          onClose={() => {
            setInternalResetModalOpen(false);
            setInternalResetTarget(null);
          }}
          targetUser={internalResetTarget}
          pharmacies={pharmacies}
          onSuccess={() => {
            loadAccessReview();
          }}
        />
      )}
    </div>
  );
};
