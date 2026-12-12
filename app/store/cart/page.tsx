"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, Minus, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { EmptyState } from "@/components/ui/EmptyState";
import { useCartStore } from "@/hooks/useCartStore";
import { formatCurrency } from "@/lib/utils";

export default function CartPage() {
  const { items, updateQuantity, removeItem } = useCartStore();
  const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);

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
            <h1 className="text-xl font-extrabold text-white">Your Cart</h1>
            <p className="text-xs text-slate-400">
              {items.reduce((s, i) => s + i.quantity, 0)} item(s)
            </p>
          </div>
        </div>

        {items.length === 0 ? (
          <EmptyState
            icon={<ShoppingCart className="h-6 w-6" />}
            title="Your cart is empty"
            description="Browse jerseys, caps, and accessories in the FanZone Store."
            action={
              <Link
                href="/store"
                className="inline-flex min-h-[44px] items-center rounded-2xl bg-emerald-500 px-5 text-xs font-extrabold text-slate-950"
              >
                Shop Merch
              </Link>
            }
          />
        ) : (
          <>
            <div className="space-y-3">
              {items.map((item) => (
                <div
                  key={`${item.product_id}-${item.size}`}
                  className="flex items-center gap-3 rounded-3xl border border-slate-800 bg-[#101726] p-3"
                >
                  <img
                    src={item.image || "https://picsum.photos/seed/merch/200/200"}
                    alt={item.name}
                    className="h-18 w-18 shrink-0 rounded-2xl object-cover bg-slate-900"
                  />
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-sm font-bold text-white">
                      {item.name}
                    </h2>
                    <p className="text-xs text-slate-400">Size: {item.size}</p>
                    <p className="mt-1 text-sm font-extrabold text-emerald-400">
                      {formatCurrency(item.price * item.quantity)}
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-2">
                    <button
                      type="button"
                      aria-label="Remove item"
                      onClick={() => removeItem(item.product_id, item.size)}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                    <div className="flex items-center rounded-xl border border-slate-700 bg-[#070b14]">
                      <button
                        type="button"
                        aria-label="Decrease"
                        onClick={() => updateQuantity(item.product_id, item.size, -1)}
                        className="flex h-9 w-9 items-center justify-center text-slate-300"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-6 text-center text-xs font-bold text-white">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase"
                        onClick={() => updateQuantity(item.product_id, item.size, 1)}
                        className="flex h-9 w-9 items-center justify-center text-slate-300"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-3xl border border-slate-800 bg-[#101726] p-4 space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-400">Subtotal</span>
                <span className="text-lg font-black text-white">
                  {formatCurrency(subtotal)}
                </span>
              </div>
              <Link
                href="/store/checkout"
                className="flex w-full min-h-[48px] items-center justify-center rounded-2xl bg-emerald-500 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400"
              >
                Proceed to Checkout
              </Link>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
