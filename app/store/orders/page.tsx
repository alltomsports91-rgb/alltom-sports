"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Package, RotateCcw, Ticket } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { AppShell } from "@/components/layout/AppShell";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { RoleBadge } from "@/components/ui/RoleBadge";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { canManageStore } from "@/lib/permissions";
import type { Order, Profile } from "@/lib/types";
import { formatINR, isSupabaseConfigured } from "@/lib/utils";

interface OrderWithBuyer extends Order {
  buyer?: Pick<Profile, "id" | "name" | "role"> | null;
}

function OrdersContent() {
  const searchParams = useSearchParams();
  const { user, profile, refreshProfile } = useApp();
  const { showToast } = useToast();
  const isOrganizer = canManageStore(profile?.role);

  const [scope, setScope] = useState<"mine" | "all">(
    searchParams?.get("all") === "1" ? "all" : "mine"
  );
  const [orders, setOrders] = useState<OrderWithBuyer[]>([]);
  const [loading, setLoading] = useState(true);
  const [refundTarget, setRefundTarget] = useState<OrderWithBuyer | null>(null);
  const [refunding, setRefunding] = useState(false);

  const effectiveScope = isOrganizer && scope === "all" ? "all" : "mine";

  const loadOrders = useCallback(async () => {
    if (!user || !isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        effectiveScope === "all" ? "/api/store/orders?all=1" : "/api/store/orders"
      );
      const json = await res.json();
      if (res.ok && json.ok) {
        setOrders((json.orders as OrderWithBuyer[]) || []);
      }
    } finally {
      setLoading(false);
    }
  }, [effectiveScope, user]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadOrders();
    }, 0);
    return () => clearTimeout(t);
  }, [loadOrders]);

  const handleConfirmRefund = async () => {
    if (!refundTarget) return;
    setRefunding(true);
    try {
      const res = await fetch(`/api/store/orders/${refundTarget.id}/refund`, {
        method: "POST",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        showToast(json?.error || "Could not refund order", "error");
        return;
      }
      showToast(
        `Refunded ${formatINR(json.refunded_amount || 0)}${
          json.refunded_points ? ` + ${json.refunded_points} pts` : ""
        }`,
        "success"
      );
      setRefundTarget(null);
      await Promise.all([loadOrders(), refreshProfile()]);
    } finally {
      setRefunding(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Link
          href="/store"
          aria-label="Back to Tickets & Products"
          className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 shadow-xs"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <h1 className="text-xl font-black uppercase tracking-tight text-slate-900">
            {effectiveScope === "all" ? "All Club Orders" : "Orders History"}
          </h1>
          <p className="text-xs text-slate-500">
            {effectiveScope === "all"
              ? "Organizer overview & refund management"
              : "Your FanZone merch orders"}
          </p>
        </div>
      </div>

      {isOrganizer && (
        <div className="grid grid-cols-2 rounded-2xl border border-slate-200 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setScope("mine")}
            className={`min-h-[40px] rounded-xl text-xs font-bold ${
              effectiveScope === "mine" ? "bg-[#c8102e] text-white" : "text-slate-600"
            }`}
          >
            My Orders
          </button>
          <button
            type="button"
            onClick={() => setScope("all")}
            className={`min-h-[40px] rounded-xl text-xs font-bold ${
              effectiveScope === "all" ? "bg-purple-600 text-white" : "text-slate-600"
            }`}
          >
            All Club Orders
          </button>
        </div>
      )}

      {loading ? (
        <CardListSkeleton count={3} />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={<Package className="h-6 w-6" />}
          title="No orders yet"
          description="Confirmed store orders will appear here."
          action={
            <Link
              href="/store"
              className="inline-flex min-h-[44px] items-center rounded-2xl bg-[#c8102e] px-5 text-xs font-extrabold text-white"
            >
              Browse Tickets &amp; Products
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {orders.map((order) => {
            const isRefunded = order.status === "refunded" || Boolean(order.refunded_at);
            return (
              <div
                key={order.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5 shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-bold text-[#c8102e]">
                      #{order.id.slice(0, 8).toUpperCase()}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {new Date(order.created_at).toLocaleString()}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase shrink-0 ${
                      isRefunded
                        ? "bg-amber-100 text-amber-800"
                        : "bg-emerald-100 text-emerald-700"
                    }`}
                  >
                    {order.status}
                  </span>
                </div>

                {effectiveScope === "all" && order.buyer && (
                  <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-1.5 text-xs">
                    <span className="font-bold text-slate-800 truncate">
                      {order.buyer.name}
                    </span>
                    <RoleBadge role={order.buyer.role} />
                  </div>
                )}

                <div className="divide-y divide-slate-100 text-xs">
                  {order.items?.map((item, idx) => {
                    const isTicket = /ticket|pass/i.test(item.name);
                    return (
                      <div key={idx} className="py-1.5 space-y-2">
                        <div className="flex justify-between text-slate-700">
                          <span className="flex items-center gap-1.5">
                            {isTicket && (
                              <Ticket className="h-3.5 w-3.5 shrink-0 text-[#c8102e]" />
                            )}
                            {item.quantity}x {item.name} ({item.size})
                          </span>
                          <span className="font-bold tabular-nums">
                            {formatINR(item.price * item.quantity)}
                          </span>
                        </div>
                        {isTicket && (
                          <div
                            className={`flex items-center gap-3 rounded-xl border p-2.5 ${
                              isRefunded
                                ? "border-slate-200 bg-slate-50 opacity-60"
                                : "border-red-200 bg-red-50/50"
                            }`}
                          >
                            <div className="rounded-lg bg-white p-1.5 border border-slate-200 shrink-0">
                              <QRCodeSVG
                                value={`FZ-PASS:${order.id}:${idx}:${item.size}`}
                                size={52}
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="text-[10px] font-black uppercase tracking-wider text-[#c8102e]">
                                {isRefunded
                                  ? "Void — Ticket Refunded"
                                  : "Digital Entry Pass"}
                              </p>
                              <p className="truncate text-xs font-bold text-slate-900">
                                {item.size} • {item.quantity} {item.quantity === 1 ? "Pass" : "Passes"}
                              </p>
                              <p className="font-mono text-[10px] text-slate-500">
                                CODE: FZ-{order.id.slice(0, 6).toUpperCase()}-{idx + 1}
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="space-y-1 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {order.payment_method === "mock_fallback"
                        ? "Mock fallback"
                        : Number(order.wallet_amount ?? 0) > 0
                          ? `Wallet: ${formatINR(Number(order.wallet_amount))}`
                          : "Paid"}
                      {order.points_used > 0 ? ` • ${order.points_used} pts` : ""}
                      {order.coupon_code ? ` • ${order.coupon_code}` : ""}
                    </span>
                    <span className="text-sm font-black text-slate-900 tabular-nums">
                      Total: {formatINR(order.total)}
                    </span>
                  </div>

                  {isOrganizer && effectiveScope === "all" && !isRefunded && (
                    <div className="pt-1.5 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setRefundTarget(order)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 hover:bg-rose-100"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Cancel &amp; Refund
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <BottomSheet
        open={Boolean(refundTarget)}
        onClose={() => setRefundTarget(null)}
        title="Cancel & Refund Order?"
      >
        {refundTarget && (
          <div className="space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">
              Refunding{" "}
              <span className="font-mono font-bold text-slate-900">
                #{refundTarget.id.slice(0, 8).toUpperCase()}
              </span>{" "}
              will restore item stock, return{" "}
              <span className="font-bold text-emerald-700">
                {formatINR(Number(refundTarget.wallet_amount ?? 0))}
              </span>{" "}
              to the buyer&apos;s wallet
              {refundTarget.points_used > 0
                ? ` and ${refundTarget.points_used} points`
                : ""}
              . This cannot be undone or refunded twice.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                className="flex-1 min-h-[46px] rounded-2xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
              >
                Keep Order
              </button>
              <button
                type="button"
                disabled={refunding}
                onClick={() => void handleConfirmRefund()}
                className="flex-1 min-h-[46px] rounded-2xl bg-[#c8102e] text-xs font-extrabold text-white hover:bg-[#a50d26] disabled:opacity-50"
              >
                {refunding ? "Refunding..." : "Confirm Refund"}
              </button>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}

export default function OrdersPage() {
  return (
    <AppShell>
      <Suspense fallback={<CardListSkeleton count={3} />}>
        <OrdersContent />
      </Suspense>
    </AppShell>
  );
}
