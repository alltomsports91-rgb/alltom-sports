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
        <div className="rounded-2xl bg-gradient-to-br from-[#c8102e] to-[#8f0b21] p-4 text-white shadow-md">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-white/80">
                Available Balance
              </p>
              <div className="mt-1 flex items-baseline gap-1.5">
                <Zap className="h-5 w-5 fill-amber-300 text-amber-300 self-center" />
                <span className="text-3xl font-black tracking-tight text-white">
                  {profile?.points_balance ?? 0}
                </span>
                <span className="text-xs font-bold text-white/90">PTS</span>
              </div>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/15 px-3 py-1 text-xs font-bold text-white">
              <Award className="h-3.5 w-3.5 text-amber-300" />
              {level.label} Tier
            </div>
          </div>
          <p className="mt-2 text-xs text-white/85">
            Lifetime points: <span className="font-bold text-white">{profile?.lifetime_points ?? 0}</span>
            {level.nextThreshold
              ? ` • ${level.nextThreshold - (profile?.lifetime_points ?? 0)} pts to next tier`
              : " • Top Fan Tier unlocked!"}
          </p>
        </div>

        {/* My Redeemed Coupons */}
        {myCoupons.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Your Coupons
            </h2>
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
                      onClick={() => copyCode(uc.code)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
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

        {/* Redeemable Coupons */}
        <section className="space-y-2">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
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
                    className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-[#c8102e]">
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
                      onClick={() => handleRedeem(coupon)}
                      className="min-h-[40px] shrink-0 rounded-xl bg-[#c8102e] px-3.5 text-xs font-bold text-white transition hover:bg-[#a50d26] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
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
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Points Activity
          </h2>
          {loading ? (
            <Skeleton className="h-28 w-full" />
          ) : ledger.length === 0 ? (
            <p className="rounded-2xl border border-slate-200 px-4 py-5 text-center text-xs text-slate-500">
              No points transactions yet. Scan an event QR or create a post to earn!
            </p>
          ) : (
            <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
              {ledger.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-800">{entry.reason}</p>
                    <p className="text-[11px] text-slate-400">{formatTimeAgo(entry.created_at)}</p>
                  </div>
                  <span
                    className={`font-extrabold ${
                      entry.delta >= 0 ? "text-emerald-600" : "text-[#c8102e]"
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
