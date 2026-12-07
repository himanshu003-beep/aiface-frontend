"use client";

import React from "react";
import { DUMMY_AVATAR } from "@/lib/config";
import { formatIstParts } from "@/lib/ist";
import { AttendanceRecord } from "@/lib/types";
import { ModalShell } from "@/components/ui/ModalShell";

interface PhotoLightboxModalProps {
  open: boolean;
  record: AttendanceRecord | null;
  photoUrl: string;
  onClose: () => void;
}

export function PhotoLightboxModal({
  open,
  record,
  photoUrl,
  onClose,
}: PhotoLightboxModalProps) {
  const title = record
    ? record.name
      ? `${record.name} (${record.user_id})`
      : record.user_id
    : "Face Capture";
  const parts = formatIstParts(record?.login_time);
  const subtitle = record?.login_time
    ? `Recorded at: ${parts.fullText}`
    : "Live Face Punch";

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      maxWidthClass="max-w-md"
    >
      <div className="text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photoUrl || DUMMY_AVATAR}
          alt="Face Preview"
          onError={(e) => {
            e.currentTarget.src = DUMMY_AVATAR;
          }}
          className="mx-auto max-h-[380px] w-full rounded-xl border border-slate-700 bg-slate-950 object-contain"
        />
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 bg-slate-800 px-6 py-2 text-xs font-semibold text-slate-100 transition hover:bg-slate-700"
          >
            Close Preview
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
