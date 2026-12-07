"use client";

import React from "react";
import { Download, Search } from "lucide-react";
import { AttendanceFilter } from "@/lib/types";

interface AttendanceToolbarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  filter: AttendanceFilter;
  onFilterChange: (value: AttendanceFilter) => void;
  filteredCount: number;
  totalCount: number;
  pageSize: number;
  onPageSizeChange: (size: number) => void;
  onExportCsv: () => void;
}

export function AttendanceToolbar({
  searchQuery,
  onSearchChange,
  filter,
  onFilterChange,
  filteredCount,
  totalCount,
  pageSize,
  onPageSizeChange,
  onExportCsv,
}: AttendanceToolbarProps) {
  return (
    <section
      aria-label="Attendance filters"
      className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-700/40 bg-slate-900/75 px-4 py-3 shadow-md backdrop-blur-md"
    >
      <div className="flex flex-1 flex-wrap items-center gap-3">
        <div className="relative min-w-[210px] max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            id="searchInput"
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search name, ID, gate, or log #..."
            className="w-full rounded-lg border border-slate-700/60 bg-slate-950 py-2 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="recordFilter"
            className="text-[11px] font-bold uppercase tracking-wider text-slate-400"
          >
            View:
          </label>
          <select
            id="recordFilter"
            value={filter}
            onChange={(e) => onFilterChange(e.target.value as AttendanceFilter)}
            className="rounded-lg border border-slate-700/60 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-100 focus:border-blue-500 focus:outline-none"
          >
            <option value="ALL">All Records</option>
            <option value="IN_OFFICE">In Office Only</option>
            <option value="CHECKED_OUT">Checked Out Only</option>
            <option value="UNAUTHORIZED">Unknown Visitors Only</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="pageSizeSelect"
            className="text-[11px] font-bold uppercase tracking-wider text-slate-400"
          >
            Rows:
          </label>
          <select
            id="pageSizeSelect"
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="rounded-lg border border-slate-700/60 bg-slate-950 px-2.5 py-2 text-xs font-semibold text-slate-100 focus:border-blue-500 focus:outline-none"
          >
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
            <option value={1000}>All</option>
          </select>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        <span
          id="filterCountBadge"
          className="rounded-full border border-slate-700/50 bg-slate-950/80 px-3 py-1.5 text-xs font-semibold tabular-nums text-slate-300"
        >
          Showing {filteredCount} of {totalCount} records
        </span>

        <button
          type="button"
          onClick={onExportCsv}
          disabled={filteredCount === 0}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 disabled:opacity-45"
        >
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </button>
      </div>
    </section>
  );
}
