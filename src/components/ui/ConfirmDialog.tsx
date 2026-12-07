"use client";

import React from "react";
import { AlertTriangle } from "lucide-react";
import { ModalShell } from "./ModalShell";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "warning";
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "warning",
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const accentBtn =
    tone === "danger"
      ? "bg-red-600 hover:bg-red-500 text-white"
      : "bg-amber-500 hover:bg-amber-400 text-slate-950";

  const iconTint =
    tone === "danger"
      ? "bg-red-500/15 text-red-400 border-red-500/30"
      : "bg-amber-500/15 text-amber-300 border-amber-500/30";

  return (
    <ModalShell open={open} onClose={onCancel} maxWidthClass="max-w-md">
      <div className="flex items-start gap-3.5 pr-6">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${iconTint}`}
        >
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div>
          <h3 className="text-base font-bold text-slate-50">{title}</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
            {description}
          </p>
        </div>
      </div>

      <div className="mt-6 flex justify-end gap-2.5">
        <button
          type="button"
          disabled={loading}
          onClick={onCancel}
          className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={onConfirm}
          className={`rounded-lg px-4 py-2 text-xs font-semibold transition disabled:opacity-50 ${accentBtn}`}
        >
          {loading ? "Processing..." : confirmLabel}
        </button>
      </div>
    </ModalShell>
  );
}
