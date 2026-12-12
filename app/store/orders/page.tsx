"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Package } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { EmptyState } from "@/components/ui/EmptyState";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/AuthProvider";
import { createClient } from "@/lib/supabase/client";
import type { Order } from "@/lib/types";
import { formatCurrency, isSupabaseConfigured } from "@/lib/utils";

export default function OrdersPage() {
  const { user } = useApp();
  const supabase = createClient();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  const loadOrders = useCallback(async () => {
    if (!user || !isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data } = await supabase
        .from("orders")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });
      setOrders((data as Order[]) || []);
    } finally {
      setLoading(false);
    }
  }, [supabase, user]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadOrders();
    }, 0);
    return () => clearTimeout(t);
  }, [loadOrders]);

  return (
    <AppShell>
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <Link
            href="/store"
            aria-label="Back to Store"
            className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-800 bg-[#101726] text-slate-200"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="text-xl font-extrabold text-white">Orders History</h1>
            <p className="text-xs text-slate-400">Your FanZone merch orders</p>
          </div>
        </div>

        {loading ? (
          <CardListSkeleton count={3} />
        ) : orders.length === 0 ? (
          <EmptyState
            icon={<Package className="h-6 w-6" />}
            title="No orders yet"
            description="Your confirmed store orders will appear here."
            action={
              <Link
                href="/store"
                className="inline-flex min-h-[44px] items-center rounded-2xl bg-emerald-500 px-5 text-xs font-extrabold text-slate-950"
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
                className="rounded-3xl border border-slate-800 bg-[#101726] p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-mono text-xs font-bold text-emerald-300">
                      #{order.id.slice(0, 8).toUpperCase()}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {new Date(order.created_at).toLocaleString()}
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                    {order.status}
                  </span>
                </div>

                <div className="divide-y divide-slate-800/70 text-xs">
                  {order.items?.map((item, idx) => (
                    <div key={idx} className="flex justify-between py-1.5 text-slate-200">
                      <span>
                        {item.quantity}x {item.name} ({item.size})
                      </span>
                      <span className="font-semibold">
                        {formatCurrency(item.price * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between border-t border-slate-800 pt-2 text-xs">
                  <span className="text-slate-400">
                    {order.points_used > 0 ? `Used ${order.points_used} pts` : "Paid"}
                  </span>
                  <span className="text-sm font-black text-white">
                    Total: {formatCurrency(order.total)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
