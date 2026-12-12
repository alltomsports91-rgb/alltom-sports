"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  Copy,
  Edit3,
  Eye,
  IndianRupee,
  MousePointerClick,
  PauseCircle,
  PlayCircle,
  Plus,
  QrCode,
  RefreshCw,
  Trash2,
  Users,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { EmptyState } from "@/components/ui/EmptyState";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import type { AdItem, EarningsLedgerEntry } from "@/lib/types";
import { formatINR, formatTimeAgo, isSupabaseConfigured } from "@/lib/utils";

interface MyAdWithStats extends AdItem {
  stats?: {
    impressions: number;
    clicks: number;
    bookings: number;
    revenue: number;
  };
}

type MyAdsTab = "live" | "pending" | "past" | "drafts";

function statusBadge(status: string) {
  switch (status) {
    case "approved":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "pending":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "rejected":
      return "bg-rose-50 text-rose-700 border-rose-200";
    case "paused":
    case "closed":
    case "expired":
      return "bg-slate-100 text-slate-600 border-slate-200";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

function MyAdsContent() {
  const searchParams = useSearchParams();
  const tabParam = searchParams?.get("tab");
  const initialTab: MyAdsTab =
    tabParam === "pending" || tabParam === "past" || tabParam === "drafts" || tabParam === "live"
      ? tabParam
      : "live";

  const { user } = useApp();
  const { showToast } = useToast();

  const [tab, setTab] = useState<MyAdsTab>(initialTab);
  const [ads, setAds] = useState<MyAdWithStats[]>([]);
  const [earningsBalance, setEarningsBalance] = useState(0);
  const [earningsLedger, setEarningsLedger] = useState<EarningsLedgerEntry[]>([]);
  const [showLedger, setShowLedger] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadMyAds = useCallback(async () => {
    if (!user || !isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/ads?scope=mine", { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setErrorMsg(json?.error || "Could not load your ads.");
        return;
      }
      const list = (json.ads as MyAdWithStats[]) || [];
      setAds(list);
      setEarningsBalance(Number(json.earnings_balance ?? 0));
      setEarningsLedger((json.earnings_ledger as EarningsLedgerEntry[]) || []);
      if (!tabParam) {
        const liveCount = list.filter((a) => a.status === "approved" || a.status === "paused").length;
        const pendCount = list.filter((a) => a.status === "pending" || a.status === "rejected").length;
        if (liveCount === 0 && pendCount > 0) setTab("pending");
      }
    } catch {
      setErrorMsg("Network error loading your ads.");
    } finally {
      setLoading(false);
    }
  }, [user, tabParam]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadMyAds();
    }, 0);
    return () => clearTimeout(t);
  }, [loadMyAds]);

  const handleStatusAction = async (adId: string, action: "pause" | "resume" | "close") => {
    setBusyId(adId);
    try {
      const res = await fetch(`/api/ads/${adId}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        showToast(json?.error || "Action failed", "error");
        return;
      }
      showToast(`Ad ${action}d`, "success");
      await loadMyAds();
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteDraft = async (adId: string) => {
    setBusyId(adId);
    try {
      const res = await fetch(`/api/ads/${adId}`, { method: "DELETE" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        showToast(json?.error || "Could not delete draft", "error");
        return;
      }
      showToast("Draft deleted", "info");
      await loadMyAds();
    } finally {
      setBusyId(null);
    }
  };

  const tabCounts = useMemo(() => {
    return {
      live: ads.filter((a) => a.status === "approved" || a.status === "paused").length,
      pending: ads.filter((a) => a.status === "pending" || a.status === "rejected").length,
      past: ads.filter((a) => a.status === "closed" || a.status === "expired").length,
      drafts: ads.filter((a) => a.status === "draft").length,
    };
  }, [ads]);

  const filtered = useMemo(() => {
    return ads.filter((a) => {
      if (tab === "live") return a.status === "approved" || a.status === "paused";
      if (tab === "pending") return a.status === "pending" || a.status === "rejected";
      if (tab === "past") return a.status === "closed" || a.status === "expired";
      return a.status === "draft";
    });
  }, [ads, tab]);

  return (
    <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-black uppercase tracking-tight text-slate-900">
              My Ads
            </h1>
            <p className="text-xs text-slate-500">Offers, insights, tickets &amp; earnings</p>
          </div>
          <Link
            href="/ads/new"
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl bg-[#c8102e] px-3.5 text-xs font-extrabold text-white shadow hover:bg-[#a50d26]"
          >
            <Plus className="h-4 w-4" />
            Post Ad
          </Link>
        </div>

        {/* Poster Earnings Card */}
        <div className="rounded-2xl bg-slate-900 p-4 text-white shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Earnings (Test Mode)
              </p>
              <p className="mt-1 text-2xl font-black tabular-nums">
                {formatINR(earningsBalance)}
              </p>
            </div>
            <button
              type="button"
              disabled
              className="min-h-[38px] rounded-xl bg-white/10 px-3 text-[11px] font-bold text-white/60 cursor-not-allowed"
            >
              Withdraw (coming soon)
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 text-[10px] text-amber-300">
            <span className="inline-flex items-center gap-1">
              <AlertTriangle className="h-3 w-3 shrink-0" />
              Payouts need a licensed payment partner.
            </span>
            <button
              type="button"
              onClick={() => setShowLedger((s) => !s)}
              className="font-bold text-white underline"
            >
              {showLedger ? "Hide ledger" : `Ledger (${earningsLedger.length})`}
            </button>
          </div>

          {showLedger && (
            <div className="divide-y divide-white/10 rounded-xl bg-white/5 px-3 py-1 text-xs max-h-40 overflow-y-auto">
              {earningsLedger.length === 0 ? (
                <p className="py-2 text-center text-[11px] text-slate-400">
                  No earnings entries yet.
                </p>
              ) : (
                earningsLedger.map((entry) => (
                  <div key={entry.id} className="flex justify-between py-1.5">
                    <span className="capitalize text-slate-300">
                      {entry.kind} • {formatTimeAgo(entry.created_at)}
                    </span>
                    <span
                      className={`font-bold tabular-nums ${
                        entry.delta >= 0 ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {entry.delta >= 0 ? `+${formatINR(entry.delta)}` : formatINR(entry.delta)}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-4 rounded-2xl border border-slate-200 bg-white p-1 shadow-xs">
          {(["live", "pending", "past", "drafts"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`min-h-[38px] rounded-xl text-xs font-extrabold capitalize transition ${
                tab === t ? "bg-[#c8102e] text-white" : "text-slate-600"
              }`}
            >
              {t} {tabCounts[t] > 0 ? `(${tabCounts[t]})` : ""}
            </button>
          ))}
        </div>

        {loading ? (
          <CardListSkeleton count={3} />
        ) : errorMsg ? (
          <EmptyState
            title="Could not load ads"
            description={errorMsg}
            action={
              <button
                type="button"
                onClick={() => void loadMyAds()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-[#c8102e] px-5 text-xs font-bold text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title={`No ${tab} ads`}
            description="Post a bookable offer or community info ad anytime."
          />
        ) : (
          <div className="space-y-3">
            {filtered.map((ad) => {
              const seatsLeft = (ad.slots || []).reduce(
                (s, slot) => s + Math.max(0, slot.seats_total - slot.seats_booked),
                0
              );
              const stats = ad.stats || {
                impressions: 0,
                clicks: 0,
                bookings: 0,
                revenue: 0,
              };

              return (
                <div
                  key={ad.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase ${statusBadge(
                            ad.status
                          )}`}
                        >
                          {ad.status === "approved" ? "Live" : ad.status}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {ad.kind === "offer" ? "Bookable Offer" : "Info Ad"}
                        </span>
                      </div>
                      <Link
                        href={`/ads/${ad.id}`}
                        className="mt-1 block truncate text-sm font-black text-slate-900 hover:underline"
                      >
                        {ad.title}
                      </Link>
                    </div>
                    <span className="text-xs font-black text-[#c8102e] tabular-nums shrink-0">
                      {ad.kind === "offer"
                        ? Number(ad.price_per_seat) === 0
                          ? "Free"
                          : formatINR(Number(ad.price_per_seat))
                        : "Info"}
                    </span>
                  </div>

                  {ad.status === "rejected" && ad.rejection_reason && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                      <span className="font-bold">Rejected reason:</span>{" "}
                      {ad.rejection_reason}
                    </div>
                  )}

                  {/* Metrics */}
                  <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-slate-50 p-2 text-center text-[10px] text-slate-500">
                    <div>
                      <p className="font-black text-slate-900 tabular-nums inline-flex items-center gap-0.5">
                        <Eye className="h-3 w-3 text-slate-400" />
                        {stats.impressions}
                      </p>
                      <p>Views</p>
                    </div>
                    <div>
                      <p className="font-black text-slate-900 tabular-nums inline-flex items-center gap-0.5">
                        <MousePointerClick className="h-3 w-3 text-slate-400" />
                        {stats.clicks}
                      </p>
                      <p>Clicks</p>
                    </div>
                    <div>
                      <p className="font-black text-slate-900 tabular-nums inline-flex items-center gap-0.5">
                        <Users className="h-3 w-3 text-slate-400" />
                        {stats.bookings}
                      </p>
                      <p>{ad.kind === "offer" ? `${seatsLeft} left` : "Regs"}</p>
                    </div>
                    <div>
                      <p className="font-black text-emerald-700 tabular-nums inline-flex items-center gap-0.5">
                        <IndianRupee className="h-3 w-3" />
                        {stats.revenue}
                      </p>
                      <p>Revenue</p>
                    </div>
                  </div>

                  {/* Poster Actions */}
                  <div className="flex flex-wrap gap-1.5">
                    {ad.kind === "offer" && ad.status !== "draft" && (
                      <>
                        <Link
                          href={`/ads/${ad.id}/insights`}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-bold text-slate-800"
                        >
                          <BarChart3 className="h-3.5 w-3.5 text-[#c8102e]" />
                          Insights
                        </Link>
                        <Link
                          href={`/ads/${ad.id}/insights?scan=1`}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-slate-900 px-2.5 text-[11px] font-bold text-white"
                        >
                          <QrCode className="h-3.5 w-3.5" />
                          Scan Tickets
                        </Link>
                      </>
                    )}

                    <Link
                      href={`/ads/new?edit=${ad.id}`}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-slate-700"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      {ad.status === "rejected" ? "Edit & Resubmit" : "Edit"}
                    </Link>

                    {ad.status === "approved" && (
                      <button
                        type="button"
                        disabled={busyId === ad.id}
                        onClick={() => void handleStatusAction(ad.id, "pause")}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-2.5 text-[11px] font-bold text-amber-800"
                      >
                        <PauseCircle className="h-3.5 w-3.5" />
                        Pause
                      </button>
                    )}

                    {ad.status === "paused" && (
                      <button
                        type="button"
                        disabled={busyId === ad.id}
                        onClick={() => void handleStatusAction(ad.id, "resume")}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 text-[11px] font-bold text-emerald-800"
                      >
                        <PlayCircle className="h-3.5 w-3.5" />
                        Resume
                      </button>
                    )}

                    {(ad.status === "approved" || ad.status === "paused") && (
                      <button
                        type="button"
                        disabled={busyId === ad.id}
                        onClick={() => void handleStatusAction(ad.id, "close")}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 text-[11px] font-bold text-rose-700"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Close
                      </button>
                    )}

                    <Link
                      href={`/ads/new?duplicate=${ad.id}`}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-slate-600"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Duplicate
                    </Link>

                    {ad.status === "draft" && (
                      <button
                        type="button"
                        disabled={busyId === ad.id}
                        onClick={() => void handleDeleteDraft(ad.id)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 text-[11px] font-bold text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
  );
}

export default function MyAdsPage() {
  return (
    <AppShell>
      <Suspense fallback={<CardListSkeleton count={3} />}>
        <MyAdsContent />
      </Suspense>
    </AppShell>
  );
}
