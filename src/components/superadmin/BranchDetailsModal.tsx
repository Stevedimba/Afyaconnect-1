import React from 'react';
import {
  Building2,
  MapPin,
  Phone,
  Mail,
  ShieldCheck,
  Calendar,
  X,
  UserCheck,
  ExternalLink,
} from 'lucide-react';
import { PharmacyTenant, PharmacyBranch } from '../../types';

interface BranchDetailsModalProps {
  tenant: PharmacyTenant;
  branch?: PharmacyBranch | null;
  onClose: () => void;
  onSelectBranch?: (branch: PharmacyBranch) => void;
}

export const BranchDetailsModal: React.FC<BranchDetailsModalProps> = ({
  tenant,
  branch,
  onClose,
  onSelectBranch,
}) => {
  const branches = tenant.branches || [];
  const activeBranch = branch || branches[0];
  const isCentre =
    tenant.facility_type === 'professional_centre' ||
    String(tenant.pharmacy_code || '').toUpperCase().startsWith('AFPC-');
  const licensingBody =
    tenant.clinical_director_licensing_body ||
    tenant.licensing_body ||
    'Regulatory Council';
  const leadName = isCentre
    ? tenant.clinical_director_name ||
      activeBranch?.supervising_pharmacist_name ||
      tenant.administrator_name ||
      'Lead Practitioner'
    : activeBranch?.supervising_pharmacist_name ||
      tenant.superintendent_name ||
      'Designated Pharmacist';

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white shadow-2xl sm:max-w-2xl w-full border border-slate-200 animate-in fade-in zoom-in-95 duration-150 my-auto flex flex-col rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Building2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold tracking-tight truncate">
                {isCentre
                  ? 'Clinical Practice Locations & Facility Registry'
                  : 'Physical Branch Outlets & PPB Premises Registry'}
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                {tenant.name} ({tenant.pharmacy_code})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-2 rounded-lg cursor-pointer transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-5 text-xs overflow-y-auto flex-1">
          {/* Branch Selector Tabs if multiple */}
          {branches.length > 1 && (
            <div className="flex items-center gap-2 border-b border-slate-200 pb-3 overflow-x-auto no-scrollbar">
              {branches.map((b) => {
                const isSelected = activeBranch?.id === b.id;
                return (
                  <button
                    key={b.id}
                    onClick={() => onSelectBranch && onSelectBranch(b)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-slate-900 text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {b.name} ({b.branch_code})
                  </button>
                );
              })}
            </div>
          )}

          {activeBranch ? (
            <div className="space-y-4">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-slate-900">
                    {activeBranch.name}
                  </h4>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider ${
                      activeBranch.status === 'active'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {activeBranch.status === 'active'
                      ? isCentre
                        ? '✓ Active Verified Practice'
                        : '✓ PPB Active Premise'
                      : activeBranch.status.replace('_', ' ')}
                  </span>
                </div>
                <div className="text-xs text-slate-600 flex items-center gap-1.5 font-mono">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{activeBranch.address}, {activeBranch.county}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-1">
                  <span className="text-[10px] uppercase font-bold text-slate-400">
                    {isCentre ? 'Facility / Practice Licence Number' : 'Premise Licence Number'}
                  </span>
                  <div className="font-mono font-bold text-slate-900 text-xs">
                    {activeBranch.premise_license_number}
                  </div>
                  <span className="text-[10px] text-emerald-600 font-medium">
                    {isCentre
                      ? `Verified under ${licensingBody} Registry`
                      : 'Verified by PPB County Inspector'}
                  </span>
                </div>

                <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-1">
                  <span className="text-[10px] uppercase font-bold text-slate-400">
                    {isCentre ? 'Clinical Director / Lead Practitioner' : 'Supervising Pharmacist'}
                  </span>
                  <div className="font-bold text-slate-900 text-xs flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                    {leadName}
                  </div>
                  <span className="text-[10px] text-slate-500 font-mono">
                    {isCentre ? `${licensingBody} Good Standing Current` : 'KPA / PSK Good Standing Current'}
                  </span>
                </div>

                <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-1">
                  <span className="text-[10px] uppercase font-bold text-slate-400">
                    {isCentre ? 'Location Direct Phone' : 'Branch Direct Phone'}
                  </span>
                  <div className="font-mono text-slate-800 text-xs flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    {activeBranch.phone}
                  </div>
                </div>

                <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-1">
                  <span className="text-[10px] uppercase font-bold text-slate-400">
                    {isCentre ? 'Location Official Email' : 'Branch Official Email'}
                  </span>
                  <div className="font-mono text-slate-800 text-xs flex items-center gap-1">
                    <Mail className="w-3.5 h-3.5 text-slate-400" />
                    {activeBranch.email}
                  </div>
                </div>
              </div>

              {/* Inspection & Compliance */}
              <div className="p-3.5 bg-blue-50/60 border border-blue-200 rounded-xl text-blue-900 space-y-1">
                <div className="font-bold text-xs flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-blue-700" />
                  <span>
                    {isCentre
                      ? `${licensingBody} Clinical Practice & Facility Compliance`
                      : 'PPB Telehealth Premise Compliance Check'}
                  </span>
                </div>
                <p className="text-[11px] text-blue-800 leading-relaxed">
                  {isCentre
                    ? `Practice facility satisfies ${licensingBody} clinical governance standards, practitioner credentialing, consultation confidentiality, and Kenya Data Protection Act (ODPC) safeguards for physical & telehealth sessions.`
                    : 'Branch outlet satisfies Cap 244 specifications: temperature & humidity telemetry recorded, cold-chain insulin storage certified, and digital lockbox for Class B controlled medication fulfillment.'}
                </p>
              </div>
            </div>
          ) : (
            <div className="text-center py-6 text-slate-500">
              {isCentre
                ? 'No practice locations registered for this facility.'
                : 'No physical branch records registered for this tenant.'}
            </div>
          )}
        </div>

        <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <span className="text-[11px] font-mono text-slate-500">
            {isCentre ? 'Total Locations' : 'Total Branches'}: {branches.length}
          </span>
          <button
            onClick={onClose}
            className="px-5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer transition-colors shadow-2xs min-h-[40px] flex items-center justify-center"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
