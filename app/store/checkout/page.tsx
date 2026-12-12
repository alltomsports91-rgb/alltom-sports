"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  IndianRupee,
  Loader2,
  Plus,
  ShieldCheck,
  Tag,
  Wallet,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { EmptyState } from "@/components/ui/EmptyState";
import { TopUpSheet } from "@/components/wallet/TopUpSheet";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { useCartStore } from "@/hooks/useCartStore";
import { createClient } from "@/lib/supabase/client";
import type { UserCoupon } from "@/lib/types";
import { formatINR, isSupabaseConfigured } from "@/lib/utils";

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

  const [walletBalance, setWalletBalance] = useState<number>(
    Number(profile?.money_balance ?? 0)
  );
  const [razorpayConfigured, setRazorpayConfigured] = useState(false);
  const [mockFallbackAllowed, setMockFallbackAllowed] = useState(false);
  const [topUpOpen, setTopUpOpen] = useState(false);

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
    wallet_amount: number;
    coupon_code: string | null;
    payment_method: string;
  } | null>(null);

  const loadWalletAndCoupons = useCallback(async () => {
    if (!user || !isSupabaseConfigured()) return;
    const [couponsRes, walletRes] = await Promise.all([
      supabase
        .from("user_coupons")
        .select("*, coupon:coupons(*)")
        .eq("user_id", user.id)
        .eq("used", false),
      fetch("/api/wallet", { cache: "no-store" })
        .then((r) => r.json())
        .catch(() => null),
    ]);
    if (couponsRes.data) setMyCoupons(couponsRes.data as UserCoupon[]);
    if (walletRes?.ok) {
      setWalletBalance(Number(walletRes.money_balance ?? 0));
      setRazorpayConfigured(Boolean(walletRes.razorpay_configured));
      setMockFallbackAllowed(Boolean(walletRes.mock_fallback_allowed));
    }
  }, [supabase, user]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadWalletAndCoupons();
    }, 0);
    return () => clearTimeout(t);
  }, [loadWalletAndCoupons]);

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
  const shortfall = Math.max(0, Number((finalTotal - walletBalance).toFixed(2)));
  const canPayWithWallet = walletBalance >= finalTotal;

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

  const placeOrder = async (paymentMethod: "wallet" | "mock_fallback") => {
    setPaying(true);
    try {
      if (paymentMethod === "mock_fallback") {
        await new Promise((r) => setTimeout(r, 900));
      }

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
          paymentMethod,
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
        total: Number(json.total ?? finalTotal),
        discount: Number(json.discount ?? totalDiscount),
        points_used: Number(json.points_used ?? 0),
        wallet_amount: Number(json.wallet_amount ?? 0),
        coupon_code: json.coupon_code || appliedCoupon?.code || null,
        payment_method: json.payment_method || paymentMethod,
      });
      setStep("confirmed");
      showToast("Order paid & confirmed!", "success");
    } catch {
      showToast("Network error placing order", "error");
    } finally {
      setPaying(false);
    }
  };

  if (step === "confirmed" && confirmedOrder) {
    return (
      <AppShell>
        <div className="rounded-2xl border border-emerald-200 bg-white p-6 text-center space-y-4 shadow-xs">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-900">Order Confirmed!</h1>
            <p className="mt-1 text-xs text-slate-500">
              Order ID:{" "}
              <span className="font-mono font-bold text-[#c8102e]">
                #{confirmedOrder.order_id.slice(0, 8).toUpperCase()}
              </span>
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-1.5">
            <div className="flex justify-between text-slate-600">
              <span>
                {confirmedOrder.payment_method === "mock_fallback"
                  ? "Total Paid (Mock Fallback)"
                  : "Paid from Wallet Balance"}
              </span>
              <span className="font-bold text-slate-900 tabular-nums">
                {formatINR(
                  confirmedOrder.payment_method === "wallet"
                    ? confirmedOrder.wallet_amount
                    : confirmedOrder.total
                )}
              </span>
            </div>
            {confirmedOrder.coupon_code && (
              <div className="flex justify-between text-emerald-700 font-semibold">
                <span>Coupon Applied</span>
                <span className="font-mono">{confirmedOrder.coupon_code}</span>
              </div>
            )}
            {confirmedOrder.points_used > 0 && (
              <div className="flex justify-between text-[#c8102e] font-semibold">
                <span>Points Redeemed</span>
                <span className="tabular-nums">-{confirmedOrder.points_used} pts</span>
              </div>
            )}
            {confirmedOrder.discount > 0 && (
              <div className="flex justify-between text-emerald-700 font-semibold">
                <span>Total Savings</span>
                <span className="tabular-nums">-{formatINR(confirmedOrder.discount)}</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-2">
            <Link
              href="/store/orders"
              className="flex min-h-[46px] items-center justify-center rounded-2xl border border-slate-200 bg-slate-100 text-xs font-bold text-slate-800"
            >
              View Orders
            </Link>
            <Link
              href="/store"
              className="flex min-h-[46px] items-center justify-center rounded-2xl bg-[#c8102e] text-xs font-extrabold text-white"
            >
              Tickets &amp; Products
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
              className="inline-flex min-h-[44px] items-center rounded-2xl bg-[#c8102e] px-5 text-xs font-extrabold text-white"
            >
              Browse Tickets &amp; Products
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
            className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 shadow-xs"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-xl font-black uppercase tracking-tight text-slate-900">
              {step === "details" ? "Checkout" : "Pay for Order"}
            </h1>
            <p className="text-xs text-slate-500">
              {step === "details"
                ? "Shipping, coupons & FanZone points"
                : "Pay directly with your FanZone Wallet"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-800">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <span className="font-bold">Test mode: no real money is charged</span>
        </div>

        {step === "details" ? (
          <form onSubmit={goToPayment} className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900">Shipping Address</h2>
              <div>
                <label htmlFor="ship-name" className="mb-1 block text-xs font-semibold text-slate-600">
                  Full Name
                </label>
                <input
                  id="ship-name"
                  type="text"
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="ship-phone" className="mb-1 block text-xs font-semibold text-slate-600">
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
                  className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="ship-addr" className="mb-1 block text-xs font-semibold text-slate-600">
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
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs">
              <div className="flex items-center gap-2">
                <Tag className="h-4 w-4 text-[#c8102e]" />
                <h2 className="text-sm font-bold text-slate-900">Coupons & Points</h2>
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
                          ? "border-[#c8102e] bg-red-50 text-[#c8102e]"
                          : "border-slate-200 bg-slate-50 text-slate-700"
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
                  className="flex-1 min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3.5 font-mono text-xs uppercase text-slate-900 placeholder:normal-case placeholder:text-slate-400 focus:border-[#c8102e] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleApplyCoupon()}
                  className="min-h-[44px] rounded-2xl border border-slate-200 bg-slate-100 px-4 text-xs font-bold text-slate-800"
                >
                  Apply
                </button>
              </div>

              <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50/70 px-3.5 py-2">
                <div className="flex items-center gap-2.5">
                  <Zap className="h-4 w-4 fill-[#c8102e] text-[#c8102e]" />
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      Use points ({profile?.points_balance ?? 0} available)
                    </p>
                    <p className="text-[11px] text-slate-600">
                      100 pts = ₹10 off • capped at 20% of subtotal
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={usePoints}
                  disabled={(profile?.points_balance ?? 0) < 10}
                  onChange={(e) => setUsePoints(e.target.checked)}
                  className="h-5 w-5 accent-[#c8102e]"
                />
              </label>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2 text-xs shadow-xs">
              <h2 className="text-sm font-bold text-slate-900 mb-2">Order Summary</h2>
              <div className="flex justify-between text-slate-500">
                <span>Subtotal ({items.reduce((s, i) => s + i.quantity, 0)} items)</span>
                <span className="font-semibold text-slate-800 tabular-nums">
                  {formatINR(subtotal)}
                </span>
              </div>
              {couponDiscount > 0 && (
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>Coupon ({appliedCoupon?.code})</span>
                  <span className="tabular-nums">-{formatINR(couponDiscount)}</span>
                </div>
              )}
              {pointsCalculation.discount > 0 && (
                <div className="flex justify-between text-[#c8102e] font-semibold">
                  <span>Points Discount ({pointsCalculation.pointsUsed} pts)</span>
                  <span className="tabular-nums">
                    -{formatINR(pointsCalculation.discount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-2.5 text-base font-black text-slate-900">
                <span>Total</span>
                <span className="text-[#c8102e] tabular-nums">{formatINR(finalTotal)}</span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
                <span className="flex items-center gap-1.5 font-semibold">
                  <Wallet className="h-3.5 w-3.5 text-[#c8102e]" />
                  Pay from wallet balance
                </span>
                <span className="font-black tabular-nums text-slate-900">
                  {formatINR(walletBalance)} available
                </span>
              </div>

              <button
                type="submit"
                className="mt-3 w-full min-h-[48px] rounded-2xl bg-[#c8102e] text-sm font-extrabold text-white hover:bg-[#a50d26]"
              >
                Continue to Payment
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            {/* Primary Wallet Payment Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4 shadow-xs">
              <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-[#c8102e]">
                    <IndianRupee className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900">FanZone Money Wallet</p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      Available: {formatINR(walletBalance)}
                    </p>
                  </div>
                </div>
                <span className="text-sm font-black text-[#c8102e] tabular-nums">
                  {formatINR(finalTotal)}
                </span>
              </div>

              {canPayWithWallet ? (
                <button
                  type="button"
                  disabled={paying}
                  onClick={() => void placeOrder("wallet")}
                  className="flex w-full min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-[#c8102e] text-sm font-extrabold text-white shadow hover:bg-[#a50d26] disabled:opacity-60"
                >
                  {paying ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Confirming Order...
                    </>
                  ) : (
                    <>
                      <Wallet className="h-4 w-4" />
                      Pay {formatINR(finalTotal)} with wallet balance
                    </>
                  )}
                </button>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    <p className="font-bold">Insufficient wallet balance</p>
                    <p className="mt-0.5 tabular-nums">
                      You need <span className="font-black">{formatINR(shortfall)}</span> more to
                      complete this order. Your cart &amp; address will stay intact.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTopUpOpen(true)}
                    className="flex w-full min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-[#c8102e] text-sm font-extrabold text-white shadow hover:bg-[#a50d26]"
                  >
                    <Plus className="h-4 w-4" />
                    Add {formatINR(Math.max(10, Math.ceil(shortfall)))} and pay
                  </button>
                </div>
              )}
            </div>

            {/* Clearly labelled Mock Fallback ONLY when Razorpay keys are absent */}
            {!razorpayConfigured && mockFallbackAllowed && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void placeOrder("mock_fallback");
                }}
                className="rounded-2xl border border-dashed border-slate-300 bg-white p-4 space-y-3 shadow-xs"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-bold text-slate-700">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    Fallback Mock Payment (Razorpay test keys not set)
                  </span>
                </div>

                <div>
                  <label htmlFor="card-num" className="mb-1 block text-xs font-semibold text-slate-600">
                    Card Number (any input accepted)
                  </label>
                  <input
                    id="card-num"
                    type="text"
                    required
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3.5 font-mono text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="card-exp" className="mb-1 block text-xs font-semibold text-slate-600">
                      Expiry
                    </label>
                    <input
                      id="card-exp"
                      type="text"
                      required
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(e.target.value)}
                      className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3.5 font-mono text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="card-cvv" className="mb-1 block text-xs font-semibold text-slate-600">
                      CVV
                    </label>
                    <input
                      id="card-cvv"
                      type="text"
                      required
                      value={cardCvv}
                      onChange={(e) => setCardCvv(e.target.value)}
                      className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3.5 font-mono text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={paying}
                  className="flex w-full min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-slate-900 text-xs font-extrabold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {paying ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Processing Mock Fallback...
                    </>
                  ) : (
                    `Pay ${formatINR(finalTotal)} (Mock Fallback)`
                  )}
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      <TopUpSheet
        open={topUpOpen}
        onClose={() => setTopUpOpen(false)}
        prefillAmount={Math.max(10, Math.ceil(shortfall))}
        currentBalance={walletBalance}
        onSuccess={async (newBalance) => {
          setWalletBalance(newBalance);
          setTopUpOpen(false);
          if (newBalance >= finalTotal) {
            await placeOrder("wallet");
          }
        }}
      />
    </AppShell>
  );
}
