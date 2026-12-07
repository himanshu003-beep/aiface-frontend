"use client";

import React from "react";
import { formatDetectionActionLabel } from "@/lib/attendance-utils";
import { DUMMY_AVATAR, resolvePhotoUrl } from "@/lib/config";
import { formatIstParts } from "@/lib/ist";
import { LiveDetectionEvent, VectorStoreStatus } from "@/lib/types";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface LiveDetectionFeedProps {
  detections: LiveDetectionEvent[];
  recognitionThreshold: number;
  vectorStore: VectorStoreStatus | null;
}

export function LiveDetectionFeed({
  detections,
  recognitionThreshold,
  vectorStore,
}: LiveDetectionFeedProps) {
  const isError =
    vectorStore?.last_search_engine === "typesense_error" ||
    Boolean(vectorStore && vectorStore.ready === false && vectorStore.last_error);
  const threshLabel = Number(recognitionThreshold || 0.9).toFixed(2);

  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-slate-700/40 bg-slate-950/80 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Latest Live Detections
        </span>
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

      <div
        id="liveDetectionFeed"
        className="flex max-h-[260px] flex-col gap-2 overflow-y-auto pr-0.5"
      >
        {detections.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            Walk in front of an active camera to see real-time recognition + IST
            Date &amp; Time.
          </div>
        ) : (
          detections.map((det, idx) => {
            const photo = resolvePhotoUrl(det.live_photo_url);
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
                key={`${det.event_time_ist || idx}-${det.camera_id}-${det.user_id}-${idx}`}
                className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-2 ${
                  idx === 0
                    ? "border-blue-500/45 bg-slate-900/95 shadow-[0_0_16px_rgba(59,130,246,0.14)]"
                    : "border-slate-800 bg-slate-900/75"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo}
                  alt="Detected face"
                  onError={(e) => {
                    e.currentTarget.src = DUMMY_AVATAR;
                  }}
                  className="h-9 w-9 shrink-0 rounded-lg border border-slate-700 object-cover"
                />

                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-bold text-slate-100">
                    {det.name || "Unknown Visitor"} ({det.user_id || "-"})
                  </div>
                  <div className="mt-0.5 truncate text-[11px] tabular-nums text-slate-400">
                    {det.camera_id || "-"} · Score: {det.similarity_score ?? "-"}{" "}
                    / {detThresh} · {engineName}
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
