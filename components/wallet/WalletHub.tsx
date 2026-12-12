"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  Check,
  Clock,
  Copy,
  IndianRupee,
  Plus,
  RefreshCw,
  RotateCcw,
  Ticket,
  XCircle,
  Zap,
} from "lucide-react";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { TopUpSheet } from "@/components/wallet/TopUpSheet";
import type {
  Coupon,
  MoneyLedgerEntry,
  PointsLedgerEntry,
  UserCoupon,
  WalletTopup,
} from "@/lib/types";
import { formatINR, formatTimeAgo, getPointsLevel, isSupabaseConfigured } from "@/lib/utils";

type WalletTab = "money" | "points" | "coupons";

interface UnifiedMoneyRow {
  id: string;
  title: string;
  amount: number;
  isPositive: boolean;
  status: "Success" | "Pending" | "Failed" | "Cancelled";
  createdAt: string;
  reference: string;
  topupId?: string;
  retryAmount?: number;
}

export function WalletHub({
  compact = false,
  initialTab = "money",
}: {
  compact?: boolean;
  initialTab?: WalletTab;
}) {
  const { user, profile, refreshProfile } = useApp();
  const { showToast } = useToast();

  const [tab, setTab] = useState<WalletTab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [pointsBalance, setPointsBalance] = useState(profile?.points_balance ?? 0);
  const [lifetimePoints, setLifetimePoints] = useState(profile?.lifetime_points ?? 0);
  const [moneyBalance, setMoneyBalance] = useState(Number(profile?.money_balance ?? 0));
  const [moneyLedger, setMoneyLedger] = useState<MoneyLedgerEntry[]>([]);
  const [pointsLedger, setPointsLedger] = useState<PointsLedgerEntry[]>([]);
  const [topups, setTopups] = useState<WalletTopup[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [myCoupons, setMyCoupons] = useState<UserCoupon[]>([]);

  const [topUpOpen, setTopUpOpen] = useState(false);
  const [retryPrefill, setRetryPrefill] = useState<number | null>(null);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const loadWallet = useCallback(async () => {
    if (!user || !isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/wallet", { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setLoadError(json?.error || "Failed to load wallet.");
        return;
      }
      setPointsBalance(Number(json.points_balance ?? 0));
      setLifetimePoints(Number(json.lifetime_points ?? 0));
      setMoneyBalance(Number(json.money_balance ?? 0));
      setMoneyLedger((json.money_ledger as MoneyLedgerEntry[]) || []);
      setPointsLedger((json.points_ledger as PointsLedgerEntry[]) || []);
      setTopups((json.topups as WalletTopup[]) || []);
      setCoupons((json.coupons as Coupon[]) || []);
      setMyCoupons((json.user_coupons as UserCoupon[]) || []);
    } catch {
      setLoadError("Network error loading wallet.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadWallet();
    }, 0);
    return () => clearTimeout(t);
  }, [loadWallet]);

  const moneyTimeline = useMemo<UnifiedMoneyRow[]>(() => {
    const ledgerRows: UnifiedMoneyRow[] = moneyLedger.map((entry) => ({
      id: `ledger-${entry.id}`,
      title:
        entry.kind === "topup"
          ? "Top-up"
          : entry.kind === "refund"
            ? "Refund"
            : entry.kind === "purchase"
              ? "Purchase"
              : entry.reason,
      amount: Math.abs(Number(entry.delta)),
      isPositive: Number(entry.delta) >= 0,
      status: "Success",
      createdAt: entry.created_at,
      reference: entry.reason || (entry.ref_id ? `#${entry.ref_id.slice(0, 8)}` : "Wallet"),
    }));

    const nonPaidTopups: UnifiedMoneyRow[] = topups
      .filter((t) => t.status !== "paid")
      .map((t) => ({
        id: `topup-${t.id}`,
        title: "Top-up",
        amount: Number(t.amount),
        isPositive: true,
        status:
          t.status === "created"
            ? "Pending"
            : t.status === "cancelled"
              ? "Cancelled"
              : "Failed",
        createdAt: t.created_at,
        reference: t.razorpay_order_id,
        topupId: t.id,
        retryAmount: Number(t.amount),
      }));

    return [...nonPaidTopups, ...ledgerRows].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [moneyLedger, topups]);

  const handleCheckPending = async (topupId: string) => {
    setCheckingId(topupId);
    try {
      const res = await fetch("/api/wallet/topup/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topup_id: topupId, action: "check" }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        showToast(json?.error || "Could not check payment status", "error");
        return;
      }
      if (json.status === "paid") {
        showToast(`${formatINR(json.amount)} credited to your wallet!`, "success");
        await Promise.all([refreshProfile(), loadWallet()]);
      } else if (json.status === "failed") {
        showToast("Payment marked as failed.", "info");
        await loadWallet();
      } else {
        showToast("Still pending confirmation from Razorpay.", "info");
      }
    } finally {
      setCheckingId(null);
    }
  };

  const handleRedeem = async (coupon: Coupon) => {
    setRedeemingId(coupon.id);
    try {
      const res = await fetch("/api/coupons/redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ couponId: coupon.id }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        showToast(json.error || "Failed to redeem coupon", "error");
        return;
      }
      showToast(`Unlocked ${coupon.name}! Code: ${json.code}`, "success");
      await Promise.all([refreshProfile(), loadWallet()]);
    } catch {
      showToast("Network error redeeming coupon", "error");
    } finally {
      setRedeemingId(null);
    }
  };

  const copyCode = async (code: string) => {
    await navigator.clipboard.writeText(code);
    setCopiedCode(code);
    showToast(`Copied ${code}`, "success");
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const level = getPointsLevel(lifetimePoints);

  return (
    <div className="space-y-4">
      {/* Two side-by-side Balance Cards */}
      <div className="grid grid-cols-2 gap-2.5">
        {/* Points Card */}
        <div className="rounded-2xl bg-gradient-to-br from-[#c8102e] to-[#8f0b21] p-3.5 text-white shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-white/80">
              Points
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold text-white">
              <Award className="h-3 w-3 text-amber-300" />
              {level.label}
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <Zap className="h-4 w-4 fill-amber-300 text-amber-300 self-center shrink-0" />
            <span className="text-2xl font-black tracking-tight tabular-nums">
              {pointsBalance.toLocaleString("en-IN")}
            </span>
          </div>
          <p className="mt-1 text-[10px] text-white/80 tabular-nums">
            Lifetime: {lifetimePoints.toLocaleString("en-IN")} pts
          </p>
        </div>

        {/* Money Card */}
        <div className="rounded-2xl border border-slate-200 bg-slate-900 p-3.5 text-white shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
              Wallet Balance (₹)
            </span>
            <IndianRupee className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          </div>
          <div className="mt-2">
            <span className="text-xl sm:text-2xl font-black tracking-tight tabular-nums break-all">
              {formatINR(moneyBalance)}
            </span>
          </div>
          <p className="mt-1 inline-flex items-center gap-1 text-[9px] font-bold text-amber-300">
            <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
            Test mode: no real money
          </p>
        </div>
      </div>

      {/* Primary CTA + Secondary Link */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => {
            setRetryPrefill(null);
            setTopUpOpen(true);
          }}
          className="flex flex-1 min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-[#c8102e] px-4 text-xs font-extrabold text-white shadow-xs hover:bg-[#a50d26]"
        >
          <Plus className="h-4 w-4" />
          Add money
        </button>
        <button
          type="button"
          onClick={() => setTab("coupons")}
          className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-800 hover:border-[#c8102e]"
        >
          <Ticket className="h-4 w-4 text-[#c8102e]" />
          Redeem coupons
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 rounded-2xl border border-slate-200 bg-slate-100 p-1">
        {(
          [
            { id: "money", label: "Money" },
            { id: "points", label: "Points" },
            { id: "coupons", label: "Coupons" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`min-h-[40px] rounded-xl text-xs font-extrabold transition ${
              tab === item.id
                ? "bg-white text-[#c8102e] shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {loading ? (
        <div className="space-y-2.5">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : loadError ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-center space-y-2.5">
          <p className="text-xs font-semibold text-rose-700">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadWallet()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#c8102e] px-4 text-xs font-bold text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      ) : tab === "money" ? (
        <div className={compact ? "space-y-2 max-h-72 overflow-y-auto pr-0.5" : "space-y-2.5"}>
          {moneyTimeline.length === 0 ? (
            <EmptyState
              icon={<IndianRupee className="h-5 w-5" />}
              title="No money transactions yet"
              description="Top up your test-mode wallet to pay for FanZone tickets & products."
            />
          ) : (
            <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white overflow-hidden">
              {moneyTimeline.map((row) => (
                <div key={row.id} className="px-3.5 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                        row.status === "Pending"
                          ? "bg-amber-50 text-amber-600"
                          : row.status === "Failed" || row.status === "Cancelled"
                            ? "bg-slate-100 text-slate-500"
                            : row.isPositive
                              ? "bg-emerald-50 text-emerald-600"
                              : "bg-red-50 text-[#c8102e]"
                      }`}
                    >
                      {row.status === "Pending" ? (
                        <Clock className="h-4 w-4" />
                      ) : row.status === "Failed" || row.status === "Cancelled" ? (
                        <XCircle className="h-4 w-4" />
                      ) : row.isPositive ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-slate-900">{row.title}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            row.status === "Success"
                              ? "bg-emerald-50 text-emerald-700"
                              : row.status === "Pending"
                                ? "bg-amber-50 text-amber-700"
                                : "bg-rose-50 text-rose-700"
                          }`}
                        >
                          {row.status}
                        </span>
                      </div>
                      <p className="truncate text-[11px] text-slate-500">{row.reference}</p>
                      <p className="text-[10px] text-slate-400">
                        {formatTimeAgo(row.createdAt)} •{" "}
                        {new Date(row.createdAt).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                        })}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0 space-y-1">
                    <p
                      className={`text-xs font-black tabular-nums ${
                        row.status !== "Success"
                          ? "text-slate-500"
                          : row.isPositive
                            ? "text-emerald-600"
                            : "text-[#c8102e]"
                      }`}
                    >
                      {row.status === "Success"
                        ? `${row.isPositive ? "+" : "-"}${formatINR(row.amount)}`
                        : formatINR(row.amount)}
                    </p>
                    {row.status === "Pending" && row.topupId && (
                      <button
                        type="button"
                        disabled={checkingId === row.topupId}
                        onClick={() => void handleCheckPending(row.topupId!)}
                        className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2 text-[10px] font-bold text-amber-800 hover:bg-amber-100"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${checkingId === row.topupId ? "animate-spin" : ""}`}
                        />
                        Check status
                      </button>
                    )}
                    {(row.status === "Failed" || row.status === "Cancelled") &&
                      row.retryAmount && (
                        <button
                          type="button"
                          onClick={() => {
                            setRetryPrefill(row.retryAmount!);
                            setTopUpOpen(true);
                          }}
                          className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[10px] font-bold text-slate-700 hover:bg-slate-100"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Retry
                        </button>
                      )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : tab === "points" ? (
        <div className={compact ? "space-y-2 max-h-72 overflow-y-auto pr-0.5" : "space-y-2.5"}>
          {pointsLedger.length === 0 ? (
            <EmptyState
              icon={<Zap className="h-5 w-5" />}
              title="No points activity yet"
              description="Scan an event QR or create posts to earn points."
            />
          ) : (
            <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white overflow-hidden">
              {pointsLedger.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-800">{entry.reason}</p>
                    <p className="text-[11px] text-slate-400">{formatTimeAgo(entry.created_at)}</p>
                  </div>
                  <span
                    className={`font-extrabold tabular-nums ${
                      entry.delta >= 0 ? "text-emerald-600" : "text-[#c8102e]"
                    }`}
                  >
                    {entry.delta >= 0 ? `+${entry.delta}` : entry.delta}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className={compact ? "space-y-4 max-h-72 overflow-y-auto pr-0.5" : "space-y-4"}>
          {myCoupons.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Your Coupons
              </h3>
              <div className="space-y-2">
                {myCoupons.map((uc) => (
                  <div
                    key={uc.id}
                    className={`flex items-center justify-between rounded-2xl border px-3.5 py-2.5 ${
                      uc.used
                        ? "border-slate-200 bg-slate-50 opacity-60"
                        : "border-emerald-200 bg-emerald-50"
                    }`}
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {uc.coupon?.name || "Store Coupon"}
                      </p>
                      <p className="font-mono text-xs text-emerald-700">
                        {uc.code} {uc.used ? "• Used" : `• ${uc.coupon?.discount_percent ?? ""}% off`}
                      </p>
                    </div>
                    {!uc.used && (
                      <button
                        type="button"
                        onClick={() => void copyCode(uc.code)}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-100"
                      >
                        {copiedCode === uc.code ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        Copy
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Redeem Merchandise Coupons
            </h3>
            {coupons.length === 0 ? (
              <EmptyState
                icon={<Ticket className="h-5 w-5" />}
                title="No coupons available"
                description="Check back soon for new merchandise discounts."
              />
            ) : (
              <div className="space-y-2">
                {coupons.map((coupon) => {
                  const canAfford = pointsBalance >= coupon.points_cost;
                  return (
                    <div
                      key={coupon.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-[#c8102e]">
                          <Ticket className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-slate-900">{coupon.name}</p>
                          <p className="text-xs text-slate-500">
                            {coupon.discount_percent}% off store order • {coupon.points_cost} pts
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!canAfford || redeemingId === coupon.id}
                        onClick={() => void handleRedeem(coupon)}
                        className="min-h-[42px] shrink-0 rounded-xl bg-[#c8102e] px-3.5 text-xs font-bold text-white transition hover:bg-[#a50d26] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                      >
                        {redeemingId === coupon.id ? "..." : "Redeem"}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      <TopUpSheet
        open={topUpOpen}
        onClose={() => setTopUpOpen(false)}
        prefillAmount={retryPrefill}
        currentBalance={moneyBalance}
        onSuccess={async () => {
          await loadWallet();
        }}
      />
    </div>
  );
}
