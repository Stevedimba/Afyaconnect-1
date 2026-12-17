import React, { useState } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Info,
  X,
  Search,
  Filter,
  Lock,
  UserCheck,
  Building2,
  FileCheck2,
} from 'lucide-react';
import { Role } from '../../types';

interface RoleAccessMatrixModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentRole: Role;
}

interface RbacRow {
  module: string;
  category: 'Authentication & Security' | 'Pharmacy Infrastructure' | 'Staff & Users' | 'Patients & Care' | 'Clinical Operations';
  superadmin: { status: 'check' | 'cross' | 'text'; text?: string };
  admin: { status: 'check' | 'cross' | 'text'; text?: string };
  pharmacist: { status: 'check' | 'cross' | 'text'; text?: string };
  pharmTech?: { status: 'check' | 'cross' | 'text'; text?: string };
  assistant: { status: 'check' | 'cross' | 'text'; text?: string };
  patient: { status: 'check' | 'cross' | 'text'; text?: string };
  description: string;
}

export const RBAC_MATRIX_DATA: RbacRow[] = [
  // 1. Authentication & Security
  {
    module: 'Login/logout',
    category: 'Authentication & Security',
    superadmin: { status: 'check' },
    admin: { status: 'check' },
    pharmacist: { status: 'check' },
    assistant: { status: 'check' },
    patient: { status: 'check' },
    description: 'System authentication, session initiation, and secure token invalidation.',
  },
  {
    module: 'Own profile',
    category: 'Authentication & Security',
    superadmin: { status: 'check' },
    admin: { status: 'check' },
    pharmacist: { status: 'check' },
    assistant: { status: 'check' },
    patient: { status: 'check' },
    description: 'View authenticated user account details, credentials status, and role clearance.',
  },
  {
    module: 'Change own password',
    category: 'Authentication & Security',
    superadmin: { status: 'check' },
    admin: { status: 'check' },
    pharmacist: { status: 'check' },
    assistant: { status: 'check' },
    patient: { status: 'check' },
    description: 'Self-service account password update with minimum 6-character complexity.',
  },
  {
    module: 'MFA/2FA',
    category: 'Authentication & Security',
    superadmin: { status: 'text', text: 'Required' },
    admin: { status: 'text', text: 'Required' },
    pharmacist: { status: 'text', text: 'Required' },
    assistant: { status: 'text', text: 'Recommended' },
    patient: { status: 'text', text: 'Recommended' },
    description: 'Multi-factor authentication enforcement policy per healthcare regulatory standards.',
  },

  // 2. Pharmacy Infrastructure
  {
    module: 'Pharmacy management',
    category: 'Pharmacy Infrastructure',
    superadmin: { status: 'text', text: 'All' },
    admin: { status: 'text', text: 'Own pharmacy' },
    pharmacist: { status: 'cross' },
    assistant: { status: 'cross' },
    patient: { status: 'cross' },
    description: 'Manage telecom endpoints, SMS shortcodes, and operational tenant configurations.',
  },
  {
    module: 'Create pharmacy',
    category: 'Pharmacy Infrastructure',
    superadmin: { status: 'check' },
    admin: { status: 'cross' },
    pharmacist: { status: 'cross' },
    assistant: { status: 'cross' },
    patient: { status: 'cross' },
    description: 'Provision new healthcare pharmacy tenants via 6-step Onboarding Wizard.',
  },
  {
    module: 'Edit pharmacy',
    category: 'Pharmacy Infrastructure',
    superadmin: { status: 'check' },
    admin: { status: 'text', text: 'Own' },
    pharmacist: { status: 'cross' },
    assistant: { status: 'cross' },
    patient: { status: 'cross' },
    description: 'Update pharmacy profile, facility logo branding, and contact details.',
  },
  {
    module: 'Create administrator',
    category: 'Staff & Users',
    superadmin: { status: 'check' },
    admin: { status: 'cross' },
    pharmacist: { status: 'cross' },
    assistant: { status: 'cross' },
    patient: { status: 'cross' },
    description: 'Provision high-privilege Pharmacy Administrator management credentials.',
  },
  {
    module: 'Manage staff',
    category: 'Staff & Users',
    superadmin: { status: 'check' },
    admin: { status: 'text', text: 'Own pharmacy' },
    pharmacist: { status: 'text', text: 'Limited' },
    assistant: { status: 'cross' },
    patient: { status: 'cross' },
    description: 'Staff directory access, status toggles (active/suspended), and task dispatch.',
  },
  {
    module: 'Reset staff password',
    category: 'Staff & Users',
    superadmin: { status: 'check' },
    admin: { status: 'text', text: 'Own pharmacy' },
    pharmacist: { status: 'cross' },
    assistant: { status: 'cross' },
    patient: { status: 'cross' },
    description: 'Regenerate high-entropy temporary login password for facility staff members.',
  },

  // 3. Patients & Care
  {
    module: 'Patient list',
    category: 'Patients & Care',
    superadmin: { status: 'text', text: 'All' },
    admin: { status: 'text', text: 'Own pharmacy' },
    pharmacist: { status: 'text', text: 'Assigned/relevant' },
    assistant: { status: 'text', text: 'Assigned/relevant' },
    patient: { status: 'text', text: 'Self only' },
    description: 'Patient directory search and registry isolation across organizational boundaries.',
  },
  {
    module: 'Create patient',
    category: 'Patients & Care',
    superadmin: { status: 'check' },
    admin: { status: 'check' },
    pharmacist: { status: 'check' },
    assistant: { status: 'text', text: 'Limited' },
    patient: { status: 'cross' },
    description: 'Enrol and register new chronic disease care recipients.',
  },
  {
    module: 'Edit patient demographics',
    category: 'Patients & Care',
    superadmin: { status: 'check' },
    admin: { status: 'check' },
    pharmacist: { status: 'check' },
    assistant: { status: 'text', text: 'Limited' },
    patient: { status: 'text', text: 'Own limited fields' },
    description: 'Update patient address, mobile phone, emergency contacts, and notification prefs.',
  },
  {
    module: 'View vitals',
    category: 'Patients & Care',
    superadmin: { status: 'check' },
    admin: { status: 'check' },
    pharmacist: { status: 'check' },
    assistant: { status: 'check' },
    patient: { status: 'text', text: 'Own' },
    description: 'Review longitudinal blood pressure, blood glucose, SpO2, and weight logs.',
  },
  {
    module: 'Add vitals',
    category: 'Patients & Care',
    superadmin: { status: 'check' },
    admin: { status: 'check' },
    pharmacist: { status: 'check' },
    assistant: { status: 'check' },
    patient: { status: 'text', text: 'Own' },
    description: 'Record new biometric readings with provenance tagging (clinician vs. patient home log).',
  },
  {
    module: 'Edit vitals',
    category: 'Patients & Care',
    superadmin: { status: 'check' },
    admin: { status: 'check' },
    pharmacist: { status: 'check' },
    assistant: { status: 'text', text: 'Limited' },
    patient: { status: 'text', text: 'Own recent entries' },
    description: 'Amend biometric readings within regulatory 24-hour verification window.',
  },
  {
    module: 'Chronic conditions',
    category: 'Patients & Care',
    superadmin: { status: 'check' },
    admin: { status: 'check' },
    pharmacist: { status: 'check' },
    assistant: { status: 'text', text: 'View only' },
    patient: { status: 'text', text: 'Own' },
    description: 'View chronic disease diagnoses (Hypertension, Type 2 Diabetes, Asthma, CKD).',
  },
  {
    module: 'Edit chronic conditions',
    category: 'Patients & Care',
    superadmin: { status: 'check' },
    admin: { status: 'check' },
    pharmacist: { status: 'check' },
    assistant: { status: 'cross' },
    patient: { status: 'cross' },
    description: 'Modify diagnosis records, ICD-10 diagnostic codes, and clinical assessment notes.',
  },

  // 4. Clinical Operations
  {
    module: 'Prescriptions',
    category: 'Clinical Operations',
    superadmin: { status: 'check' },
    admin: { status: 'text', text: 'View' },
    pharmacist: { status: 'text', text: 'Create/Edit/Verify' },
    assistant: { status: 'text', text: 'View limited' },
    patient: { status: 'text', text: 'Own' },
    description: 'Create, modify, and review digital prescription orders.',
  },
  {
    module: 'Prescription verification',
    category: 'Clinical Operations',
    superadmin: { status: 'text', text: '❌/View' },
    admin: { status: 'text', text: 'View' },
    pharmacist: { status: 'check' },
    assistant: { status: 'cross' },
    patient: { status: 'cross' },
    description: 'Clinical safety check for drug-drug interactions and dosage correctness.',
  },
  {
    module: 'Medications',
    category: 'Clinical Operations',
    superadmin: { status: 'check' },
    admin: { status: 'check' },
    pharmacist: { status: 'check' },
    assistant: { status: 'text', text: 'Limited' },
    patient: { status: 'text', text: 'Own' },
    description: 'Pharmaceutical formulary catalog, dosage guidelines, and inventory tracking.',
  },
  {
    module: 'Dispensing',
    category: 'Clinical Operations',
    superadmin: { status: 'text', text: 'View' },
    admin: { status: 'text', text: 'View' },
    pharmacist: { status: 'check' },
    assistant: { status: 'text', text: 'Limited/operational' },
    patient: { status: 'text', text: 'Own history' },
    description: 'Controlled dispensing with batch number verification and automated stock decrement.',
  },
  {
    module: 'Refills',
    category: 'Clinical Operations',
    superadmin: { status: 'check' },
    admin: { status: 'check' },
    pharmacist: { status: 'check' },
    assistant: { status: 'text', text: 'Operational' },
    patient: { status: 'text', text: 'Request' },
    description: 'Automated 7-day refill cycle alerts, fulfillment dispatch, and patient refill requests.',
  },
];

export const RoleAccessMatrixModal: React.FC<RoleAccessMatrixModalProps> = ({
  isOpen,
  onClose,
  currentRole,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [highlightActiveRole, setHighlightActiveRole] = useState(true);

  if (!isOpen) return null;

  const categories = ['all', ...Array.from(new Set(RBAC_MATRIX_DATA.map((r) => r.category)))];

  const filteredRows = RBAC_MATRIX_DATA.filter((row) => {
    const matchesSearch =
      row.module.toLowerCase().includes(searchTerm.toLowerCase()) ||
      row.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = selectedCategory === 'all' || row.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const renderCell = (
    cell: { status: 'check' | 'cross' | 'text'; text?: string },
    isRoleActive: boolean
  ) => {
    if (cell.status === 'check') {
      return (
        <div className="flex items-center justify-center">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 shadow-2xs">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </span>
        </div>
      );
    }

    if (cell.status === 'cross') {
      return (
        <div className="flex items-center justify-center">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-rose-50 text-rose-600">
            <XCircle className="w-4 h-4 text-rose-500" />
          </span>
        </div>
      );
    }

    // Text status e.g. "Required", "Own pharmacy", "Limited", "❌/View", "Create/Edit/Verify"
    const text = cell.text || '';
    const isRestricted = text.includes('❌') || text.includes('None');
    const isRequired = text === 'Required';
    const isRecommended = text === 'Recommended';
    const isOwn = text.includes('Own') || text.includes('Self');
    const isLimited = text.includes('Limited') || text.includes('Operational');
    const isAll = text === 'All';

    let colorClass = 'bg-slate-100 text-slate-800 border-slate-200';
    if (isRequired) colorClass = 'bg-rose-50 text-rose-800 border-rose-200 font-semibold';
    else if (isRecommended) colorClass = 'bg-amber-50 text-amber-800 border-amber-200';
    else if (isRestricted) colorClass = 'bg-rose-50/70 text-rose-700 border-rose-200';
    else if (isAll) colorClass = 'bg-emerald-50 text-emerald-800 border-emerald-200 font-semibold';
    else if (isOwn) colorClass = 'bg-blue-50 text-blue-800 border-blue-200';
    else if (isLimited) colorClass = 'bg-purple-50 text-purple-800 border-purple-200';

    return (
      <div className="flex items-center justify-center">
        <span
          className={`inline-block px-2 py-0.5 text-[11px] rounded border text-center whitespace-nowrap leading-tight ${colorClass} ${
            isRoleActive ? 'ring-1 ring-slate-900/40 font-medium' : ''
          }`}
        >
          {text}
        </span>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full flex flex-col border border-slate-200 animate-in fade-in zoom-in-95 duration-150 max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-5xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="p-2 sm:p-2.5 bg-slate-900 text-white rounded-xl shadow-xs shrink-0">
              <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                  Role-Based Access Control Matrix
                </h2>
                <span className="px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-mono font-semibold bg-emerald-100 text-emerald-800 uppercase tracking-wide whitespace-nowrap">
                  ODPC Certified
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                Official regulatory clearance map governing multi-tenant boundaries
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current User Role Notice Banner */}
        <div className="px-4 sm:px-6 py-2 sm:py-2.5 bg-slate-900 text-white flex flex-wrap items-center justify-between text-xs shrink-0 gap-2">
          <div className="flex items-center gap-2 text-[11px] sm:text-xs">
            <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              Current persona:{' '}
              <strong className="text-emerald-300 uppercase tracking-wide">
                {currentRole}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-2.5 sm:gap-3 text-[10px] sm:text-[11px] text-slate-300">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={highlightActiveRole}
                onChange={(e) => setHighlightActiveRole(e.target.checked)}
                className="rounded text-emerald-500 focus:ring-0"
              />
              <span>Highlight column</span>
            </label>
            <span>•</span>
            <span>23 Operations</span>
          </div>
        </div>

        {/* Filters and Search Bar */}
        <div className="px-4 sm:px-6 py-2.5 sm:py-3 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search module or action..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-1 focus:ring-slate-900 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
            <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0 hidden sm:inline" />
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-2.5 py-1 text-[11px] rounded-lg transition-colors whitespace-nowrap capitalize cursor-pointer shrink-0 ${
                  selectedCategory === cat
                    ? 'bg-slate-900 text-white font-medium shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {cat === 'all' ? 'All' : cat}
              </button>
            ))}
          </div>
        </div>

        {/* Matrix Table */}
        <div className="flex-1 overflow-auto">
          <table className="w-full min-w-[680px] text-xs text-left border-collapse">
            <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-200 text-slate-700 font-semibold shadow-2xs">
              <tr>
                <th className="px-4 py-3 min-w-[200px]">Module / Action</th>
                <th
                  className={`px-3 py-3 text-center min-w-[120px] ${
                    highlightActiveRole && currentRole === 'superadmin' ? 'bg-emerald-50 text-emerald-900' : ''
                  }`}
                >
                  <div className="font-bold">SuperAdmin</div>
                  <div className="text-[10px] font-normal text-slate-400">Platform Core</div>
                </th>
                <th
                  className={`px-3 py-3 text-center min-w-[130px] ${
                    highlightActiveRole && currentRole === 'admin' ? 'bg-emerald-50 text-emerald-900' : ''
                  }`}
                >
                  <div className="font-bold">Administrator</div>
                  <div className="text-[10px] font-normal text-slate-400">Facility Admin</div>
                </th>
                <th
                  className={`px-3 py-3 text-center min-w-[130px] ${
                    highlightActiveRole && currentRole === 'pharmacist' ? 'bg-emerald-50 text-emerald-900' : ''
                  }`}
                >
                  <div className="font-bold">Pharmacist</div>
                  <div className="text-[10px] font-normal text-slate-400">Clinical License</div>
                </th>
                <th
                  className={`px-3 py-3 text-center min-w-[130px] ${
                    highlightActiveRole && currentRole === 'pharmTech' ? 'bg-emerald-50 text-emerald-900' : ''
                  }`}
                >
                  <div className="font-bold">PharmTech</div>
                  <div className="text-[10px] font-normal text-slate-400">Mirrors Pharmacist</div>
                </th>
                <th
                  className={`px-3 py-3 text-center min-w-[120px] ${
                    highlightActiveRole && currentRole === 'assistant' ? 'bg-emerald-50 text-emerald-900' : ''
                  }`}
                >
                  <div className="font-bold">Assistant</div>
                  <div className="text-[10px] font-normal text-slate-400">Operational Care</div>
                </th>
                <th
                  className={`px-3 py-3 text-center min-w-[120px] ${
                    highlightActiveRole && currentRole === 'patient' ? 'bg-emerald-50 text-emerald-900' : ''
                  }`}
                >
                  <div className="font-bold">Patient</div>
                  <div className="text-[10px] font-normal text-slate-400">Care Recipient</div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filteredRows.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                  <td className="px-4 py-2.5">
                    <div className="font-medium text-slate-900">{row.module}</div>
                    <div className="text-[10px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                      <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-500 font-mono text-[9px]">
                        {row.category}
                      </span>
                      <span>·</span>
                      <span className="truncate max-w-[240px]" title={row.description}>
                        {row.description}
                      </span>
                    </div>
                  </td>

                  {/* SuperAdmin */}
                  <td
                    className={`px-3 py-2.5 ${
                      highlightActiveRole && currentRole === 'superadmin' ? 'bg-emerald-50/40' : ''
                    }`}
                  >
                    {renderCell(row.superadmin, currentRole === 'superadmin')}
                  </td>

                  {/* Administrator */}
                  <td
                    className={`px-3 py-2.5 ${
                      highlightActiveRole && currentRole === 'admin' ? 'bg-emerald-50/40' : ''
                    }`}
                  >
                    {renderCell(row.admin, currentRole === 'admin')}
                  </td>

                  {/* Pharmacist */}
                  <td
                    className={`px-3 py-2.5 ${
                      highlightActiveRole && currentRole === 'pharmacist' ? 'bg-emerald-50/40' : ''
                    }`}
                  >
                    {renderCell(row.pharmacist, currentRole === 'pharmacist')}
                  </td>

                  {/* PharmTech (Mirrors Pharmacist) */}
                  <td
                    className={`px-3 py-2.5 ${
                      highlightActiveRole && currentRole === 'pharmTech' ? 'bg-emerald-50/40' : ''
                    }`}
                  >
                    {renderCell(row.pharmTech || row.pharmacist, currentRole === 'pharmTech')}
                  </td>

                  {/* Assistant */}
                  <td
                    className={`px-3 py-2.5 ${
                      highlightActiveRole && currentRole === 'assistant' ? 'bg-emerald-50/40' : ''
                    }`}
                  >
                    {renderCell(row.assistant, currentRole === 'assistant')}
                  </td>

                  {/* Patient */}
                  <td
                    className={`px-3 py-2.5 ${
                      highlightActiveRole && currentRole === 'patient' ? 'bg-emerald-50/40' : ''
                    }`}
                  >
                    {renderCell(row.patient, currentRole === 'patient')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Footer Notes from Attached Matrix */}
        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Full Permission
            </span>
            <span className="flex items-center gap-1">
              <XCircle className="w-3.5 h-3.5 text-rose-500" /> Prohibited (403 Blocked)
            </span>
            <span className="flex items-center gap-1">
              <Info className="w-3.5 h-3.5 text-slate-500" /> Scoped / Policy Restricted
            </span>
          </div>

          <div className="font-mono text-[10px] text-slate-500">
            Enforced across API routing and client UI state
          </div>
        </div>
      </div>
    </div>
  );
};
