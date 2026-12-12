"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Award, Check, Copy, Ticket, Zap } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import type { Coupon, PointsLedgerEntry, UserCoupon } from "@/lib/types";
import { formatTimeAgo, getPointsLevel, isSupabaseConfigured } from "@/lib/utils";
import { Skeleton } from "@/components/ui/Skeleton";

export function WalletSheet() {
  const { user, profile, isWalletOpen, setWalletOpen, refreshProfile } = useApp();
  const { showToast } = useToast();
  const supabase = createClient();

  const [ledger, setLedger] = useState<PointsLedgerEntry[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [myCoupons, setMyCoupons] = useState<UserCoupon[]>([]);
  const [loading, setLoading] = useState(false);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const loadWallet = useCallback(async () => {
    if (!user || !isSupabaseConfigured()) return;
    setLoading(true);
    try {
      const [{ data: ledgerRows }, { data: couponRows }, { data: userCouponRows }] =
        await Promise.all([
          supabase
            .from("points_ledger")
            .select("*")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false })
            .limit(20),
          supabase.from("coupons").select("*").order("points_cost", { ascending: true }),
          supabase
            .from("user_coupons")
            .select("*, coupon:coupons(*)")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false }),
        ]);
      setLedger((ledgerRows as PointsLedgerEntry[]) || []);
      setCoupons((couponRows as Coupon[]) || []);
      setMyCoupons((userCouponRows as UserCoupon[]) || []);
    } finally {
      setLoading(false);
    }
  }, [supabase, user]);

  useEffect(() => {
    if (!isWalletOpen) return;
    const t = setTimeout(() => {
      void loadWallet();
    }, 0);
    return () => clearTimeout(t);
  }, [isWalletOpen, loadWallet]);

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

  const level = getPointsLevel(profile?.lifetime_points ?? 0);

  return (
    <BottomSheet
      open={isWalletOpen}
      onClose={() => setWalletOpen(false)}
      title="FanZone Wallet"
    >
      <div className="space-y-5">
        {/* Balance & Level Card */}
        <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-950/60 via-[#111c2d] to-[#101726] p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Available Balance
              </p>
              <div className="mt-1 flex items-baseline gap-1.5">
                <Zap className="h-5 w-5 fill-emerald-400 text-emerald-400 self-center" />
                <span className="text-3xl font-extrabold tracking-tight text-white">
                  {profile?.points_balance ?? 0}
                </span>
                <span className="text-xs font-semibold text-emerald-300">PTS</span>
              </div>
            </div>
            <div
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${level.colorClass}`}
            >
              <Award className="h-3.5 w-3.5" />
              {level.label} Tier
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Lifetime points: <span className="font-semibold text-slate-200">{profile?.lifetime_points ?? 0}</span>
            {level.nextThreshold
              ? ` • ${level.nextThreshold - (profile?.lifetime_points ?? 0)} pts to next tier`
              : " • Top Fan Tier unlocked!"}
          </p>
        </div>

        {/* My Redeemed Coupons */}
        {myCoupons.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Your Coupons
            </h2>
            <div className="space-y-2">
              {myCoupons.map((uc) => (
                <div
                  key={uc.id}
                  className={`flex items-center justify-between rounded-2xl border px-3.5 py-2.5 ${
                    uc.used
                      ? "border-slate-800 bg-slate-900/50 opacity-60"
                      : "border-emerald-500/30 bg-emerald-950/20"
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold text-white">
                      {uc.coupon?.name || "Store Coupon"}
                    </p>
                    <p className="font-mono text-xs text-emerald-300">
                      {uc.code} {uc.used ? "• Used" : `• ${uc.coupon?.discount_percent ?? ""}% off`}
                    </p>
                  </div>
                  {!uc.used && (
                    <button
                      type="button"
                      onClick={() => copyCode(uc.code)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-slate-800 px-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                    >
                      {copiedCode === uc.code ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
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

        {/* Redeemable Coupons */}
        <section className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Redeem Merchandise Coupons
          </h2>
          {loading ? (
            <Skeleton className="h-24 w-full" />
          ) : (
            <div className="space-y-2">
              {coupons.map((coupon) => {
                const canAfford = (profile?.points_balance ?? 0) >= coupon.points_cost;
                return (
                  <div
                    key={coupon.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#172136]/70 px-3.5 py-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500/15 text-orange-400">
                        <Ticket className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-white">{coupon.name}</p>
                        <p className="text-xs text-slate-400">
                          {coupon.discount_percent}% off store order • {coupon.points_cost} pts
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!canAfford || redeemingId === coupon.id}
                      onClick={() => handleRedeem(coupon)}
                      className="min-h-[40px] shrink-0 rounded-xl bg-emerald-500 px-3.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                    >
                      {redeemingId === coupon.id ? "..." : "Redeem"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Points History */}
        <section className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Points Activity
          </h2>
          {loading ? (
            <Skeleton className="h-28 w-full" />
          ) : ledger.length === 0 ? (
            <p className="rounded-2xl border border-slate-800 px-4 py-5 text-center text-xs text-slate-400">
              No points transactions yet. Scan an event QR or create a post to earn!
            </p>
          ) : (
            <div className="divide-y divide-slate-800/80 rounded-2xl border border-slate-800 bg-[#0c1220]">
              {ledger.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-medium text-slate-200">{entry.reason}</p>
                    <p className="text-[11px] text-slate-500">{formatTimeAgo(entry.created_at)}</p>
                  </div>
                  <span
                    className={`font-bold ${
                      entry.delta >= 0 ? "text-emerald-400" : "text-orange-400"
                    }`}
                  >
                    {entry.delta >= 0 ? `+${entry.delta}` : entry.delta}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </BottomSheet>
  );
}
