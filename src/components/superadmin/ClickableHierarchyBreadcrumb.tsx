import React from 'react';
import {
  Building2,
  Store,
  MapPin,
  Users,
  UserCheck,
  ChevronRight,
  Info,
} from 'lucide-react';
import { PharmacyTenant } from '../../types';

interface ClickableHierarchyBreadcrumbProps {
  activeTenant?: PharmacyTenant | null;
  onSelectLevel: (level: 'organisation' | 'tenant' | 'branch' | 'user' | 'patient') => void;
  activeLevel?: 'organisation' | 'tenant' | 'branch' | 'user' | 'patient';
}

export const ClickableHierarchyBreadcrumb: React.FC<ClickableHierarchyBreadcrumbProps> = ({
  activeTenant,
  onSelectLevel,
  activeLevel = 'organisation',
}) => {
  const branchCount = activeTenant?.branches?.length || 1;
  const firstBranchName = activeTenant?.branches?.[0]?.name || 'Flagship Branch';
  const isCentre =
    activeTenant?.facility_type === 'professional_centre' ||
    String(activeTenant?.pharmacy_code || '').toUpperCase().startsWith('AFPC-');

  const levels = [
    {
      id: 'organisation' as const,
      label: 'Organisation',
      value: 'Klinik Telehealth',
      sub: 'Platform Owner',
      icon: Building2,
      activeColor: 'bg-slate-900 text-white border-slate-900',
      hoverColor: 'hover:bg-slate-100 text-slate-800 border-slate-200',
    },
    {
      id: 'tenant' as const,
      label: 'Tenant',
      value: activeTenant ? activeTenant.name : 'All Facilities',
      sub: activeTenant ? activeTenant.pharmacy_code : 'All Tenants',
      icon: Store,
      activeColor: 'bg-emerald-700 text-white border-emerald-700',
      hoverColor: 'hover:bg-emerald-50 text-emerald-900 border-emerald-200 bg-emerald-50/60',
    },
    {
      id: 'branch' as const,
      label: isCentre ? 'Location' : 'Branch',
      value: activeTenant ? `${firstBranchName}` : 'Physical Locations',
      sub: `${branchCount} ${isCentre ? (branchCount === 1 ? 'Location' : 'Locations') : branchCount === 1 ? 'Outlet' : 'Outlets'}`,
      icon: MapPin,
      activeColor: 'bg-blue-700 text-white border-blue-700',
      hoverColor: 'hover:bg-blue-50 text-blue-900 border-blue-200 bg-blue-50/60',
    },
    {
      id: 'user' as const,
      label: 'User',
      value: 'Staff & Roles',
      sub: 'Access & RBAC',
      icon: Users,
      activeColor: 'bg-purple-700 text-white border-purple-700',
      hoverColor: 'hover:bg-purple-50 text-purple-900 border-purple-200 bg-purple-50/60',
    },
    {
      id: 'patient' as const,
      label: 'Patient',
      value: 'Enrolled Clients',
      sub: 'Chronic Care',
      icon: UserCheck,
      activeColor: 'bg-teal-700 text-white border-teal-700',
      hoverColor: 'hover:bg-teal-50 text-teal-900 border-teal-200 bg-teal-50/60',
    },
  ];

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-3 sm:p-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-900">
            Platform Tenancy Hierarchy
          </span>
          <span className="text-[10px] text-slate-400 font-mono hidden sm:inline">
            (Click any tier to inspect tenant scope & operational boundaries)
          </span>
        </div>
        <span className="text-[11px] text-slate-500 font-mono">
          Scope: <strong className="text-slate-800">{activeTenant ? activeTenant.name : 'Platform Wide'}</strong>
        </span>
      </div>

      <div className="flex items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar scroll-smooth py-1">
        {levels.map((lvl, idx) => {
          const Icon = lvl.icon;
          const isSelected = activeLevel === lvl.id;
          return (
            <React.Fragment key={lvl.id}>
              {idx > 0 && (
                <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0 select-none" />
              )}
              <button
                onClick={() => onSelectLevel(lvl.id)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-left transition-all shrink-0 cursor-pointer shadow-2xs ${
                  isSelected ? lvl.activeColor : lvl.hoverColor
                }`}
                title={`Click to view ${lvl.label} details`}
              >
                <Icon className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-white' : 'text-slate-500'}`} />
                <div className="min-w-0">
                  <div className={`text-[10px] uppercase font-bold tracking-wider ${isSelected ? 'text-slate-200' : 'text-slate-400'}`}>
                    {lvl.label}
                  </div>
                  <div className="text-xs font-bold truncate max-w-[130px] sm:max-w-[160px]">
                    {lvl.value}
                  </div>
                </div>
              </button>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
