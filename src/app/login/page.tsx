"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function LoginRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/");
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#060913] px-4 text-slate-100">
      <div className="rounded-2xl border border-slate-700/60 bg-slate-900/90 px-8 py-7 text-center shadow-2xl">
        <div className="mx-auto mb-4 h-9 w-9 animate-spin rounded-full border-2 border-slate-700 border-t-blue-500" />
        <h2 className="text-base font-semibold">Loading Attendance Dashboard...</h2>
        <p className="mt-1 text-xs text-slate-400">Redirecting to main portal...</p>
      </div>
    </div>
  );
}
