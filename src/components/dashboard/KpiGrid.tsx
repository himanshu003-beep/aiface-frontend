"use client";

import React from "react";
import { AlertTriangle, CalendarCheck2, CheckCircle2, LogOut } from "lucide-react";
import { AttendanceStats } from "@/lib/attendance-utils";

interface KpiGridProps {
  stats: AttendanceStats;
  loading: boolean;
}

export function KpiGrid({ stats, loading }: KpiGridProps) {
  const cards = [
    {
      id: "statTotal",
      label: "Total Records",
      value: stats.total,
      barClass: "from-blue-500 to-blue-400",
      iconWrap: "bg-blue-500/15 text-blue-400",
      valueClass: "text-blue-300",
      icon: <CalendarCheck2 className="h-4 w-4" />,
    },
    {
      id: "statInOffice",
      label: "Currently In Office",
      value: stats.inOffice,
      barClass: "from-emerald-500 to-emerald-400",
      iconWrap: "bg-emerald-500/15 text-emerald-400",
      valueClass: "text-emerald-300",
      icon: <CheckCircle2 className="h-4 w-4" />,
    },
    {
      id: "statCheckedOut",
      label: "Checked Out",
      value: stats.checkedOut,
      barClass: "from-violet-500 to-violet-400",
      iconWrap: "bg-violet-500/15 text-violet-400",
      valueClass: "text-violet-300",
      icon: <LogOut className="h-4 w-4" />,
    },
    {
      id: "statUnauthorized",
      label: "Unknown Visitors",
      value: stats.unauthorized,
      barClass: "from-red-500 to-red-400",
      iconWrap: "bg-red-500/15 text-red-400",
      valueClass: "text-red-300",
      icon: <AlertTriangle className="h-4 w-4" />,
    },
  ];

  return (
    <section
      aria-label="Attendance statistics"
      className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4"
    >
      {cards.map((card) => (
        <div
          key={card.id}
          className="relative overflow-hidden rounded-xl border border-slate-700/40 bg-slate-900/75 p-4 shadow-lg backdrop-blur-md transition hover:-translate-y-0.5 hover:border-slate-600/60"
        >
          <div
            className={`absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${card.barClass}`}
          />
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {card.label}
            </span>
            <span
              className={`inline-flex h-7 w-7 items-center justify-center rounded-lg ${card.iconWrap}`}
            >
              {card.icon}
            </span>
          </div>
          {loading ? (
            <div className="h-8 w-16 animate-pulse rounded-md bg-slate-800" />
          ) : (
            <div
              id={card.id}
              className={`text-3xl font-bold tabular-nums leading-none ${card.valueClass}`}
            >
              {card.value}
            </div>
          )}
        </div>
      ))}
    </section>
  );
}
