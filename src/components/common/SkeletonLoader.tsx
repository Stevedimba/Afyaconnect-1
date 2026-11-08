import React from 'react';

interface SkeletonProps {
  className?: string;
}

/**
 * Base atomic skeleton block
 */
export const Skeleton: React.FC<SkeletonProps> = ({ className = 'h-4 w-full' }) => {
  return (
    <div
      className={`bg-slate-200/80 animate-pulse rounded-md ${className}`}
      aria-hidden="true"
    />
  );
};

/**
 * Metric / KPI Card Skeleton
 */
export const SkeletonMetricCard: React.FC = () => {
  return (
    <div className="p-5 bg-white rounded-xl border border-slate-200 shadow-xs space-y-3">
      <div className="flex items-center justify-between">
        <Skeleton className="h-3.5 w-28" />
        <Skeleton className="h-7 w-7 rounded-lg" />
      </div>
      <Skeleton className="h-7 w-20" />
      <div className="flex items-center gap-2 pt-1">
        <Skeleton className="h-3 w-16" />
        <Skeleton className="h-3 w-24" />
      </div>
    </div>
  );
};

/**
 * Grid of Metric Cards
 */
export const SkeletonMetricsGrid: React.FC<{ count?: number }> = ({ count = 4 }) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonMetricCard key={i} />
      ))}
    </div>
  );
};

/**
 * Tabular Data Skeleton (e.g. Patients, Inventory, Prescriptions, Staff, Invoices)
 */
export const SkeletonTable: React.FC<{ rows?: number; columns?: number }> = ({
  rows = 5,
  columns = 5,
}) => {
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      {/* Table Header Placeholder */}
      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Skeleton className="h-4 w-4 rounded" />
          <Skeleton className="h-4 w-36" />
        </div>
        <Skeleton className="h-7 w-24 rounded-lg" />
      </div>

      {/* Column Headers */}
      <div className="bg-slate-50/75 px-5 py-3 border-b border-slate-100 grid grid-cols-5 gap-4">
        {Array.from({ length: columns }).map((_, c) => (
          <Skeleton key={c} className="h-3 w-20" />
        ))}
      </div>

      {/* Row Items */}
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="px-5 py-3.5 grid grid-cols-5 gap-4 items-center">
            <div className="space-y-1.5">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-2.5 w-16" />
            </div>
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-5 w-20 rounded-full" />
            <Skeleton className="h-3 w-20" />
            <div className="flex justify-end gap-2">
              <Skeleton className="h-6 w-14 rounded-md" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * List / Feed Skeleton (e.g. Orders, Notifications, Call Logs, Tickets)
 */
export const SkeletonList: React.FC<{ items?: number }> = ({ items = 4 }) => {
  return (
    <div className="space-y-3">
      {Array.from({ length: items }).map((_, idx) => (
        <div
          key={idx}
          className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
            <div className="space-y-1.5 flex-1 min-w-0">
              <Skeleton className="h-3.5 w-48" />
              <Skeleton className="h-2.5 w-32" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-6 w-20 rounded-md" />
            <Skeleton className="h-6 w-6 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
};

/**
 * Form / Interactive Card Skeleton (e.g. Quotation Builder, Checkout, Setup Modal)
 */
export const SkeletonForm: React.FC = () => {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-5">
      <div className="space-y-2 border-b border-slate-100 pb-4">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-3 w-72" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-9 w-full rounded-lg" />
        </div>
        <div className="space-y-1.5">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-9 w-full rounded-lg" />
        </div>
        <div className="space-y-1.5 md:col-span-2">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-20 w-full rounded-lg" />
        </div>
      </div>

      <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
        <Skeleton className="h-8 w-20 rounded-lg" />
        <Skeleton className="h-8 w-28 rounded-lg" />
      </div>
    </div>
  );
};

/**
 * Comprehensive Page Skeleton (Header + Metrics + Content)
 */
export const SkeletonPage: React.FC<{
  titleWidth?: string;
  metricsCount?: number;
}> = ({ titleWidth = 'w-48', metricsCount = 4 }) => {
  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Page Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className={`h-6 ${titleWidth}`} />
          <Skeleton className="h-3.5 w-72" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-24 rounded-lg" />
          <Skeleton className="h-8 w-32 rounded-lg" />
        </div>
      </div>

      {/* Metrics Grid */}
      {metricsCount > 0 && <SkeletonMetricsGrid count={metricsCount} />}

      {/* Main Table or Content Area */}
      <SkeletonTable rows={5} />
    </div>
  );
};
