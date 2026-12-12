"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Loader2,
  ShieldCheck,
  Tag,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { EmptyState } from "@/components/ui/EmptyState";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { useCartStore } from "@/hooks/useCartStore";
import { createClient } from "@/lib/supabase/client";
import type { UserCoupon } from "@/lib/types";
import { formatCurrency, isSupabaseConfigured } from "@/lib/utils";

export default function CheckoutPage() {
  const { user, profile, refreshProfile } = useApp();
  const { showToast } = useToast();
  const { items, clearCart } = useCartStore();
  const supabase = createClient();

  const [nameInput, setNameInput] = useState<string | null>(null);
  const name = nameInput ?? profile?.name ?? "";
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");

  const [myCoupons, setMyCoupons] = useState<UserCoupon[]>([]);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<UserCoupon | null>(null);
  const [usePoints, setUsePoints] = useState(false);

  const [step, setStep] = useState<"details" | "payment" | "confirmed">("details");
  const [cardNumber, setCardNumber] = useState("4242 4242 4242 4242");
  const [cardExpiry, setCardExpiry] = useState("12/28");
  const [cardCvv, setCardCvv] = useState("123");
  const [paying, setPaying] = useState(false);

  const [confirmedOrder, setConfirmedOrder] = useState<{
    order_id: string;
    total: number;
    discount: number;
    points_used: number;
  } | null>(null);

  useEffect(() => {
    if (!user || !isSupabaseConfigured()) return;
    supabase
      .from("user_coupons")
      .select("*, coupon:coupons(*)")
      .eq("user_id", user.id)
      .eq("used", false)
      .then(({ data }) => {
        if (data) setMyCoupons(data as UserCoupon[]);
      });
  }, [supabase, user]);

  const subtotal = useMemo(
    () => items.reduce((s, i) => s + i.price * i.quantity, 0),
    [items]
  );

  const couponDiscount = useMemo(() => {
    if (!appliedCoupon?.coupon) return 0;
    return Number(
      ((subtotal * appliedCoupon.coupon.discount_percent) / 100).toFixed(2)
    );
  }, [appliedCoupon, subtotal]);

  // 100 points = Rs 10 off (10 pts = Rs 1), capped at 20% of subtotal
  const pointsCalculation = useMemo(() => {
    if (!usePoints) return { pointsUsed: 0, discount: 0 };
    const balance = profile?.points_balance ?? 0;
    const capBySubtotal = Number((subtotal * 0.2).toFixed(2));
    const remainingAfterCoupon = Math.max(0, subtotal - couponDiscount);
    const maxRsDiscount = Math.min(capBySubtotal, remainingAfterCoupon);
    const maxUsablePoints = Math.floor(maxRsDiscount * 10);
    const snapped = Math.floor(Math.min(balance, maxUsablePoints) / 10) * 10;
    return {
      pointsUsed: snapped,
      discount: Number((snapped / 10).toFixed(2)),
    };
  }, [couponDiscount, profile?.points_balance, subtotal, usePoints]);

  const totalDiscount = Math.min(
    subtotal,
    couponDiscount + pointsCalculation.discount
  );
  const finalTotal = Math.max(0, Number((subtotal - totalDiscount).toFixed(2)));

  const handleApplyCoupon = (codeToApply?: string) => {
    const clean = (codeToApply ?? couponInput).trim().toUpperCase();
    if (!clean) {
      setAppliedCoupon(null);
      return;
    }
    const found = myCoupons.find((c) => c.code.toUpperCase() === clean);
    if (!found) {
      showToast("Coupon code not found or already used in your wallet.", "error");
      return;
    }
    setCouponInput(found.code);
    setAppliedCoupon(found);
    showToast(
      `Applied ${found.coupon?.name} (-${found.coupon?.discount_percent}%)`,
      "success"
    );
  };

  const goToPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim() || !address.trim()) {
      showToast("Please fill in name, phone, and shipping address.", "error");
      return;
    }
    setStep("payment");
  };

  const handleMockPay = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaying(true);
    try {
      // Short mock gateway animation
      await new Promise((r) => setTimeout(r, 1100));

      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map((i) => ({
            product_id: i.product_id,
            size: i.size,
            quantity: i.quantity,
          })),
          couponCode: appliedCoupon?.code || null,
          usePoints,
          address: { name, phone, address },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        showToast(json.error || "Order failed", "error");
        return;
      }

      clearCart();
      await refreshProfile();
      setConfirmedOrder({
        order_id: json.order_id,
        total: json.total,
        discount: json.discount,
        points_used: json.points_used,
      });
      setStep("confirmed");
      showToast("Order confirmed!", "success");
    } catch {
      showToast("Network error placing order", "error");
    } finally {
      setPaying(false);
    }
  };

  if (step === "confirmed" && confirmedOrder) {
    return (
      <AppShell>
        <div className="rounded-3xl border border-emerald-500/40 bg-gradient-to-b from-emerald-950/50 to-[#101726] p-6 text-center space-y-4">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-white">Order Confirmed!</h1>
            <p className="mt-1 text-xs text-slate-300">
              Order ID:{" "}
              <span className="font-mono font-bold text-emerald-300">
                #{confirmedOrder.order_id.slice(0, 8).toUpperCase()}
              </span>
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#070b14] p-4 text-xs space-y-1.5">
            <div className="flex justify-between text-slate-400">
              <span>Total Paid (Mock)</span>
              <span className="font-bold text-white">
                {formatCurrency(confirmedOrder.total)}
              </span>
            </div>
            {confirmedOrder.discount > 0 && (
              <div className="flex justify-between text-emerald-400">
                <span>Total Savings</span>
                <span>-{formatCurrency(confirmedOrder.discount)}</span>
              </div>
            )}
            {confirmedOrder.points_used > 0 && (
              <div className="flex justify-between text-orange-300">
                <span>Points Redeemed</span>
                <span>-{confirmedOrder.points_used} pts</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-2">
            <Link
              href="/store/orders"
              className="flex min-h-[46px] items-center justify-center rounded-2xl border border-slate-700 bg-slate-800 text-xs font-bold text-white"
            >
              View Orders
            </Link>
            <Link
              href="/store"
              className="flex min-h-[46px] items-center justify-center rounded-2xl bg-emerald-500 text-xs font-extrabold text-slate-950"
            >
              Back to Store
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  if (items.length === 0) {
    return (
      <AppShell>
        <EmptyState
          icon={<CreditCard className="h-6 w-6" />}
          title="Nothing to checkout"
          description="Add merchandise to your cart first."
          action={
            <Link
              href="/store"
              className="inline-flex min-h-[44px] items-center rounded-2xl bg-emerald-500 px-5 text-xs font-extrabold text-slate-950"
            >
              Browse Store
            </Link>
          }
        />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => (step === "payment" ? setStep("details") : history.back())}
            aria-label="Go back"
            className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-800 bg-[#101726] text-slate-200"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-xl font-extrabold text-white">
              {step === "details" ? "Checkout" : "Mock Payment"}
            </h1>
            <p className="text-xs text-slate-400">
              {step === "details"
                ? "Shipping, coupons & FanZone points"
                : "Demo gateway — any card details accepted"}
            </p>
          </div>
        </div>

        {step === "details" ? (
          <form onSubmit={goToPayment} className="space-y-4">
            {/* Shipping Address */}
            <div className="rounded-3xl border border-slate-800 bg-[#101726] p-4 space-y-3">
              <h2 className="text-sm font-bold text-white">Shipping Address</h2>
              <div>
                <label htmlFor="ship-name" className="mb-1 block text-xs text-slate-400">
                  Full Name
                </label>
                <input
                  id="ship-name"
                  type="text"
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="w-full min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-3.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="ship-phone" className="mb-1 block text-xs text-slate-400">
                  Phone Number
                </label>
                <input
                  id="ship-phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  placeholder="+91 98765 43210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-3.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="ship-addr" className="mb-1 block text-xs text-slate-400">
                  Street Address & City
                </label>
                <textarea
                  id="ship-addr"
                  rows={2}
                  required
                  autoComplete="street-address"
                  placeholder="42 Stadium View Road, Sector 5"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-2xl border border-slate-700 bg-[#070b14] p-3 text-sm text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>
            </div>

            {/* Coupon & Points */}
            <div className="rounded-3xl border border-slate-800 bg-[#101726] p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Tag className="h-4 w-4 text-orange-400" />
                <h2 className="text-sm font-bold text-white">Coupons & Points</h2>
              </div>

              {myCoupons.length > 0 && (
                <div className="flex gap-2 overflow-x-auto no-scrollbar">
                  {myCoupons.map((uc) => (
                    <button
                      key={uc.id}
                      type="button"
                      onClick={() => handleApplyCoupon(uc.code)}
                      className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                        appliedCoupon?.id === uc.id
                          ? "border-emerald-400 bg-emerald-500/20 text-emerald-300"
                          : "border-slate-700 bg-[#070b14] text-slate-300"
                      }`}
                    >
                      {uc.code} ({uc.coupon?.discount_percent}% off)
                    </button>
                  ))}
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="Enter coupon code (e.g. FZ-XXXXXX)"
                  className="flex-1 min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-3.5 font-mono text-xs uppercase text-white placeholder:normal-case placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleApplyCoupon()}
                  className="min-h-[44px] rounded-2xl border border-slate-700 bg-slate-800 px-4 text-xs font-bold text-white"
                >
                  Apply
                </button>
              </div>

              <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-950/20 px-3.5 py-2">
                <div className="flex items-center gap-2.5">
                  <Zap className="h-4 w-4 fill-emerald-400 text-emerald-400" />
                  <div>
                    <p className="text-xs font-bold text-white">
                      Use points ({profile?.points_balance ?? 0} available)
                    </p>
                    <p className="text-[11px] text-slate-400">
                      100 pts = Rs 10 off • capped at 20% of subtotal
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={usePoints}
                  disabled={(profile?.points_balance ?? 0) < 10}
                  onChange={(e) => setUsePoints(e.target.checked)}
                  className="h-5 w-5 accent-emerald-400"
                />
              </label>
            </div>

            {/* Order Summary */}
            <div className="rounded-3xl border border-slate-800 bg-[#101726] p-4 space-y-2 text-xs">
              <h2 className="text-sm font-bold text-white mb-2">Order Summary</h2>
              <div className="flex justify-between text-slate-400">
                <span>Subtotal ({items.reduce((s, i) => s + i.quantity, 0)} items)</span>
                <span className="text-slate-200">{formatCurrency(subtotal)}</span>
              </div>
              {couponDiscount > 0 && (
                <div className="flex justify-between text-orange-300">
                  <span>Coupon ({appliedCoupon?.code})</span>
                  <span>-{formatCurrency(couponDiscount)}</span>
                </div>
              )}
              {pointsCalculation.discount > 0 && (
                <div className="flex justify-between text-emerald-400">
                  <span>Points Discount ({pointsCalculation.pointsUsed} pts)</span>
                  <span>-{formatCurrency(pointsCalculation.discount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-800 pt-2.5 text-base font-black text-white">
                <span>Total</span>
                <span className="text-emerald-400">{formatCurrency(finalTotal)}</span>
              </div>

              <button
                type="submit"
                className="mt-3 w-full min-h-[48px] rounded-2xl bg-emerald-500 text-sm font-extrabold text-slate-950 hover:bg-emerald-400"
              >
                Continue to Payment
              </button>
            </div>
          </form>
        ) : (
          <form
            onSubmit={handleMockPay}
            className="rounded-3xl border border-slate-800 bg-[#101726] p-4 space-y-4"
          >
            <div className="flex items-center justify-between rounded-2xl bg-slate-900/90 px-3.5 py-2.5 text-xs">
              <span className="flex items-center gap-1.5 text-slate-300">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                Mock Checkout (No real charge)
              </span>
              <span className="font-black text-emerald-400">
                {formatCurrency(finalTotal)}
              </span>
            </div>

            <div>
              <label htmlFor="card-num" className="mb-1 block text-xs text-slate-400">
                Card Number (any input accepted)
              </label>
              <input
                id="card-num"
                type="text"
                required
                value={cardNumber}
                onChange={(e) => setCardNumber(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-3.5 font-mono text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="card-exp" className="mb-1 block text-xs text-slate-400">
                  Expiry
                </label>
                <input
                  id="card-exp"
                  type="text"
                  required
                  value={cardExpiry}
                  onChange={(e) => setCardExpiry(e.target.value)}
                  className="w-full min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-3.5 font-mono text-sm text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="card-cvv" className="mb-1 block text-xs text-slate-400">
                  CVV
                </label>
                <input
                  id="card-cvv"
                  type="text"
                  required
                  value={cardCvv}
                  onChange={(e) => setCardCvv(e.target.value)}
                  className="w-full min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-3.5 font-mono text-sm text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={paying}
              className="flex w-full min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-emerald-500 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-60"
            >
              {paying ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Processing Payment...
                </>
              ) : (
                `Pay ${formatCurrency(finalTotal)}`
              )}
            </button>
          </form>
        )}
      </div>
    </AppShell>
  );
}
