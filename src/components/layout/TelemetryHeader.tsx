"use client";

import React from "react";
import {
  Camera,
  ClipboardList,
  LayoutDashboard,
  RotateCcw,
  ScanFace,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { WsConnectionStatus } from "@/hooks/useAttendanceSocket";
import { useIstClock } from "@/hooks/useIstClock";
import { LivenessEngineStatus, VectorStoreStatus } from "@/lib/types";

function LiveIstClockText() {
  const istClock = useIstClock();
  return (
    <span
      id="liveIstClock"
      className="font-semibold text-slate-400 whitespace-nowrap"
    >
      {istClock}
    </span>
  );
}

export type DashboardTab =
  | "overview"
  | "live"
  | "logs"
  | "employees"
  | "security";

interface TelemetryHeaderProps {
  wsStatus: WsConnectionStatus;
  recognitionThreshold: number;
  vectorStore: VectorStoreStatus | null;
  livenessEngine: LivenessEngineStatus | null;
  spoofCount: number;
  activeTab: DashboardTab;
  onTabChange: (tab: DashboardTab) => void;
  onOpenRegister: () => void;
  onOpenEmployeesModal: () => void;
  onRequestClear: () => void;
  onRequestRestore: () => void;
}

export function TelemetryHeader({
  wsStatus,
  recognitionThreshold,
  vectorStore,
  livenessEngine,
  spoofCount,
  activeTab,
  onTabChange,
  onOpenRegister,
  onOpenEmployeesModal,
  onRequestClear,
  onRequestRestore,
}: TelemetryHeaderProps) {
  const threshStr = Number(recognitionThreshold || 0.9).toFixed(2);
  const engine =
    vectorStore?.last_search_engine ||
    vectorStore?.active_search_engine ||
    "typesense";
  const isEngineError =
    engine === "typesense_error" ||
    Boolean(vectorStore && vectorStore.ready === false && vectorStore.last_error);

  const isLivenessAvailable = livenessEngine?.available !== false;

  const wsLabel =
    wsStatus === "connected"
      ? "Live Sync"
      : wsStatus === "reconnecting"
      ? "Reconnecting"
      : "Connecting";

  const tabs: Array<{ id: DashboardTab; label: string; icon: React.ReactNode }> = [
    {
      id: "overview",
      label: "Command Desk",
      icon: <LayoutDashboard className="h-3.5 w-3.5" />,
    },
    {
      id: "live",
      label: "Live Cameras",
      icon: <Camera className="h-3.5 w-3.5" />,
    },
    {
      id: "logs",
      label: "Attendance Logs",
      icon: <ClipboardList className="h-3.5 w-3.5" />,
    },
    {
      id: "employees",
      label: "Directory",
      icon: <Users className="h-3.5 w-3.5" />,
    },
    {
      id: "security",
      label: spoofCount > 0 ? `Security (${spoofCount})` : "Security Events",
      icon: <ShieldAlert className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <header className="mb-5 rounded-2xl border border-slate-700/40 bg-slate-900/75 px-5 py-4 shadow-xl backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-blue-400/35 bg-gradient-to-br from-blue-500/25 to-violet-500/25 text-blue-400 shadow-[0_0_20px_rgba(59,130,246,0.2)]">
            <ScanFace className="h-5 w-5" />
          </div>
          <div>
            <h1 className="bg-gradient-to-r from-slate-50 via-blue-200 to-violet-300 bg-clip-text text-xl font-bold tracking-tight text-transparent">
              AIFace Attendance
            </h1>
            <p className="text-xs font-medium text-slate-400">
              Dual-Gate Biometric Access &amp; Live Monitor
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            className="flex flex-wrap items-center gap-2.5 rounded-full border border-slate-700/50 bg-slate-950/75 px-3.5 py-1.5 text-xs tabular-nums"
            title="WebSocket status, Typesense vector engine, Liveness engine, and live IST clock"
          >
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  wsStatus === "connected"
                    ? "status-dot-live bg-emerald-500"
                    : wsStatus === "reconnecting"
                    ? "bg-amber-400"
                    : "bg-slate-500"
                }`}
              />
              {wsLabel}
            </span>

            <span className="h-3.5 w-px bg-slate-700" />

            <span
              id="engineBadge"
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap ${
                isEngineError
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                  : "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
              }`}
              title="Typesense Face Recognition Engine"
            >
              {isEngineError
                ? `Typesense Offline · ${threshStr}`
                : `Typesense · ${threshStr}`}
            </span>

            <span className="h-3.5 w-px bg-slate-700" />

            <span
              id="livenessEngineBadge"
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap ${
                livenessEngine === null
                  ? "border-slate-600/40 bg-slate-800/60 text-slate-300"
                  : isLivenessAvailable
                  ? "border-cyan-500/35 bg-cyan-500/15 text-cyan-300"
                  : "border-red-500/45 bg-red-500/20 text-red-200"
              }`}
              title={
                livenessEngine
                  ? `${livenessEngine.model_version} (${livenessEngine.last_error || "CPU Ready"})`
                  : "Checking passive liveness model..."
              }
            >
              {livenessEngine === null
                ? "Liveness · Checking"
                : isLivenessAvailable
                ? "Liveness · ONNX Ready"
                : "Liveness · MODEL_UNAVAILABLE"}
            </span>

            <span className="h-3.5 w-px bg-slate-700" />

            <LiveIstClockText />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenRegister}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:brightness-110"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Register Employee
            </button>

            <button
              type="button"
              onClick={onOpenEmployeesModal}
              className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/35 bg-violet-500/15 px-3.5 py-2 text-xs font-semibold text-violet-200 transition hover:bg-violet-500/25"
            >
              <Users className="h-3.5 w-3.5" />
              Employees
            </button>

            <button
              type="button"
              onClick={onRequestClear}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/35 bg-red-500/15 px-3.5 py-2 text-xs font-semibold text-red-200 transition hover:bg-red-500/25"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>

            <button
              type="button"
              onClick={onRequestRestore}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restore
            </button>
          </div>
        </div>
      </div>

      <nav
        aria-label="Dashboard sections"
        className="mt-3.5 flex flex-wrap items-center gap-1.5 border-t border-slate-800/80 pt-3"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                active
                  ? "border border-blue-500/45 bg-blue-500/20 text-blue-200"
                  : "border border-transparent text-slate-400 hover:bg-slate-800/70 hover:text-slate-200"
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
