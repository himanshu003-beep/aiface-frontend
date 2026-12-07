"use client";

import React from "react";
import { DUMMY_AVATAR, resolvePhotoUrl } from "@/lib/config";
import { formatIstParts } from "@/lib/ist";
import { AttendanceRecord } from "@/lib/types";
import { ModalShell } from "@/components/ui/ModalShell";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface RecordDetailModalProps {
  open: boolean;
  record: AttendanceRecord | null;
  onClose: () => void;
}

export function RecordDetailModal({
  open,
  record,
  onClose,
}: RecordDetailModalProps) {
  if (!record) return null;

  const photo = resolvePhotoUrl(record.photo_url);
  const loginParts = formatIstParts(record.login_time);
  const logoutParts = formatIstParts(record.logout_time);

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Attendance Record Details"
      maxWidthClass="max-w-lg"
    >
      <div className="mb-4 flex items-center gap-4 rounded-xl border border-slate-800 bg-slate-950/80 p-3.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photo}
          alt="Employee face"
          onError={(e) => {
            e.currentTarget.src = DUMMY_AVATAR;
          }}
          className="h-16 w-16 shrink-0 rounded-xl border-2 border-blue-500 object-cover"
        />
        <div className="min-w-0">
          <h3 className="truncate text-base font-bold text-slate-50">
            {record.name || "-"}
          </h3>
          <p className="text-xs font-semibold text-blue-400">
            User ID: {record.user_id || "-"}
          </p>
          <p className="mt-0.5 text-xs tabular-nums text-slate-400">
            Log ID: #{record.id}
          </p>
        </div>
      </div>

      <dl className="divide-y divide-slate-800/80 text-xs sm:text-sm">
        <div className="flex items-center justify-between py-2.5">
          <dt className="text-slate-400">Status</dt>
          <dd>
            <StatusBadge label={record.status || "-"} />
          </dd>
        </div>
        <div className="flex items-center justify-between py-2.5">
          <dt className="text-slate-400">Login Time (IST)</dt>
          <dd className="font-semibold tabular-nums text-emerald-300">
            {loginParts.fullText}
          </dd>
        </div>
        <div className="flex items-center justify-between py-2.5">
          <dt className="text-slate-400">Logout Time (IST)</dt>
          <dd className="font-semibold tabular-nums text-violet-300">
            {logoutParts.fullText}
          </dd>
        </div>
        <div className="flex items-center justify-between py-2.5">
          <dt className="text-slate-400">Working Duration</dt>
          <dd className="font-semibold tabular-nums text-slate-100">
            {record.duration || "-"}
          </dd>
        </div>
        <div className="flex items-center justify-between py-2.5">
          <dt className="text-slate-400">Camera Gate</dt>
          <dd className="font-medium text-slate-200">{record.camera_id || "-"}</dd>
        </div>
        <div className="flex items-center justify-between py-2.5">
          <dt className="text-slate-400">Face Match Score</dt>
          <dd className="font-bold tabular-nums text-amber-300">
            {record.similarity_score ?? "-"}
          </dd>
        </div>
      </dl>

      <div className="mt-5 flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2 text-xs font-semibold text-white transition hover:brightness-110"
        >
          Done
        </button>
      </div>
    </ModalShell>
  );
}
