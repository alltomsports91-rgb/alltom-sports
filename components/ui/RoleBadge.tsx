import React from "react";
import type { UserRole } from "@/lib/types";

const ROLE_STYLES: Record<UserRole, { label: string; classes: string }> = {
  fan: {
    label: "Fan",
    classes: "bg-sky-500/15 text-sky-300 border-sky-400/30",
  },
  player: {
    label: "Player",
    classes: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30",
  },
  coach: {
    label: "Coach",
    classes: "bg-orange-500/15 text-orange-300 border-orange-400/30",
  },
  org: {
    label: "Org",
    classes: "bg-purple-500/15 text-purple-300 border-purple-400/30",
  },
};

export function RoleBadge({ role }: { role: UserRole | string }) {
  const meta = ROLE_STYLES[(role as UserRole) || "fan"] ?? ROLE_STYLES.fan;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${meta.classes}`}
    >
      {meta.label}
    </span>
  );
}
