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
      className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-white/25 bg-white/15 px-2.5 py-1 text-xs font-extrabold text-white transition hover:bg-white/25 active:scale-95"
    >
      <Zap className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
      <span>{points}</span>
    </button>
  );
}
