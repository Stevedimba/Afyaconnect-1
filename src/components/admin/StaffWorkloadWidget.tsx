import React, { useState } from 'react';
import {
  Users,
  AlertCircle,
  CheckCircle2,
  Clock,
  ArrowRightLeft,
  Plus,
  SlidersHorizontal,
  ChevronRight,
  Filter,
  Layers,
  PhoneCall,
  Pill,
  Truck,
  FileCheck,
  Stethoscope,
  Calendar,
  X,
} from 'lucide-react';
import { UserSession } from '../../types';

export interface StaffWorkloadItem {
  id: string;
  codeName: string; // e.g. "Pharmacist A", "Pharmacist B"
  name: string;
  role: string;
  avatarInitial: string;
  tasksCount: number;
  status: 'High' | 'Busy' | 'Normal';
  taskBreakdown: {
    type: 'refill_followup' | 'prescription_review' | 'patient_call' | 'delivery' | 'stock_reconciliation' | 'intervention' | 'appointment_followup';
    label: string;
    count: number;
  }[];
}

interface StaffWorkloadWidgetProps {
  onAssignTask?: (staffId: string) => void;
}

export const StaffWorkloadWidget: React.FC<StaffWorkloadWidgetProps> = () => {
  const [staffList, setStaffList] = useState<StaffWorkloadItem[]>([
    {
      id: 'staff-1',
      codeName: 'Pharmacist A',
      name: 'Pharm. Faith Mwangi',
      role: 'Clinical Pharmacist',
      avatarInitial: 'F',
      tasksCount: 12,
      status: 'High',
      taskBreakdown: [
        { type: 'prescription_review', label: 'prescription review', count: 5 },
        { type: 'refill_followup', label: 'refill follow-up', count: 4 },
        { type: 'intervention', label: 'intervention', count: 3 },
      ],
    },
    {
      id: 'staff-2',
      codeName: 'Pharmacist B',
      name: 'PharmTech Sarah Otieno',
      role: 'Pharmacy Technician',
      avatarInitial: 'S',
      tasksCount: 5,
      status: 'Normal',
      taskBreakdown: [
        { type: 'stock_reconciliation', label: 'stock reconciliation', count: 2 },
        { type: 'refill_followup', label: 'refill follow-up', count: 2 },
        { type: 'prescription_review', label: 'prescription review', count: 1 },
      ],
    },
    {
      id: 'staff-3',
      codeName: 'Assistant A',
      name: 'Kevin Mutua',
      role: 'Pharmacy Assistant & Courier',
      avatarInitial: 'K',
      tasksCount: 8,
      status: 'Busy',
      taskBreakdown: [
        { type: 'delivery', label: 'delivery', count: 4 },
        { type: 'patient_call', label: 'patient call', count: 3 },
        { type: 'appointment_followup', label: 'appointment follow-up', count: 1 },
      ],
    },
    {
      id: 'staff-4',
      codeName: 'Assistant B',
      name: 'Mary Wambui',
      role: 'Pharmacy Assistant',
      avatarInitial: 'M',
      tasksCount: 3,
      status: 'Normal',
      taskBreakdown: [
        { type: 'appointment_followup', label: 'appointment follow-up', count: 2 },
        { type: 'delivery', label: 'delivery', count: 1 },
      ],
    },
  ]);

  // Modal for reassigning workload
  const [reassignModalOpen, setReassignModalOpen] = useState(false);
  const [selectedSourceStaff, setSelectedSourceStaff] = useState<string>('staff-1');
  const [selectedTargetStaff, setSelectedTargetStaff] = useState<string>('staff-2');
  const [tasksToTransfer, setTasksToTransfer] = useState<number>(2);
  const [taskCategoryToTransfer, setTaskCategoryToTransfer] = useState<string>('refill_followup');
  const [notification, setNotification] = useState<string | null>(null);

  const getStatusBadge = (status: 'High' | 'Busy' | 'Normal') => {
    switch (status) {
      case 'High':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
            <span className="w-2 h-2 rounded-full bg-rose-600 animate-pulse" />
            <span>🔴 High</span>
          </span>
        );
      case 'Busy':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            <span>🟡 Busy</span>
          </span>
        );
      case 'Normal':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>🟢 Normal</span>
          </span>
        );
    }
  };

  const calculateStatus = (count: number): 'High' | 'Busy' | 'Normal' => {
    if (count >= 10) return 'High';
    if (count >= 7) return 'Busy';
    return 'Normal';
  };

  const handleExecuteRebalance = () => {
    if (selectedSourceStaff === selectedTargetStaff) {
      alert('Source and target staff must be different.');
      return;
    }

    setStaffList((prev) =>
      prev.map((member) => {
        if (member.id === selectedSourceStaff) {
          const newCount = Math.max(0, member.tasksCount - tasksToTransfer);
          return {
            ...member,
            tasksCount: newCount,
            status: calculateStatus(newCount),
          };
        }
        if (member.id === selectedTargetStaff) {
          const newCount = member.tasksCount + tasksToTransfer;
          return {
            ...member,
            tasksCount: newCount,
            status: calculateStatus(newCount),
          };
        }
        return member;
      })
    );

    const sourceName = staffList.find((s) => s.id === selectedSourceStaff)?.codeName;
    const targetName = staffList.find((s) => s.id === selectedTargetStaff)?.codeName;

    setNotification(`Successfully transferred ${tasksToTransfer} tasks from ${sourceName} to ${targetName}. Workload balanced!`);
    setReassignModalOpen(false);
    setTimeout(() => setNotification(null), 3500);
  };

  const totalTasks = staffList.reduce((acc, curr) => acc + curr.tasksCount, 0);

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      {/* Toast Notification */}
      {notification && (
        <div className="bg-slate-900 text-white text-xs px-4 py-2.5 flex items-center justify-between border-b border-slate-800">
          <span className="font-medium">✓ {notification}</span>
          <button
            onClick={() => setNotification(null)}
            className="text-slate-400 hover:text-white cursor-pointer ml-3"
          >
            ✕
          </button>
        </div>
      )}

      {/* Widget Header */}
      <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-slate-700" />
            <h3 className="text-sm font-bold text-slate-900">
              Staff Workload Management
            </h3>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-slate-200 text-slate-800 font-semibold">
              {totalTasks} Active Tasks
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Operational task balancing across clinical pharmacists and technicians
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setReassignModalOpen(true)}
            className="px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
          >
            <ArrowRightLeft className="w-3.5 h-3.5 text-slate-600" />
            <span>Rebalance Workload</span>
          </button>
        </div>
      </div>

      {/* Desktop & Tablet Workload Table (hidden on small mobile screens) */}
      <div className="hidden sm:block overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
            <tr>
              <th className="px-5 py-3 font-semibold">Staff</th>
              <th className="px-4 py-3 font-semibold">Role</th>
              <th className="px-4 py-3 font-semibold text-center">Tasks</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold hidden md:table-cell">Task Distribution</th>
              <th className="px-5 py-3 font-semibold text-right">Quick Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {staffList.map((staff) => (
              <tr key={staff.id} className="hover:bg-slate-50/80 transition-colors">
                {/* Staff Column */}
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-xs uppercase shrink-0">
                      {staff.avatarInitial}
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <span>{staff.codeName}</span>
                        <span className="text-[11px] text-slate-400 font-normal">({staff.name})</span>
                      </div>
                      <div className="text-[11px] text-slate-500">{staff.role}</div>
                    </div>
                  </div>
                </td>

                {/* Role Column */}
                <td className="px-4 py-3.5 text-slate-600">
                  <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-800 border border-slate-200">
                    {staff.role}
                  </span>
                </td>

                {/* Tasks Count */}
                <td className="px-4 py-3.5 text-center">
                  <span className="font-mono text-base font-extrabold text-slate-900">
                    {staff.tasksCount}
                  </span>
                </td>

                {/* Status Column */}
                <td className="px-4 py-3.5">
                  {getStatusBadge(staff.status)}
                </td>

                {/* Tasks Breakdown Column */}
                <td className="px-4 py-3.5 hidden md:table-cell">
                  <div className="flex flex-wrap gap-1.5">
                    {staff.taskBreakdown.map((t, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200"
                      >
                        <span className="capitalize">{t.label}</span>
                        <strong className="text-slate-900 font-mono">({t.count})</strong>
                      </span>
                    ))}
                  </div>
                </td>

                {/* Actions */}
                <td className="px-5 py-3.5 text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      onClick={() => {
                        setSelectedSourceStaff(staff.id);
                        setReassignModalOpen(true);
                      }}
                      className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded transition-colors cursor-pointer"
                    >
                      Reassign
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Dedicated Mobile Cards Layout (visible on mobile < sm: screens) */}
      <div className="block sm:hidden divide-y divide-slate-100">
        {staffList.map((staff) => (
          <div key={staff.id} className="p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-xs uppercase shrink-0">
                  {staff.avatarInitial}
                </div>
                <div>
                  <div className="font-bold text-slate-900 text-xs">
                    {staff.codeName} · <span className="font-normal text-slate-500">{staff.name}</span>
                  </div>
                  <div className="text-[11px] text-slate-500">{staff.role}</div>
                </div>
              </div>
              <div>{getStatusBadge(staff.status)}</div>
            </div>

            <div className="flex items-center justify-between text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-200">
              <span className="text-slate-600 font-medium">Assigned Tasks:</span>
              <span className="font-mono font-black text-slate-900 text-sm">
                {staff.tasksCount} active
              </span>
            </div>

            <div className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Task Breakdown:
              </div>
              <div className="flex flex-wrap gap-1">
                {staff.taskBreakdown.map((t, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200"
                  >
                    <span className="capitalize">{t.label}</span>
                    <strong className="text-slate-900 font-mono">({t.count})</strong>
                  </span>
                ))}
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                onClick={() => {
                  setSelectedSourceStaff(staff.id);
                  setReassignModalOpen(true);
                }}
                className="w-full py-1.5 px-3 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors text-center cursor-pointer"
              >
                Rebalance Tasks for {staff.codeName}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Rebalance Workload Modal */}
      {reassignModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full max-h-[90vh] overflow-y-auto p-4 sm:p-5 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="w-4 h-4 text-slate-800" />
                <h4 className="text-sm font-bold text-slate-900">
                  Rebalance Staff Workload
                </h4>
              </div>
              <button
                onClick={() => setReassignModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Transfer pending tasks between team members to relieve high-pressure queues and balance capacity.
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Source Staff (Transfer From)
                </label>
                <select
                  value={selectedSourceStaff}
                  onChange={(e) => setSelectedSourceStaff(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-lg text-xs font-medium"
                >
                  {staffList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.codeName} ({s.name}) — {s.tasksCount} tasks [{s.status}]
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Target Staff (Assign To)
                </label>
                <select
                  value={selectedTargetStaff}
                  onChange={(e) => setSelectedTargetStaff(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-lg text-xs font-medium"
                >
                  {staffList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.codeName} ({s.name}) — {s.tasksCount} tasks [{s.status}]
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Number of Tasks
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={tasksToTransfer}
                    onChange={(e) => setTasksToTransfer(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Task Category
                  </label>
                  <select
                    value={taskCategoryToTransfer}
                    onChange={(e) => setTaskCategoryToTransfer(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                  >
                    <option value="refill_followup">Refill Follow-up</option>
                    <option value="prescription_review">Prescription Review</option>
                    <option value="patient_call">Patient Call</option>
                    <option value="delivery">Delivery</option>
                    <option value="stock_reconciliation">Stock Reconciliation</option>
                    <option value="intervention">Clinical Intervention</option>
                    <option value="appointment_followup">Appointment Follow-up</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setReassignModalOpen(false)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleExecuteRebalance}
                className="px-4 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shadow-xs"
              >
                Confirm Transfer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
