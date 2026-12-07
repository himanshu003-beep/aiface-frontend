import React from "react";

interface StatusBadgeProps {
  label: string;
  tone?: "success" | "checkedout" | "danger" | "auto";
}

export function StatusBadge({ label, tone = "auto" }: StatusBadgeProps) {
  let resolvedTone = tone;
  if (resolvedTone === "auto") {
    const upper = label.toUpperCase();
    if (upper === "CHECKED OUT" || upper === "LOGOUT") {
      resolvedTone = "checkedout";
    } else if (upper === "UNAUTHORIZED" || upper === "UNKNOWN") {
      resolvedTone = "danger";
    } else {
      resolvedTone = "success";
    }
  }

  const classes =
    resolvedTone === "checkedout"
      ? "border-violet-500/35 bg-violet-500/15 text-violet-300"
      : resolvedTone === "danger"
      ? "border-red-500/35 bg-red-500/15 text-red-300"
      : "border-emerald-500/35 bg-emerald-500/15 text-emerald-300";

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide whitespace-nowrap ${classes}`}
    >
      {label}
    </span>
  );
}
