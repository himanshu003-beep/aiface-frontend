import React from "react";
import {
  AlertOctagon,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
} from "lucide-react";

interface LivenessBadgeProps {
  status?: string | null;
}

export function LivenessBadge({ status }: LivenessBadgeProps) {
  const upper = String(status || "UNCERTAIN").trim().toUpperCase();

  if (upper === "LIVE") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-emerald-300 whitespace-nowrap">
        <ShieldCheck className="h-3 w-3" />
        LIVE
      </span>
    );
  }

  if (upper === "SPOOF") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-red-500/45 bg-red-500/20 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-red-300 whitespace-nowrap">
        <ShieldAlert className="h-3 w-3" />
        SPOOF
      </span>
    );
  }

  if (upper === "PROCESSING") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-blue-500/40 bg-blue-500/15 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-blue-300 whitespace-nowrap">
        <Loader2 className="h-3 w-3 animate-spin" />
        PROCESSING
      </span>
    );
  }

  if (upper === "MODEL_UNAVAILABLE") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/45 bg-rose-500/20 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-rose-200 whitespace-nowrap">
        <AlertOctagon className="h-3 w-3" />
        MODEL_UNAVAILABLE
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-amber-300 whitespace-nowrap">
      <ShieldQuestion className="h-3 w-3" />
      UNCERTAIN
    </span>
  );
}
