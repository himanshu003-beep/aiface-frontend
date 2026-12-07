"use client";

import React from "react";
import { ChevronLeft, ChevronRight, Eye } from "lucide-react";
import { DUMMY_AVATAR, resolvePhotoUrl } from "@/lib/config";
import { formatIstParts } from "@/lib/ist";
import { AttendanceRecord } from "@/lib/types";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface AttendanceTableProps {
  records: AttendanceRecord[];
  loading: boolean;
  lastPulsedRecordId: string | number | null;
  page: number;
  pageSize: number;
  totalFiltered: number;
  onPageChange: (nextPage: number) => void;
  onOpenPhotoLightbox: (record: AttendanceRecord, photoUrl: string) => void;
  onOpenEmployeeComparison: (empId: string) => void;
  onOpenRecordDetail: (record: AttendanceRecord) => void;
}

function DateTimeCell({ timestamp }: { timestamp?: string | null }) {
  const parts = formatIstParts(timestamp);
  if (!parts.dateText) {
    return <span className="tabular-nums text-slate-300">{parts.timeText}</span>;
  }
  return (
    <span className="inline-flex flex-col leading-tight" title={`${parts.raw} IST`}>
      <span className="text-xs font-semibold tabular-nums text-slate-100">
        {parts.timeText}
      </span>
      <span className="text-[11px] tabular-nums text-slate-400">
        {parts.dateText}
      </span>
    </span>
  );
}

export function AttendanceTable({
  records,
  loading,
  lastPulsedRecordId,
  page,
  pageSize,
  totalFiltered,
  onPageChange,
  onOpenPhotoLightbox,
  onOpenEmployeeComparison,
  onOpenRecordDetail,
}: AttendanceTableProps) {
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));

  return (
    <section
      aria-label="Attendance records"
      className="overflow-hidden rounded-2xl border border-slate-700/40 bg-slate-900/75 shadow-xl backdrop-blur-md"
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] border-collapse text-left text-xs sm:text-[13px]">
          <thead>
            <tr className="border-b border-slate-700/50 bg-slate-900/95 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <th className="px-4 py-3.5 whitespace-nowrap">Log ID</th>
              <th className="px-4 py-3.5 whitespace-nowrap">Photo</th>
              <th className="px-4 py-3.5 whitespace-nowrap">User ID</th>
              <th className="px-4 py-3.5 whitespace-nowrap">Name</th>
              <th className="px-4 py-3.5 whitespace-nowrap">Login Time (IST)</th>
              <th className="px-4 py-3.5 whitespace-nowrap">Logout Time (IST)</th>
              <th className="px-4 py-3.5 whitespace-nowrap">Duration</th>
              <th className="px-4 py-3.5 whitespace-nowrap">Status</th>
              <th className="px-4 py-3.5 whitespace-nowrap">Match Score</th>
              <th className="px-4 py-3.5 text-center whitespace-nowrap">Action</th>
            </tr>
          </thead>

          <tbody id="attendanceTableBody">
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className="border-b border-slate-800/60">
                  <td colSpan={10} className="px-4 py-3">
                    <div className="h-7 w-full animate-pulse rounded-md bg-slate-800/70" />
                  </td>
                </tr>
              ))
            ) : records.length === 0 ? (
              <tr>
                <td
                  colSpan={10}
                  className="px-4 py-12 text-center text-sm text-slate-400"
                >
                  No attendance records match the current view.
                </td>
              </tr>
            ) : (
              records.map((record) => {
                const photoUrl = resolvePhotoUrl(record.photo_url);
                const status = record.status || "IN OFFICE";
                const score =
                  record.similarity_score !== null &&
                  record.similarity_score !== undefined &&
                  record.similarity_score !== ""
                    ? String(record.similarity_score)
                    : "-";
                const isPulsing =
                  lastPulsedRecordId !== null &&
                  String(lastPulsedRecordId) === String(record.id);

                return (
                  <tr
                    key={String(record.id)}
                    id={`row-${record.id}`}
                    className={`border-b border-slate-800/60 transition hover:bg-slate-800/35 ${
                      isPulsing ? "row-live-pulse" : ""
                    }`}
                  >
                    <td className="px-4 py-3 font-semibold tabular-nums text-slate-400">
                      #{record.id}
                    </td>

                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => onOpenPhotoLightbox(record, photoUrl)}
                        title="Click for HD preview"
                        className="group relative inline-block overflow-hidden rounded-lg border border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={photoUrl}
                          alt={`${record.name || record.user_id} face`}
                          loading="lazy"
                          onError={(e) => {
                            e.currentTarget.src = DUMMY_AVATAR;
                          }}
                          className="h-10 w-10 object-cover transition duration-200 group-hover:scale-110"
                        />
                      </button>
                    </td>

                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenEmployeeComparison(String(record.user_id || ""))
                        }
                        className="font-semibold text-blue-400 underline-offset-2 hover:text-blue-300 hover:underline"
                      >
                        {record.user_id}
                      </button>
                    </td>

                    <td className="px-4 py-3 font-semibold text-slate-100">
                      {record.name || "-"}
                    </td>

                    <td className="px-4 py-3">
                      <DateTimeCell timestamp={record.login_time} />
                    </td>

                    <td className="px-4 py-3">
                      <DateTimeCell timestamp={record.logout_time} />
                    </td>

                    <td className="px-4 py-3 tabular-nums text-slate-300">
                      {record.duration || "-"}
                    </td>

                    <td className="px-4 py-3">
                      <StatusBadge label={status} />
                    </td>

                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-md border border-slate-700 bg-slate-950 px-2 py-0.5 text-xs font-semibold tabular-nums text-amber-300">
                        {score}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => onOpenRecordDetail(record)}
                        title="View Full Record Details"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-semibold text-blue-300 transition hover:bg-slate-700 hover:text-white"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {totalFiltered > pageSize && (
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-900/90 px-4 py-2.5 text-xs text-slate-400">
          <span className="tabular-nums">
            Page {page} of {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 font-semibold text-slate-200 transition hover:bg-slate-700 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 font-semibold text-slate-200 transition hover:bg-slate-700 disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
