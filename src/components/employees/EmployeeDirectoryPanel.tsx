"use client";

import React, { useMemo, useState } from "react";
import { Eye, PlusCircle, Search, Trash2, Users } from "lucide-react";
import { DUMMY_AVATAR, resolvePhotoUrl } from "@/lib/config";
import { EmployeeItem } from "@/lib/types";

interface EmployeeDirectoryPanelProps {
  employees: EmployeeItem[];
  loading: boolean;
  onAddAngles: (empId: string, name: string) => void;
  onViewPhotos: (empId: string) => void;
  onRequestDelete: (emp: EmployeeItem) => void;
}

export function EmployeeDirectoryPanel({
  employees,
  loading,
  onAddAngles,
  onViewPhotos,
  onRequestDelete,
}: EmployeeDirectoryPanelProps) {
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        e.emp_id.toLowerCase().includes(q) ||
        e.name.toLowerCase().includes(q)
    );
  }, [employees, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[210px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter employees by name or ID..."
            className="w-full rounded-lg border border-slate-700/60 bg-slate-950 py-2 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
          />
        </div>
        <span className="rounded-full border border-slate-700/60 bg-slate-950 px-3 py-1 text-xs font-semibold tabular-nums text-slate-300">
          {filtered.length} / {employees.length} enrolled
        </span>
      </div>

      {loading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-14 animate-pulse rounded-xl bg-slate-800/70"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-950/60 py-10 text-center text-xs text-slate-400">
          <Users className="mb-2 h-6 w-6 text-slate-500" />
          {employees.length === 0
            ? "No registered employees found."
            : "No enrolled employee matches your search."}
        </div>
      ) : (
        <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-slate-950/60">
          {filtered.map((emp) => {
            const avatar = resolvePhotoUrl(emp.photo_url);
            return (
              <div
                key={emp.emp_id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition hover:bg-slate-900/60"
              >
                <button
                  type="button"
                  onClick={() => onViewPhotos(emp.emp_id)}
                  className="flex min-w-0 items-center gap-3 text-left"
                  title="Click to view registered and live photos"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={avatar}
                    alt={emp.name}
                    onError={(e) => {
                      e.currentTarget.src = DUMMY_AVATAR;
                    }}
                    className="h-11 w-11 shrink-0 rounded-xl border border-slate-700 object-cover"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-slate-100">
                      {emp.name}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-blue-400">
                        {emp.emp_id}
                      </span>
                      <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-300">
                        {emp.vector_count} face angle
                        {emp.vector_count === 1 ? "" : "s"}
                      </span>
                    </div>
                  </div>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onAddAngles(emp.emp_id, emp.name)}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
                  >
                    <PlusCircle className="h-3.5 w-3.5" />
                    Add Angles
                  </button>

                  <button
                    type="button"
                    onClick={() => onViewPhotos(emp.emp_id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-blue-300 transition hover:bg-slate-700"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Photos
                  </button>

                  <button
                    type="button"
                    onClick={() => onRequestDelete(emp)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-500/35 bg-red-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-red-300 transition hover:bg-red-500/25"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
