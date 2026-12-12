"use client";

import React from "react";
import { Zap } from "lucide-react";

interface PointsBadgeProps {
  points: number;
  onClick?: () => void;
}

export function PointsBadge({ points, onClick }: PointsBadgeProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Open wallet (${points} points)`}
      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/25 active:scale-95"
    >
      <Zap className="h-3.5 w-3.5 fill-emerald-400 text-emerald-400" />
      <span>{points}</span>
    </button>
  );
}
