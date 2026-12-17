import React, { useState, useEffect } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Clock,
  CheckCircle2,
  User,
  Building2,
  Calendar,
  ArrowRight,
  ShieldAlert,
  Radio,
  FileCheck,
  Key,
  X,
  RefreshCw,
} from 'lucide-react';
import { ActionRequiredItem } from '../../types';
import { api } from '../../services/api';
import { emitAppToast, useCreateForm } from '../../hooks/useCreateForm';
import { FormBannerError, FormFieldError, FormSubmitButton, getInputErrorClass } from '../common/FormError';

interface ActionRequiredPanelProps {
  onRefreshParent?: () => void;
  onNavigateToTab?: (tabId: string) => void;
}

export const ActionRequiredPanel: React.FC<ActionRequiredPanelProps> = ({
  onRefreshParent,
  onNavigateToTab,
}) => {
  const [items, setItems] = useState<ActionRequiredItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [resolvingItem, setResolvingItem] = useState<ActionRequiredItem | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [filterSeverity, setFilterSeverity] = useState<'all' | 'critical' | 'high' | 'medium' | 'low'>('all');

  const resolveForm = useCreateForm<'resolutionNotes'>();

  useEffect(() => {
    loadItems();
  }, []);

  const loadItems = async () => {
    try {
      setLoading(true);
      const data = await api.getActionRequired();
      setItems(data);
    } catch (err) {
      console.error('Failed to load action items', err);
    } finally {
      setLoading(false);
    }
  };

  const handleResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingItem) return;
    const ok = resolveForm.validateFields([
      { field: 'resolutionNotes', value: resolutionNotes, required: true },
    ]);
    if (!ok) return;

    await resolveForm.runSubmit(async () => {
      await api.resolveActionItem(resolvingItem.id, resolutionNotes.trim());
      setResolvingItem(null);
      setResolutionNotes('');
      resolveForm.resetFormState();
      emitAppToast('Action item resolved and signed.', 'success');
      await loadItems();
      if (onRefreshParent) onRefreshParent();
    });
  };

  const unresolvedItems = items.filter((item) => item.status !== 'resolved');
  const filteredItems = filterSeverity === 'all'
    ? unresolvedItems
    : unresolvedItems.filter((item) => item.severity === filterSeverity);

  const getSeverityBadge = (severity: ActionRequiredItem['severity']) => {
    switch (severity) {
      case 'critical':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-rose-800 bg-rose-100 border border-rose-200 px-2 py-0.5 rounded">
            <ShieldAlert className="w-3 h-3 text-rose-600" />
            CRITICAL
          </span>
        );
      case 'high':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-100 border border-amber-200 px-2 py-0.5 rounded">
            <AlertTriangle className="w-3 h-3 text-amber-600" />
            HIGH
          </span>
        );
      case 'medium':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-blue-800 bg-blue-100 border border-blue-200 px-2 py-0.5 rounded">
            MEDIUM
          </span>
        );
      case 'low':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
            LOW
          </span>
        );
    }
  };

  const getCategoryIcon = (category: ActionRequiredItem['category']) => {
    switch (category) {
      case 'onboarding':
        return <Building2 className="w-4 h-4 text-amber-600" />;
      case 'license':
        return <FileCheck className="w-4 h-4 text-purple-600" />;
      case 'security':
      case 'mfa':
        return <Key className="w-4 h-4 text-rose-600" />;
      case 'communication':
      case 'integration':
        return <Radio className="w-4 h-4 text-blue-600" />;
      default:
        return <AlertOctagon className="w-4 h-4 text-slate-600" />;
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      {/* Panel Header */}
      <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gradient-to-r from-rose-50/40 via-white to-amber-50/30">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-rose-100 border border-rose-200 flex items-center justify-center shrink-0">
            <AlertOctagon className="w-4 h-4 text-rose-600" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900 tracking-tight">
                Action Required — Unresolved Platform Issues
              </h2>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-600 text-white font-mono">
                {unresolvedItems.length}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              High-priority operational blocks across onboarding, licensing, MFA, telephony & payment integrations
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {(['all', 'critical', 'high', 'medium', 'low'] as const).map((sev) => (
            <button
              key={sev}
              onClick={() => setFilterSeverity(sev)}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md uppercase tracking-wider transition-colors cursor-pointer ${
                filterSeverity === sev
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {sev}
            </button>
          ))}
          <button
            onClick={loadItems}
            title="Refresh action queue"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer ml-1"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Content list */}
      <div className="divide-y divide-slate-100">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Checking open interventions...</div>
        ) : filteredItems.length === 0 ? (
          <div className="p-8 text-center">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
            <div className="text-xs font-bold text-slate-900">Zero Unresolved Actions in this Scope</div>
            <div className="text-[11px] text-slate-500 mt-0.5">All regulatory, onboarding and security items are fully resolved.</div>
          </div>
        ) : (
          filteredItems.map((item) => (
            <div
              key={item.id}
              className="p-4 sm:p-5 hover:bg-slate-50/70 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {getSeverityBadge(item.severity)}
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded capitalize">
                    {getCategoryIcon(item.category)}
                    {item.category}
                  </span>
                  {item.tenant_name && (
                    <span className="text-[11px] font-mono text-slate-600 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded truncate max-w-[200px]">
                      {item.tenant_name}
                    </span>
                  )}
                  <span className="text-[11px] text-rose-600 font-mono flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-rose-500" />
                    Due: <strong>{item.due_date}</strong>
                  </span>
                </div>

                <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                  {item.title}
                </h3>

                <p className="text-xs text-slate-600 leading-relaxed">
                  {item.description}
                </p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 pt-1">
                  <span className="flex items-center gap-1">
                    <User className="w-3 h-3 text-slate-400" />
                    Owner: <strong className="text-slate-700 font-medium">{item.owner_name}</strong> ({item.owner_role})
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="text-rose-700 font-medium">
                    Impact: {item.impact}
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                <button
                  onClick={() => {
                    resolveForm.resetFormState();
                    setResolvingItem(item);
                    setResolutionNotes(`Verified and resolved under platform oversight on ${new Date().toLocaleDateString()}.`);
                  }}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
                >
                  Resolve Action
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Resolution Modal */}
      {resolvingItem && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full border border-slate-200 animate-in fade-in zoom-in-95 duration-150 max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <form ref={resolveForm.formRef} onSubmit={handleResolve} noValidate>
              <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <h3 className="text-sm font-bold tracking-tight">
                    Resolve Action Required Item
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    resolveForm.resetFormState();
                    setResolvingItem(null);
                  }}
                  className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                <FormBannerError message={resolveForm.fieldErrors.form} />

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] text-slate-500 uppercase">{resolvingItem.id}</span>
                    {getSeverityBadge(resolvingItem.severity)}
                  </div>
                  <div className="font-bold text-slate-900 text-xs">
                    {resolvingItem.title}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Tenant: {resolvingItem.tenant_name || 'Klinik Central'}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Resolution Notes & Mitigation Verification *
                  </label>
                  <textarea
                    name="resolutionNotes"
                    rows={4}
                    value={resolutionNotes}
                    onChange={(e) => {
                      resolveForm.clearFieldError('resolutionNotes');
                      setResolutionNotes(e.target.value);
                    }}
                    placeholder="Enter concrete resolution steps taken (e.g. PPB practicing certificate verified, webhook retry executed, MFA policy applied)..."
                    className={getInputErrorClass(
                      resolveForm.fieldErrors.resolutionNotes,
                      'w-full px-3 py-2 text-xs border rounded-lg focus:outline-none focus:ring-2 font-sans',
                      'border-slate-300 bg-white focus:ring-slate-900'
                    )}
                  />
                  <FormFieldError message={resolveForm.fieldErrors.resolutionNotes} />
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    This resolution note is cryptographically signed and recorded in the immutable platform security audit log.
                  </span>
                </div>
              </div>

              <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resolveForm.resetFormState();
                    setResolvingItem(null);
                  }}
                  className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={resolveForm.isSubmitting}
                  isSlow={resolveForm.isSlow}
                  label="Sign & Complete Resolution"
                  loadingLabel="Signing..."
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg shadow-2xs"
                />
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
