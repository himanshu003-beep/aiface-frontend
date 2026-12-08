"use client";

import React, { useEffect, useState } from "react";
import { Pause, Play, VideoOff } from "lucide-react";
import { buildStreamFrameUrl } from "@/lib/api";
import { formatIstParts } from "@/lib/ist";
import { StreamCameraInfo } from "@/lib/types";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface CameraTileProps {
  camera: StreamCameraInfo;
  heartbeatTick: number;
}

function CameraTile({ camera, heartbeatTick }: CameraTileProps) {
  const [paused, setPaused] = useState(false);
  const [displaySrc, setDisplaySrc] = useState<string>(() =>
    buildStreamFrameUrl(camera.camera_id, Date.now())
  );

  useEffect(() => {
    if (paused) return;
    let cancelled = false;
    const candidateUrl = buildStreamFrameUrl(camera.camera_id, Date.now());
    const loader = new window.Image();
    loader.onload = () => {
      if (!cancelled) {
        setDisplaySrc(candidateUrl);
      }
    };
    loader.src = candidateUrl;
    return () => {
      cancelled = true;
    };
  }, [camera.camera_id, camera.updated_at_ts, heartbeatTick, paused]);

  const timeParts = formatIstParts(camera.updated_at_ist);

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-emerald-500/35 bg-slate-950 shadow-md">
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/90 px-3 py-2 text-xs font-semibold">
        <span className="truncate text-slate-100">{camera.camera_id}</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            title={paused ? "Resume preview" : "Pause preview"}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-slate-700 bg-slate-800 text-slate-300 transition hover:bg-slate-700 hover:text-white"
          >
            {paused ? (
              <Play className="h-3 w-3" />
            ) : (
              <Pause className="h-3 w-3" />
            )}
          </button>
          <StatusBadge label={camera.camera_type || "LIVE"} />
        </div>
      </div>

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={displaySrc}
        alt={`${camera.camera_id} live stream`}
        className="aspect-video w-full bg-slate-950 object-cover"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900/75 px-3 py-1.5 text-[11px] tabular-nums text-slate-400">
        <span className="truncate">{timeParts.fullText}</span>
        <div className="flex items-center gap-2">
          {(camera.track_states || []).length > 0 && (
            <span className="rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-blue-300">
              {camera.track_states!
                .map((t) => `${t.track_id}: ${t.liveness_status} (${t.frames_collected}/${t.min_frames})`)
                .slice(0, 2)
                .join(" · ")}
            </span>
          )}
          <span
            className={`font-bold ${
              paused ? "text-amber-300" : "text-emerald-400"
            }`}
          >
            {paused ? "PAUSED" : "LIVE"}
          </span>
        </div>
      </div>
    </div>
  );
}

interface LiveCameraGridProps {
  cameras: StreamCameraInfo[];
  heartbeatTick: number;
}

export function LiveCameraGrid({ cameras, heartbeatTick }: LiveCameraGridProps) {
  if (cameras.length === 0) {
    return (
      <div
        id="liveCameraGrid"
        className="flex min-h-[160px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-700 bg-slate-950/60 p-5 text-center text-xs text-slate-400"
      >
        <VideoOff className="h-6 w-6 text-slate-500" />
        <span>
          Camera stream standby — start{" "}
          <code className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-200">
            stream.py
          </code>{" "}
          to view live gate screening here.
        </span>
      </div>
    );
  }

  return (
    <div
      id="liveCameraGrid"
      className="grid grid-cols-1 gap-3 sm:grid-cols-2"
    >
      {cameras.map((cam) => (
        <CameraTile
          key={cam.camera_id}
          camera={cam}
          heartbeatTick={heartbeatTick}
        />
      ))}
    </div>
  );
}
