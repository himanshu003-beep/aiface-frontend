"use client";

import React from "react";
import { ShieldAlert } from "lucide-react";
import { ActiveLivenessBanner } from "@/hooks/useAttendanceSocket";
import { formatDetectionActionLabel } from "@/lib/attendance-utils";
import { DUMMY_AVATAR, resolvePhotoUrl } from "@/lib/config";
import { formatIstParts } from "@/lib/ist";
import {
  LiveDetectionEvent,
  LivenessEngineStatus,
  VectorStoreStatus,
} from "@/lib/types";
import { LivenessBadge } from "@/components/ui/LivenessBadge";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface LiveDetectionFeedProps {
  detections: LiveDetectionEvent[];
  recognitionThreshold: number;
  vectorStore: VectorStoreStatus | null;
  livenessEngine: LivenessEngineStatus | null;
  activeLivenessBanner: ActiveLivenessBanner | null;
}

export function LiveDetectionFeed({
  detections,
  recognitionThreshold,
  vectorStore,
  livenessEngine,
  activeLivenessBanner,
}: LiveDetectionFeedProps) {
  const isError =
    vectorStore?.last_search_engine === "typesense_error" ||
    Boolean(vectorStore && vectorStore.ready === false && vectorStore.last_error);
  const threshLabel = Number(recognitionThreshold || 0.9).toFixed(2);

  const livenessSummaryStatus =
    livenessEngine && !livenessEngine.available
      ? "MODEL_UNAVAILABLE"
      : activeLivenessBanner?.status || null;

  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-slate-700/40 bg-slate-950/80 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Latest Live Detections
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {livenessSummaryStatus ? (
            <LivenessBadge status={livenessSummaryStatus} />
          ) : (
            <span className="rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10.5px] font-semibold text-slate-400">
              Liveness: Monitoring
            </span>
          )}
          <span
            id="detectionEngineHint"
            className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
              isError
                ? "border-amber-500/35 bg-amber-500/15 text-amber-300"
                : "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
            }`}
          >
            {isError
              ? `Typesense Error · ${threshLabel}`
              : `Typesense · Threshold ${threshLabel}`}
          </span>
        </div>
      </div>

      {activeLivenessBanner && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1.5 text-[11px] text-slate-300">
          <span>
            Cam:{" "}
            <strong className="text-slate-100">
              {activeLivenessBanner.camera_id}
            </strong>{" "}
            · Track:{" "}
            <code className="text-blue-300">{activeLivenessBanner.track_id}</code>
          </span>
          {activeLivenessBanner.real_score !== undefined && (
            <span className="tabular-nums text-slate-400">
              Real Score: {Number(activeLivenessBanner.real_score).toFixed(2)}
            </span>
          )}
        </div>
      )}

      <div
        id="liveDetectionFeed"
        className="flex max-h-[260px] flex-col gap-2 overflow-y-auto pr-0.5"
      >
        {detections.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            Walk in front of an active camera to see real-time Liveness +
            Typesense recognition + IST Date &amp; Time.
          </div>
        ) : (
          detections.map((det, idx) => {
            const isBlockedSecurity =
              det.action === "spoof_detected" ||
              det.action === "liveness_uncertain" ||
              det.action === "liveness_model_error";
            const photo = isBlockedSecurity
              ? ""
              : resolvePhotoUrl(det.live_photo_url);
            const badge = formatDetectionActionLabel(det.action);
            const parts = formatIstParts(det.event_time_ist);
            const detThresh =
              det.threshold !== undefined
                ? Number(det.threshold).toFixed(2)
                : threshLabel;
            const engineName =
              det.search_engine === "typesense_error"
                ? "Typesense Error"
                : "Typesense";

            return (
              <div
                key={`${det.event_time_ist || idx}-${det.camera_id}-${det.track_id || det.user_id}-${idx}`}
                className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-2 ${
                  det.liveness_status === "SPOOF"
                    ? "border-red-500/50 bg-red-950/25"
                    : idx === 0
                    ? "border-blue-500/45 bg-slate-900/95 shadow-[0_0_16px_rgba(59,130,246,0.14)]"
                    : "border-slate-800 bg-slate-900/75"
                }`}
              >
                {isBlockedSecurity ? (
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-red-500/40 bg-red-500/15 text-red-300">
                    <ShieldAlert className="h-4 w-4" />
                  </div>
                ) : (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={photo}
                    alt="Detected face"
                    onError={(e) => {
                      e.currentTarget.src = DUMMY_AVATAR;
                    }}
                    className="h-9 w-9 shrink-0 rounded-lg border border-slate-700 object-cover"
                  />
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-xs font-bold text-slate-100">
                      {det.name || "Unknown Visitor"}{" "}
                      {det.user_id && det.user_id !== "-"
                        ? `(${det.user_id})`
                        : ""}
                    </span>
                    {det.liveness_status && (
                      <LivenessBadge status={det.liveness_status} />
                    )}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] tabular-nums text-slate-400">
                    {det.camera_id || "-"}
                    {det.track_id ? ` · ${det.track_id}` : ""} ·{" "}
                    {isBlockedSecurity
                      ? "Recognition: Skipped · Attendance: Not Recorded"
                      : `Score: ${det.similarity_score ?? "-"} / ${detThresh} · ${engineName}`}
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <StatusBadge label={badge.text} tone={badge.tone} />
                  <div className="mt-1 text-[10.5px] font-semibold tabular-nums text-blue-300">
                    {parts.fullText}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
