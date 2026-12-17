import React, { useState, useEffect } from 'react';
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
import { emitAppToast } from '../../hooks/useCreateForm';
import { FormBannerError } from '../common/FormError';

export interface StaffWorkloadItem {
  id: string;
  codeName: string;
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
  users?: UserSession[];
  onAssignTask?: (staffId: string) => void;
}

const EMPTY_USERS: UserSession[] = [];

export const StaffWorkloadWidget: React.FC<StaffWorkloadWidgetProps> = ({ users = EMPTY_USERS, onAssignTask }) => {
  const [staffList, setStaffList] = useState<StaffWorkloadItem[]>([]);

  const usersSignature = (users || [])
    .map((u) => `${u.id}:${u.role}:${u.name || (u as any).username || ''}`)
    .join('|');

  useEffect(() => {
    if (!users || users.length === 0) {
      setStaffList((prev) => (prev.length === 0 ? prev : []));
      return;
    }

    const derived: StaffWorkloadItem[] = users.map((u, idx) => {
      const parts = (u.name || (u as any).username || 'Staff').trim().split(/\s+/);
      const initials = parts.length > 1
        ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
        : (parts[0]?.[0] || 'S').toUpperCase();

      const roleLabel =
        u.role === 'pharmacist'
          ? 'Clinical Pharmacist'
          : (u.role === 'pharmTech' || (u.role as any) === 'pharmacy_tech')
          ? 'Pharmacy Technician'
          : u.role === 'admin'
          ? 'Pharmacy Administrator'
          : u.role === 'superadmin'
          ? 'Platform SuperAdmin'
          : 'Healthcare Assistant';

      const codeName =
        u.role === 'pharmacist'
          ? `Pharmacist ${String.fromCharCode(65 + (idx % 26))}`
          : (u.role === 'pharmTech' || (u.role as any) === 'pharmacy_tech')
          ? `Tech ${String.fromCharCode(65 + (idx % 26))}`
          : u.role === 'admin'
          ? 'Administrator'
          : `Staff ${idx + 1}`;

      return {
        id: u.id,
        codeName,
        name: u.name || (u as any).username || 'Staff Member',
        role: roleLabel,
        avatarInitial: initials,
        tasksCount: 0,
        status: 'Normal',
        taskBreakdown: [],
      };
    });

    setStaffList(derived);
  }, [usersSignature]);

  // Modal for reassigning workload
  const [reassignModalOpen, setReassignModalOpen] = useState(false);
  const [selectedSourceStaff, setSelectedSourceStaff] = useState<string>('');
  const [selectedTargetStaff, setSelectedTargetStaff] = useState<string>('');
  const [tasksToTransfer, setTasksToTransfer] = useState<number>(1);
  const [taskCategoryToTransfer, setTaskCategoryToTransfer] = useState<string>('refill_followup');
  const [notification, setNotification] = useState<string | null>(null);
  const [rebalanceError, setRebalanceError] = useState<string | null>(null);

  // Sync selected staff whenever staffList changes
  useEffect(() => {
    if (staffList.length > 0) {
      setSelectedSourceStaff((prev) =>
        prev && staffList.some((s) => s.id === prev) ? prev : staffList[0].id
      );
      setSelectedTargetStaff((prev) =>
        prev && staffList.some((s) => s.id === prev) ? prev : (staffList[1]?.id || staffList[0].id)
      );
    }
  }, [staffList]);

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

  const handleOpenReassignModal = () => {
    if (staffList.length === 0) {
      setNotification('No staff accounts provisioned for this facility.');
      setTimeout(() => setNotification(null), 3500);
      return;
    }
    if (totalTasks === 0) {
      setNotification('All staff members currently have 0 open tasks. Workload is completely balanced.');
      setTimeout(() => setNotification(null), 3500);
      return;
    }
    setRebalanceError(null);
    setReassignModalOpen(true);
  };

  const handleExecuteRebalance = () => {
    if (selectedSourceStaff === selectedTargetStaff) {
      const msg = 'Source and target staff must be different.';
      setRebalanceError(msg);
      emitAppToast(msg, 'error');
      return;
    }
    setRebalanceError(null);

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
            onClick={handleOpenReassignModal}
            className="px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
          >
            <ArrowRightLeft className="w-3.5 h-3.5 text-slate-600" />
            <span>Rebalance Workload</span>
          </button>
        </div>
      </div>

      {/* Empty State */}
      {staffList.length === 0 ? (
        <div className="p-8 text-center bg-white">
          <Users className="w-8 h-8 text-slate-300 mx-auto mb-2 opacity-70" />
          <p className="font-semibold text-slate-700 text-sm">No staff members enrolled yet</p>
          <p className="text-slate-400 text-xs mt-1">Staff accounts provisioned for this facility will appear here with active workload telemetry.</p>
        </div>
      ) : (
        <>
          {/* Desktop & Tablet Workload Table */}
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
                      {staff.taskBreakdown.length > 0 ? (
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
                      ) : (
                        <span className="text-[11px] text-slate-400 italic">No open tasks (Balanced)</span>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="px-5 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => {
                            setSelectedSourceStaff(staff.id);
                            if (totalTasks > 0) {
                              setReassignModalOpen(true);
                            } else {
                              setNotification(`${staff.name} currently has 0 tasks to reassign.`);
                              setTimeout(() => setNotification(null), 3000);
                            }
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

          {/* Dedicated Mobile Cards Layout */}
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
                  {staff.taskBreakdown.length > 0 ? (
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
                  ) : (
                    <span className="text-[11px] text-slate-400 italic">No open tasks</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Reassign Workload Modal */}
      {reassignModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl shadow-xl w-full p-5 space-y-4 max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="w-5 h-5 text-slate-800" />
                <h3 className="font-bold text-slate-900 text-sm">
                  Rebalance Staff Task Workload
                </h3>
              </div>
              <button
                onClick={() => setReassignModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <FormBannerError message={rebalanceError} />
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Source Staff (Transfer From)
                </label>
                <select
                  value={selectedSourceStaff}
                  onChange={(e) => {
                    setRebalanceError(null);
                    setSelectedSourceStaff(e.target.value);
                  }}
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
