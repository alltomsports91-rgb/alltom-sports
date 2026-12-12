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
            aria-label="Back to Tickets & Products"
            className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 shadow-xs"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="text-xl font-black uppercase tracking-tight text-slate-900">
              Your Cart
            </h1>
            <p className="text-xs text-slate-500">
              {items.reduce((s, i) => s + i.quantity, 0)} item(s)
            </p>
          </div>
        </div>

        {items.length === 0 ? (
          <EmptyState
            icon={<ShoppingCart className="h-6 w-6" />}
            title="Your cart is empty"
            description="Browse match tickets, cup passes, jerseys, and gear in Tickets & Products."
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
          <>
            <div className="space-y-3">
              {items.map((item) => (
                <div
                  key={`${item.product_id}-${item.size}`}
                  className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs"
                >
                  <img
                    src={item.image || "/images/prod-jersey-home.jpg"}
                    alt={item.name}
                    className="h-18 w-18 shrink-0 rounded-xl object-cover bg-slate-100"
                  />
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-sm font-bold text-slate-900">
                      {item.name}
                    </h2>
                    <p className="text-xs text-slate-500">Size: {item.size}</p>
                    <p className="mt-1 text-sm font-black text-[#c8102e]">
                      {formatCurrency(item.price * item.quantity)}
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-2">
                    <button
                      type="button"
                      aria-label="Remove item"
                      onClick={() => removeItem(item.product_id, item.size)}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                    <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50">
                      <button
                        type="button"
                        aria-label="Decrease"
                        onClick={() => updateQuantity(item.product_id, item.size, -1)}
                        className="flex h-9 w-9 items-center justify-center text-slate-600"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-6 text-center text-xs font-bold text-slate-900">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase"
                        onClick={() => updateQuantity(item.product_id, item.size, 1)}
                        className="flex h-9 w-9 items-center justify-center text-slate-600"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-500">Subtotal</span>
                <span className="text-lg font-black text-slate-900">
                  {formatCurrency(subtotal)}
                </span>
              </div>
              <Link
                href="/store/checkout"
                className="flex w-full min-h-[48px] items-center justify-center rounded-2xl bg-[#c8102e] text-sm font-extrabold text-white shadow hover:bg-[#a50d26]"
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
