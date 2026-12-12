import React from "react";
import { normalizeRole } from "@/lib/permissions";
import type { UserRole } from "@/lib/types";

const ROLE_STYLES: Record<UserRole, { label: string; classes: string }> = {
  fan: {
    label: "Fan",
    classes: "bg-blue-50 text-blue-700 border-blue-200",
  },
  player: {
    label: "Player",
    classes: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  coach: {
    label: "Coach",
    classes: "bg-red-50 text-[#c8102e] border-red-200",
  },
  organizer: {
    label: "Organizer",
    classes: "bg-purple-50 text-purple-700 border-purple-200",
  },
};

export function RoleBadge({ role }: { role: UserRole | string }) {
  const normalized = normalizeRole(role);
  const meta = ROLE_STYLES[normalized] ?? ROLE_STYLES.fan;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${meta.classes}`}
    >
      {meta.label}
    </span>
  );
}
