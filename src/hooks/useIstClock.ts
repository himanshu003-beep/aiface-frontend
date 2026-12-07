"use client";

import { useEffect, useState } from "react";
import { getLiveIstClockLabel } from "@/lib/ist";

export function useIstClock(): string {
  const [clockText, setClockText] = useState<string>("-- --- ---- · --:--:-- IST");

  useEffect(() => {
    const tick = () => setClockText(getLiveIstClockLabel(new Date()));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return clockText;
}
