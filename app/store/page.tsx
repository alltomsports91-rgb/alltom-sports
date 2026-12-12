"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Minus,
  Package,
  Plus,
  Search,
  Settings,
  ShoppingBag,
  ShoppingCart,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ProductCard } from "@/components/store/ProductCard";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/AuthProvider";
import { useCartStore } from "@/hooks/useCartStore";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import { canManageStore } from "@/lib/permissions";
import type { Product } from "@/lib/types";
import { formatCurrency, isSupabaseConfigured } from "@/lib/utils";

const CATEGORIES = ["All", "Jerseys", "Caps", "Accessories"];

export default function StorePage() {
  const { profile } = useApp();
  const supabase = createClient();
  const { showToast } = useToast();
  const addItem = useCartStore((s) => s.addItem);
  const cartCount = useCartStore((s) =>
    s.items.reduce((sum, item) => sum + item.quantity, 0)
  );

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");

  const [selected, setSelected] = useState<Product | null>(null);
  const [selectedSize, setSelectedSize] = useState("M");
  const [qty, setQty] = useState(1);

  const loadProducts = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .order("category")
        .order("name");
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      setProducts((data as Product[]) || []);
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadProducts();
    }, 0);
    return () => clearTimeout(t);
  }, [loadProducts]);

  const openDetail = (product: Product) => {
    setSelected(product);
    setSelectedSize(product.sizes?.[0] || "One Size");
    setQty(1);
  };

  const handleAddToCart = () => {
    if (!selected) return;
    if (selected.stock <= 0) {
      showToast("This item is out of stock.", "error");
      return;
    }
    addItem({
      product_id: selected.id,
      name: selected.name,
      price: selected.price,
      image: selected.images?.[0] || "",
      size: selectedSize,
      quantity: qty,
    });
    showToast(`Added ${qty}x ${selected.name} to cart!`, "success");
    setSelected(null);
  };

  const filtered = useMemo(() => {
    return products.filter((p) => {
      const matchesCat = category === "All" || p.category === category;
      const matchesSearch =
        !search.trim() ||
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.category.toLowerCase().includes(search.toLowerCase());
      return matchesCat && matchesSearch;
    });
  }, [category, products, search]);

  return (
    <AppShell>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-black uppercase tracking-tight text-slate-900">
              FanZone Store
            </h1>
            <p className="text-xs text-slate-500">
              Official gear • Redeem points for up to 20% off
            </p>
          </div>
          <div className="flex items-center gap-2">
            {canManageStore(profile?.role) && (
              <Link
                href="/store/manage"
                aria-label="Manage Store"
                className="flex h-11 items-center gap-1 rounded-2xl border border-purple-200 bg-purple-50 px-3 text-xs font-extrabold text-purple-700 shadow-xs"
              >
                <Settings className="h-4 w-4" />
                <span>Manage</span>
              </Link>
            )}
            <Link
              href="/store/orders"
              aria-label="Order History"
              className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 shadow-xs hover:text-slate-900"
            >
              <Package className="h-5 w-5" />
            </Link>
            <Link
              href="/store/cart"
              aria-label="View Cart"
              className="relative flex h-11 items-center gap-1.5 rounded-2xl bg-[#c8102e] px-3.5 text-xs font-extrabold text-white shadow"
            >
              <ShoppingCart className="h-4 w-4" />
              <span>{cartCount}</span>
            </Link>
          </div>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search jerseys, caps, scarves..."
            aria-label="Search store products"
            className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#c8102e] focus:outline-none"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`min-h-[38px] shrink-0 rounded-full border px-4 text-xs font-bold transition ${
                category === cat
                  ? "border-[#c8102e] bg-[#c8102e] text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:text-slate-900"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="grid grid-cols-2 gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-56 w-full rounded-2xl" />
            ))}
          </div>
        ) : errorMsg ? (
          <EmptyState
            icon={<ShoppingBag className="h-6 w-6 text-[#c8102e]" />}
            title="Could not load store"
            description={errorMsg}
            action={
              <button
                type="button"
                onClick={loadProducts}
                className="min-h-[44px] rounded-2xl bg-[#c8102e] px-5 text-xs font-bold text-white"
              >
                Retry
              </button>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<ShoppingBag className="h-6 w-6" />}
            title="No matching gear"
            description="Try a different category or search query."
          />
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {filtered.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onSelect={openDetail}
              />
            ))}
          </div>
        )}
      </div>

      <BottomSheet
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.name || "Product Details"}
      >
        {selected && (
          <div className="space-y-4">
            <div className="flex gap-2 overflow-x-auto no-scrollbar">
              {(selected.images?.length ? selected.images : ["/images/prod-jersey-home.jpg"]).map(
                (img, idx) => (
                  <img
                    key={idx}
                    src={img}
                    alt={`${selected.name} ${idx + 1}`}
                    className="h-56 w-full shrink-0 rounded-2xl object-cover bg-slate-100"
                  />
                )
              )}
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xl font-black text-[#c8102e]">
                {formatCurrency(selected.price)}
              </span>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                {selected.stock > 0 ? `${selected.stock} in stock` : "Sold out"}
              </span>
            </div>

            {selected.description && (
              <p className="text-xs leading-relaxed text-slate-600">
                {selected.description}
              </p>
            )}

            {selected.sizes?.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Size
                </p>
                <div className="flex flex-wrap gap-2">
                  {selected.sizes.map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => setSelectedSize(size)}
                      className={`min-h-[40px] min-w-[48px] rounded-xl border px-3 text-xs font-bold transition ${
                        selectedSize === size
                          ? "border-[#c8102e] bg-[#c8102e] text-white"
                          : "border-slate-200 bg-slate-50 text-slate-700"
                      }`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center gap-3 pt-2">
              <div className="flex items-center rounded-2xl border border-slate-200 bg-slate-50">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="flex h-11 w-11 items-center justify-center text-slate-600 hover:text-slate-900"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-8 text-center text-sm font-bold text-slate-900">
                  {qty}
                </span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() => setQty((q) => Math.min(selected.stock || 10, q + 1))}
                  className="flex h-11 w-11 items-center justify-center text-slate-600 hover:text-slate-900"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={selected.stock <= 0}
                onClick={handleAddToCart}
                className="flex-1 min-h-[48px] rounded-2xl bg-[#c8102e] text-sm font-extrabold text-white hover:bg-[#a50d26] disabled:opacity-40"
              >
                Add to cart • {formatCurrency(selected.price * qty)}
              </button>
            </div>
          </div>
        )}
      </BottomSheet>
    </AppShell>
  );
}
