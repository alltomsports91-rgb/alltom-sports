"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Package } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { EmptyState } from "@/components/ui/EmptyState";
import { RoleBadge } from "@/components/ui/RoleBadge";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/AuthProvider";
import { canManageStore } from "@/lib/permissions";
import type { Order, Profile } from "@/lib/types";
import { formatCurrency, isSupabaseConfigured } from "@/lib/utils";

interface OrderWithBuyer extends Order {
  buyer?: Pick<Profile, "id" | "name" | "role"> | null;
}

function OrdersContent() {
  const searchParams = useSearchParams();
  const { user, profile } = useApp();
  const isOrganizer = canManageStore(profile?.role);

  const [scope, setScope] = useState<"mine" | "all">(
    searchParams?.get("all") === "1" ? "all" : "mine"
  );
  const [orders, setOrders] = useState<OrderWithBuyer[]>([]);
  const [loading, setLoading] = useState(true);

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

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Link
          href="/store"
          aria-label="Back to Store"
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
              ? "Organizer overview of all FanZone orders"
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
              Visit Store
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {orders.map((order) => (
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
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-700 shrink-0">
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
                {order.items?.map((item, idx) => (
                  <div key={idx} className="flex justify-between py-1.5 text-slate-700">
                    <span>
                      {item.quantity}x {item.name} ({item.size})
                    </span>
                    <span className="font-bold tabular-nums">
                      {formatCurrency(item.price * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
                <span className="text-slate-500">
                  {order.points_used > 0 ? `Used ${order.points_used} pts` : "Paid"}
                </span>
                <span className="text-sm font-black text-slate-900 tabular-nums">
                  Total: {formatCurrency(order.total)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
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
