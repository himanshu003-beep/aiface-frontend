"use client";

import React, { useMemo, useState } from "react";
import { RefreshCw, ShieldAlert } from "lucide-react";
import { formatIstParts } from "@/lib/ist";
import { LivenessEngineStatus, SecurityEventItem } from "@/lib/types";
import { LivenessBadge } from "@/components/ui/LivenessBadge";

interface SecurityEventsPanelProps {
  events: SecurityEventItem[];
  livenessEngine: LivenessEngineStatus | null;
  onRefresh: () => void;
}

export function SecurityEventsPanel({
  events,
  livenessEngine,
  onRefresh,
}: SecurityEventsPanelProps) {
  const [filterType, setFilterType] = useState<string>("ALL");

  const filtered = useMemo(() => {
    if (filterType === "ALL") return events;
    return events.filter((e) => e.event_type === filterType);
  }, [events, filterType]);

  const mapTypeToBadge = (eventType: string) => {
    if (eventType === "spoof_detected") return "SPOOF";
    if (eventType === "liveness_model_error") return "MODEL_UNAVAILABLE";
    return "UNCERTAIN";
  };

  return (
    <section
      aria-label="Liveness security events"
      className="rounded-2xl border border-slate-700/40 bg-slate-900/75 p-5 shadow-xl backdrop-blur-md"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-100">
            <ShieldAlert className="h-4 w-4 text-red-400" />
            Anti-Spoofing Security Events Log
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Engine: {livenessEngine?.model_version || "MiniFASNetV2"} · Provider:{" "}
            {(livenessEngine?.providers || ["CPUExecutionProvider"]).join(", ")}{" "}
            {livenessEngine?.last_latency_ms !== null &&
            livenessEngine?.last_latency_ms !== undefined
              ? `· Last Inference: ${livenessEngine.last_latency_ms} ms`
              : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="rounded-lg border border-slate-700/60 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-slate-100"
          >
            <option value="ALL">All Security Events ({events.length})</option>
            <option value="spoof_detected">Spoof Detected</option>
            <option value="liveness_uncertain">Liveness Uncertain</option>
            <option value="liveness_model_error">Model Unavailable Errors</option>
          </select>

          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60">
        <table className="w-full min-w-[680px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-800 bg-slate-900/90 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">Camera Gate</th>
              <th className="px-4 py-3">Track ID</th>
              <th className="px-4 py-3">Event Type</th>
              <th className="px-4 py-3">Liveness Status</th>
              <th className="px-4 py-3">Model Version</th>
              <th className="px-4 py-3">Timestamp (IST)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-10 text-center text-xs text-slate-400"
                >
                  No anti-spoofing security events recorded.
                </td>
              </tr>
            ) : (
              filtered.map((ev, i) => {
                const parts = formatIstParts(ev.created_at);
                return (
                  <tr
                    key={`${ev.id ?? i}-${ev.track_id}-${ev.created_at}`}
                    className="hover:bg-slate-900/50"
                  >
                    <td className="px-4 py-2.5 font-semibold tabular-nums text-slate-400">
                      {ev.id ? `#${ev.id}` : "-"}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-200">
                      {ev.camera_id}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-blue-300">
                      {ev.track_id}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-300">
                      {ev.event_type}
                    </td>
                    <td className="px-4 py-2.5">
                      <LivenessBadge status={mapTypeToBadge(ev.event_type)} />
                    </td>
                    <td className="px-4 py-2.5 text-slate-400">
                      {ev.model_version || "-"}
                    </td>
                    <td className="px-4 py-2.5 tabular-nums text-slate-300">
                      {parts.fullText}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
