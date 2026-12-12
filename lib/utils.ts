export function getPointsLevel(lifetimePoints: number): {
  label: "Bronze" | "Silver" | "Gold";
  colorClass: string;
  nextThreshold: number | null;
} {
  if (lifetimePoints >= 500) {
    return {
      label: "Gold",
      colorClass: "bg-amber-400/20 text-amber-300 border-amber-400/40",
      nextThreshold: null,
    };
  }
  if (lifetimePoints >= 100) {
    return {
      label: "Silver",
      colorClass: "bg-slate-300/20 text-slate-200 border-slate-300/40",
      nextThreshold: 500,
    };
  }
  return {
    label: "Bronze",
    colorClass: "bg-orange-400/20 text-orange-300 border-orange-400/40",
    nextThreshold: 100,
  };
}

export function formatTimeAgo(dateStr: string): string {
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const sec = Math.max(1, Math.floor(diffMs / 1000));
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d`;
  return new Date(dateStr).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function formatINR(amount: number, alwaysDecimals = true): string {
  const num = Number(amount || 0);
  const abs = Math.abs(num);
  const formatted = abs.toLocaleString("en-IN", {
    minimumFractionDigits: alwaysDecimals ? 2 : abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return num < 0 ? `-₹${formatted}` : `₹${formatted}`;
}

export function formatCurrency(amount: number): string {
  return formatINR(amount, false);
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
      !process.env.NEXT_PUBLIC_SUPABASE_URL.includes("your-project-ref")
  );
}
