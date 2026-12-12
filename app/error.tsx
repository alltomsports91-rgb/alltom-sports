"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-dvh w-full bg-[#e5e7eb] flex items-center justify-center p-4">
      <div className="w-full max-w-[390px] rounded-3xl border border-slate-200 bg-white p-6 text-center space-y-4 shadow-lg">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-[#c8102e]">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-extrabold text-slate-900">Something went wrong</h1>
        <p className="text-xs text-slate-500">
          {error.message || "An unexpected error occurred."}
        </p>
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={reset}
            className="flex flex-1 min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-[#c8102e] text-xs font-extrabold text-white"
          >
            <RotateCcw className="h-4 w-4" />
            Try again
          </button>
          <Link
            href="/wall"
            className="flex flex-1 min-h-[44px] items-center justify-center rounded-2xl border border-slate-200 bg-slate-100 text-xs font-bold text-slate-800"
          >
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}
