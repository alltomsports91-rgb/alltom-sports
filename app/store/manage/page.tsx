"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Edit3, Package, Plus, ShieldAlert, ShoppingBag, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import { canManageStore } from "@/lib/permissions";
import type { Product } from "@/lib/types";
import { formatCurrency, isSupabaseConfigured } from "@/lib/utils";

const CATEGORIES = ["Match Tickets", "Cup Passes", "Jerseys", "Caps", "Accessories"];

export default function ManageStorePage() {
  const { profile, loading: authLoading } = useApp();
  const { showToast } = useToast();
  const supabase = createClient();

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Jerseys");
  const [price, setPrice] = useState("899");
  const [stock, setStock] = useState("25");
  const [sizesInput, setSizesInput] = useState("S, M, L, XL");
  const [imageUrl, setImageUrl] = useState("/images/prod-jersey-home.jpg");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const allowManage = canManageStore(profile?.role);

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
      if (allowManage) void loadProducts();
      else setLoading(false);
    }, 0);
    return () => clearTimeout(t);
  }, [allowManage, loadProducts]);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setCategory("Jerseys");
    setPrice("899");
    setStock("25");
    setSizesInput("S, M, L, XL");
    setImageUrl("/images/prod-jersey-home.jpg");
    setDescription("");
    setSheetOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setName(p.name);
    setCategory(p.category);
    setPrice(String(p.price));
    setStock(String(p.stock));
    setSizesInput((p.sizes || ["One Size"]).join(", "));
    setImageUrl(p.images?.[0] || "/images/prod-jersey-home.jpg");
    setDescription(p.description || "");
    setSheetOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allowManage) return;
    setSaving(true);
    try {
      const sizes = sizesInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch("/api/store/products", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editing ? { id: editing.id } : {}),
          name,
          category,
          price: Number(price),
          stock: Number(stock),
          description,
          image_url: imageUrl,
          sizes: sizes.length > 0 ? sizes : ["One Size"],
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        showToast(json.error || "Could not save product", "error");
        return;
      }
      showToast(editing ? "Product updated!" : "Product added to store!", "success");
      setSheetOpen(false);
      await loadProducts();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p: Product) => {
    if (!allowManage) return;
    const res = await fetch(`/api/store/products?id=${encodeURIComponent(p.id)}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      showToast(json.error || "Could not delete product", "error");
      return;
    }
    showToast("Product removed.", "info");
    await loadProducts();
  };

  if (!authLoading && !allowManage) {
    return (
      <AppShell>
        <EmptyState
          icon={<ShieldAlert className="h-6 w-6 text-[#c8102e]" />}
          title="Organizer Access Only"
          description="Only club organizers can add, edit, or delete store products."
        />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              href="/store"
              aria-label="Back to Tickets & Products"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div className="min-w-0">
              <h1 className="text-lg font-black uppercase tracking-tight text-slate-900 truncate">
                Manage Products
              </h1>
              <p className="text-xs text-slate-500 truncate">
                Organizer catalog &amp; club orders
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openCreate}
            className="min-h-[42px] px-3.5 rounded-2xl bg-[#c8102e] text-white text-xs font-extrabold flex items-center gap-1.5 shrink-0"
          >
            <Plus className="h-4 w-4" />
            Add Item
          </button>
        </div>

        <Link
          href="/store/orders?all=1"
          className="flex min-h-[44px] items-center justify-between rounded-2xl border border-purple-200 bg-purple-50/70 px-4 text-xs font-extrabold text-purple-800"
        >
          <span className="flex items-center gap-2">
            <Package className="h-4 w-4" />
            View All Club Orders
          </span>
          <span>Open →</span>
        </Link>

        {loading ? (
          <CardListSkeleton count={4} />
        ) : errorMsg ? (
          <EmptyState
            icon={<ShoppingBag className="h-6 w-6 text-[#c8102e]" />}
            title="Could not load catalog"
            description={errorMsg}
          />
        ) : products.length === 0 ? (
          <EmptyState
            icon={<ShoppingBag className="h-6 w-6" />}
            title="No products yet"
            description="Tap Add Item to create your first FanZone merch item."
          />
        ) : (
          <div className="space-y-2.5">
            {products.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={p.images?.[0] || "/images/prod-jersey-home.jpg"}
                    alt={p.name}
                    className="h-12 w-12 rounded-xl object-cover bg-slate-100 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">{p.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {p.category} • {formatCurrency(p.price)} • Stock:{" "}
                      <span className="font-bold text-slate-700 tabular-nums">{p.stock}</span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(p)}
                    aria-label={`Edit ${p.name}`}
                    className="h-10 w-10 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 flex items-center justify-center"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(p)}
                    aria-label={`Delete ${p.name}`}
                    className="h-10 w-10 rounded-xl bg-rose-50 text-[#c8102e] hover:bg-rose-100 flex items-center justify-center"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editing ? "Edit Product" : "Add Product"}
      >
        <form onSubmit={handleSave} className="space-y-3 pb-2">
          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
              Product Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Apex Matchday Jersey"
              className="w-full min-h-[44px] rounded-xl bg-slate-50 border border-slate-200 px-3 text-sm"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-slate-50 border border-slate-200 px-2 text-xs font-bold"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                Price (Rs)
              </label>
              <input
                type="number"
                min={1}
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-slate-50 border border-slate-200 px-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                Stock
              </label>
              <input
                type="number"
                min={0}
                required
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-slate-50 border border-slate-200 px-2.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
              Sizes (comma separated)
            </label>
            <input
              type="text"
              value={sizesInput}
              onChange={(e) => setSizesInput(e.target.value)}
              placeholder="S, M, L, XL"
              className="w-full min-h-[44px] rounded-xl bg-slate-50 border border-slate-200 px-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
              Image URL
            </label>
            <input
              type="text"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-slate-50 border border-slate-200 px-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl bg-slate-50 border border-slate-200 p-3 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[48px] rounded-2xl bg-[#c8102e] text-white text-sm font-extrabold disabled:opacity-50"
          >
            {saving ? "Saving..." : editing ? "Save Changes" : "Add Product"}
          </button>
        </form>
      </BottomSheet>
    </AppShell>
  );
}
