"use client";

import React, { useEffect, useRef, useState } from "react";
import { fetchEmployeePhotos } from "@/lib/api";
import { resolvePhotoUrl } from "@/lib/config";
import { formatIstParts } from "@/lib/ist";
import { EmployeePhotosComparison } from "@/lib/types";
import { ModalShell } from "@/components/ui/ModalShell";

interface PhotoComparisonModalProps {
  empId: string;
  onClose: () => void;
  onError: (msg: string) => void;
}

export function PhotoComparisonModal({
  empId,
  onClose,
  onError,
}: PhotoComparisonModalProps) {
  const [data, setData] = useState<EmployeePhotosComparison | null>(null);
  const [loading, setLoading] = useState(true);
  const onCloseRef = useRef(onClose);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onCloseRef.current = onClose;
    onErrorRef.current = onError;
  }, [onClose, onError]);

  useEffect(() => {
    let cancelled = false;
    fetchEmployeePhotos(empId)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) {
          onErrorRef.current(err instanceof Error ? err.message : String(err));
          onCloseRef.current();
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [empId]);

  const title = data
    ? `${data.name || "Employee"} (${data.emp_id || empId})`
    : "Employee Photo Verification";

  const liveTimestamp = data?.latest_live_timestamp
    ? formatIstParts(data.latest_live_timestamp).fullText
    : "";

  return (
    <ModalShell
      open
      onClose={onClose}
      title={title}
      subtitle={liveTimestamp ? `Latest punch: ${liveTimestamp}` : undefined}
      maxWidthClass="max-w-3xl"
    >
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="h-64 animate-pulse rounded-xl bg-slate-800" />
          <div className="h-64 animate-pulse rounded-xl bg-slate-800" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-blue-400">
              Registered Reference
            </div>
            {data?.registered_photo ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={resolvePhotoUrl(data.registered_photo)}
                alt="Registered employee reference"
                className="h-64 w-full rounded-xl border border-slate-700 bg-slate-950 object-contain"
              />
            ) : (
              <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-950 text-xs text-slate-400">
                No registered photo available
              </div>
            )}
          </div>

          <div>
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
              Latest Live Capture
            </div>
            {data?.latest_live_photo ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={resolvePhotoUrl(data.latest_live_photo)}
                alt="Latest live attendance capture"
                className="h-64 w-full rounded-xl border border-slate-700 bg-slate-950 object-contain"
              />
            ) : (
              <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-950 text-xs text-slate-400">
                No live punch photo available yet
              </div>
            )}
          </div>
        </div>
      )}

      <div className="mt-5 flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-slate-700 bg-slate-800 px-5 py-2 text-xs font-semibold text-slate-100 transition hover:bg-slate-700"
        >
          Close
        </button>
      </div>
    </ModalShell>
  );
}
