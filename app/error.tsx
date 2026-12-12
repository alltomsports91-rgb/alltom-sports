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
    <div className="min-h-dvh w-full bg-[#04070e] flex items-center justify-center p-4">
      <div className="w-full max-w-[390px] rounded-3xl border border-slate-800 bg-[#101726] p-6 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-extrabold text-white">Something went wrong</h1>
        <p className="text-xs text-slate-400">
          {error.message || "An unexpected error occurred."}
        </p>
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={reset}
            className="flex flex-1 min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-emerald-500 text-xs font-extrabold text-slate-950"
          >
            <RotateCcw className="h-4 w-4" />
            Try again
          </button>
          <Link
            href="/wall"
            className="flex flex-1 min-h-[44px] items-center justify-center rounded-2xl border border-slate-700 bg-slate-800 text-xs font-bold text-white"
          >
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}
