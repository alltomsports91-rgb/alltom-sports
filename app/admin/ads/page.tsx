"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, ClipboardCheck, RefreshCw, ShieldAlert, Star, XCircle } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { RoleBadge } from "@/components/ui/RoleBadge";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { AD_REJECTION_REASONS } from "@/lib/ads";
import { canModerateAds } from "@/lib/permissions";
import type { AdItem } from "@/lib/types";
import { formatINR, isSupabaseConfigured } from "@/lib/utils";

export default function AdminAdsReviewPage() {
  const { profile, loading: authLoading } = useApp();
  const { showToast } = useToast();
  const allowModerate = canModerateAds(profile?.role);

  const [pending, setPending] = useState<AdItem[]>([]);
  const [flagged, setFlagged] = useState<AdItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [rejectTarget, setRejectTarget] = useState<AdItem | null>(null);
  const [rejectPreset, setRejectPreset] = useState<string>(AD_REJECTION_REASONS[0]);
  const [rejectCustom, setRejectCustom] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    if (!allowModerate || !isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/ads/pending", { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setErrorMsg(json?.error || "Could not load moderation queue.");
        return;
      }
      setPending((json.pending as AdItem[]) || []);
      setFlagged((json.flagged as AdItem[]) || []);
    } catch {
      setErrorMsg("Network error loading queue.");
    } finally {
      setLoading(false);
    }
  }, [allowModerate]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadQueue();
    }, 0);
    return () => clearTimeout(t);
  }, [loadQueue]);

  const handleApprove = async (ad: AdItem, featured: boolean) => {
    setBusyId(ad.id);
    try {
      const res = await fetch(`/api/ads/${ad.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ featured }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        showToast(json?.error || "Could not approve", "error");
        return;
      }
      showToast(featured ? "Approved & featured!" : "Ad approved!", "success");
      await loadQueue();
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async () => {
    if (!rejectTarget) return;
    const reason = rejectCustom.trim() || rejectPreset;
    setBusyId(rejectTarget.id);
    try {
      const res = await fetch(`/api/ads/${rejectTarget.id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        showToast(json?.error || "Could not reject", "error");
        return;
      }
      showToast("Ad rejected with reason", "info");
      setRejectTarget(null);
      setRejectCustom("");
      await loadQueue();
    } finally {
      setBusyId(null);
    }
  };

  if (!authLoading && profile && !allowModerate) {
    return (
      <AppShell>
        <EmptyState
          icon={<ShieldAlert className="h-6 w-6 text-[#c8102e]" />}
          title="Organizers Only"
          description="Only organizers can review and approve community ads."
        />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-black uppercase tracking-tight text-slate-900">
              Review Ads
            </h1>
            <p className="text-xs text-slate-500">
              {pending.length} pending • {flagged.length} flagged
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadQueue()}
            aria-label="Refresh queue"
            className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>

        {loading ? (
          <CardListSkeleton count={3} />
        ) : errorMsg ? (
          <EmptyState title="Queue error" description={errorMsg} />
        ) : pending.length === 0 && flagged.length === 0 ? (
          <EmptyState
            icon={<ClipboardCheck className="h-6 w-6 text-emerald-600" />}
            title="All caught up!"
            description="No pending or flagged ads awaiting moderation."
          />
        ) : (
          <div className="space-y-5">
            {pending.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Pending Approval ({pending.length})
                </h2>
                {pending.map((ad) => (
                  <div
                    key={ad.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs"
                  >
                    {ad.cover_url && (
                      <img
                        src={ad.cover_url}
                        alt={ad.title}
                        className="h-40 w-full rounded-xl object-cover bg-slate-100"
                      />
                    )}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-700">
                            {ad.poster?.name || ad.poster_name}
                          </span>
                          {ad.poster?.role && <RoleBadge role={ad.poster.role} />}
                        </div>
                        <h3 className="mt-1 text-base font-black text-slate-900">
                          {ad.title}
                        </h3>
                        <p className="text-xs text-slate-500">
                          {ad.category} • {ad.venue}, {ad.city}
                        </p>
                      </div>
                      <span className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-black text-[#c8102e]">
                        {ad.kind === "offer"
                          ? Number(ad.price_per_seat) === 0
                            ? "Free"
                            : formatINR(Number(ad.price_per_seat))
                          : "Info"}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 line-clamp-3">{ad.description}</p>
                    {ad.kind === "offer" && (
                      <p className="text-[11px] font-semibold text-slate-500">
                        {ad.slots?.length || 0} slot(s) • Runs {ad.duration_days} days
                      </p>
                    )}

                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busyId === ad.id}
                        onClick={() => void handleApprove(ad, false)}
                        className="flex min-h-[42px] items-center justify-center gap-1 rounded-xl bg-emerald-600 text-xs font-extrabold text-white"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === ad.id}
                        onClick={() => void handleApprove(ad, true)}
                        className="flex min-h-[42px] items-center justify-center gap-1 rounded-xl bg-amber-500 text-xs font-extrabold text-slate-950"
                      >
                        <Star className="h-3.5 w-3.5" />
                        Feature
                      </button>
                      <button
                        type="button"
                        disabled={busyId === ad.id}
                        onClick={() => setRejectTarget(ad)}
                        className="flex min-h-[42px] items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 text-xs font-extrabold text-rose-700"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </section>
            )}

            {flagged.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-rose-700">
                  Auto-Paused by Reports ({flagged.length})
                </h2>
                {flagged.map((ad) => (
                  <div
                    key={ad.id}
                    className="rounded-2xl border border-rose-200 bg-rose-50/40 p-4 space-y-2.5"
                  >
                    <p className="text-sm font-black text-slate-900">{ad.title}</p>
                    <p className="text-xs text-rose-700 font-semibold">
                      {ad.report_count} distinct user reports
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleApprove(ad, false)}
                        className="flex-1 min-h-[40px] rounded-xl bg-emerald-600 text-xs font-bold text-white"
                      >
                        Restore Live
                      </button>
                      <button
                        type="button"
                        onClick={() => setRejectTarget(ad)}
                        className="flex-1 min-h-[40px] rounded-xl bg-[#c8102e] text-xs font-bold text-white"
                      >
                        Keep Closed / Reject
                      </button>
                    </div>
                  </div>
                ))}
              </section>
            )}
          </div>
        )}
      </div>

      <BottomSheet
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject Ad"
      >
        <div className="space-y-3 pb-1">
          <div className="space-y-1.5">
            {AD_REJECTION_REASONS.map((r) => (
              <label
                key={r}
                className="flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-800"
              >
                <input
                  type="radio"
                  name="reject-reason"
                  checked={rejectPreset === r}
                  onChange={() => setRejectPreset(r)}
                  className="accent-[#c8102e]"
                />
                <span>{r}</span>
              </label>
            ))}
          </div>
          <textarea
            rows={2}
            value={rejectCustom}
            onChange={(e) => setRejectCustom(e.target.value)}
            placeholder="Optional custom note for the poster..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-900"
          />
          <button
            type="button"
            disabled={Boolean(rejectTarget && busyId === rejectTarget.id)}
            onClick={() => void handleReject()}
            className="w-full min-h-[46px] rounded-2xl bg-[#c8102e] text-xs font-extrabold text-white"
          >
            Confirm Reject
          </button>
        </div>
      </BottomSheet>
    </AppShell>
  );
}
