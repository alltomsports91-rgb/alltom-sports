"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Calendar,
  MapPin,
  Megaphone,
  Minus,
  Package,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Tag,
  Ticket,
  Trophy,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ProductCard } from "@/components/store/ProductCard";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { RoleBadge } from "@/components/ui/RoleBadge";
import { Skeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/AuthProvider";
import { useCartStore } from "@/hooks/useCartStore";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import { AD_CATEGORIES } from "@/lib/ads";
import { canManageStore, canModerateAds } from "@/lib/permissions";
import { ALL_SPORTS } from "@/lib/sports";
import type { AdItem, Product } from "@/lib/types";
import { formatCurrency, formatINR, isSupabaseConfigured } from "@/lib/utils";

const TICKET_CATEGORIES = ["All", "Match Tickets", "Cup Passes"];
const PRODUCT_CATEGORIES = ["All", "Jerseys", "Caps", "Accessories"];

function isTicketCategory(category: string) {
  return category === "Match Tickets" || category === "Cup Passes";
}

function TicketsAndProductsContent() {
  const searchParams = useSearchParams();
  const tabParam = searchParams?.get("tab");
  const initialTab: "tickets" | "products" | "ads" =
    tabParam === "ads" || tabParam === "offers"
      ? "ads"
      : tabParam === "products"
        ? "products"
        : "tickets";

  const { profile } = useApp();
  const supabase = createClient();
  const { showToast } = useToast();
  const addItem = useCartStore((s) => s.addItem);
  const cartCount = useCartStore((s) =>
    s.items.reduce((sum, item) => sum + item.quantity, 0)
  );

  const [mainTab, setMainTab] = useState<"tickets" | "products" | "ads">(initialTab);

  // Products state
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Product | null>(null);
  const [selectedSize, setSelectedSize] = useState("M");
  const [qty, setQty] = useState(1);

  // Tickets & Offers (Ads) state
  const [ads, setAds] = useState<AdItem[]>([]);
  const [adsLoading, setAdsLoading] = useState(false);
  const [adsError, setAdsError] = useState<string | null>(null);
  const [adSearch, setAdSearch] = useState("");
  const [adPrice, setAdPrice] = useState<"all" | "free" | "paid">("all");
  const [adWhen, setAdWhen] = useState<"all" | "today" | "weekend">("all");
  const [adCategory, setAdCategory] = useState("All");
  const [adSport, setAdSport] = useState("All");
  const [adSort, setAdSort] = useState<"soonest" | "newest">("soonest");
  const [adsHasMore, setAdsHasMore] = useState(false);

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

  const loadAds = useCallback(
    async (offset = 0, append = false) => {
      if (!isSupabaseConfigured()) return;
      setAdsLoading(true);
      setAdsError(null);
      try {
        const params = new URLSearchParams({
          q: adSearch,
          price: adPrice,
          when: adWhen,
          category: adCategory,
          sport: adSport,
          sort: adSort,
          offset: String(offset),
          limit: "12",
        });
        const res = await fetch(`/api/ads?${params.toString()}`, { cache: "no-store" });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.ok) {
          setAdsError(json?.error || "Could not load offers.");
          return;
        }
        const rows = (json.ads as AdItem[]) || [];
        setAds((prev) => (append ? [...prev, ...rows] : rows));
        setAdsHasMore(Boolean(json.hasMore));
      } catch {
        setAdsError("Network error loading offers.");
      } finally {
        setAdsLoading(false);
      }
    },
    [adCategory, adPrice, adSearch, adSort, adSport, adWhen]
  );

  useEffect(() => {
    const t = setTimeout(() => {
      void loadProducts();
    }, 0);
    return () => clearTimeout(t);
  }, [loadProducts]);

  useEffect(() => {
    if (mainTab !== "ads") return;
    const t = setTimeout(() => {
      void loadAds(0, false);
    }, 150);
    return () => clearTimeout(t);
  }, [loadAds, mainTab]);

  const openDetail = (product: Product) => {
    setSelected(product);
    setSelectedSize(product.sizes?.[0] || "One Size");
    setQty(1);
  };

  const handleAddToCart = () => {
    if (!selected) return;
    if (selected.stock <= 0) {
      showToast("Sold out — no stock left.", "error");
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
        p.category.toLowerCase().includes(search.toLowerCase()) ||
        (p.description || "").toLowerCase().includes(search.toLowerCase());
      return matchesCat && matchesSearch;
    });
  }, [category, products, search]);

  const ticketItems = useMemo(
    () => filtered.filter((p) => isTicketCategory(p.category)),
    [filtered]
  );
  const merchItems = useMemo(
    () => filtered.filter((p) => !isTicketCategory(p.category)),
    [filtered]
  );

  const offersList = useMemo(() => ads.filter((a) => a.kind === "offer"), [ads]);
  const infoList = useMemo(() => ads.filter((a) => a.kind === "info"), [ads]);

  const renderTicketCard = (ticket: Product) => {
    const isCup = ticket.category === "Cup Passes";
    const thumb = ticket.images?.[0] || "/images/post-tifo.jpg";
    return (
      <div
        key={ticket.id}
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition hover:border-[#c8102e]"
      >
        <div className="flex gap-3 p-3">
          <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-slate-100">
            <img
              src={thumb}
              alt={ticket.name}
              loading="lazy"
              className="h-full w-full object-cover"
            />
            <span
              className={`absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-extrabold text-white shadow-xs ${
                isCup ? "bg-amber-600" : "bg-[#c8102e]"
              }`}
            >
              {isCup ? <Trophy className="h-2.5 w-2.5" /> : <Ticket className="h-2.5 w-2.5" />}
              {isCup ? "CUP" : "MATCH"}
            </span>
          </div>

          <div className="flex min-w-0 flex-1 flex-col justify-between">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                {ticket.category}
              </p>
              <h3 className="line-clamp-2 text-sm font-black leading-snug text-slate-900">
                {ticket.name}
              </h3>
              {ticket.description && (
                <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">
                  {ticket.description}
                </p>
              )}
            </div>

            <div className="mt-2 flex items-center justify-between gap-2">
              <div>
                <span className="text-base font-black text-[#c8102e] tabular-nums">
                  {formatCurrency(ticket.price)}
                </span>
                <p className="text-[10px] font-semibold text-slate-500">
                  {ticket.stock > 0 ? `${ticket.stock} passes left` : "Sold out"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openDetail(ticket)}
                disabled={ticket.stock <= 0}
                className="min-h-[40px] rounded-xl bg-[#c8102e] px-3.5 text-xs font-extrabold text-white hover:bg-[#a50d26] disabled:bg-slate-200 disabled:text-slate-400"
              >
                {ticket.stock > 0 ? "Buy Ticket" : "Sold Out"}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-black uppercase tracking-tight text-slate-900">
              Tickets &amp; Products
            </h1>
            <p className="text-xs text-slate-500">
              Match passes, club gear &amp; community ads
            </p>
          </div>
          <div className="flex items-center gap-2">
            {canManageStore(profile?.role) && (
              <Link
                href="/store/manage"
                aria-label="Manage Products"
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

        {/* 3-Tab Segmented Control: Tickets | Products | Ads */}
        <div className="grid grid-cols-3 gap-1 rounded-2xl border border-slate-200 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => {
              setMainTab("tickets");
              setCategory("All");
            }}
            className={`min-h-[42px] rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-1.5 ${
              mainTab === "tickets" ? "bg-[#c8102e] text-white" : "text-slate-600"
            }`}
          >
            <Ticket className="h-3.5 w-3.5" />
            Tickets
          </button>
          <button
            type="button"
            onClick={() => {
              setMainTab("products");
              setCategory("All");
            }}
            className={`min-h-[42px] rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-1.5 ${
              mainTab === "products" ? "bg-[#c8102e] text-white" : "text-slate-600"
            }`}
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            Products
          </button>
          <button
            type="button"
            onClick={() => setMainTab("ads")}
            className={`min-h-[42px] rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-1.5 ${
              mainTab === "ads" ? "bg-[#c8102e] text-white" : "text-slate-600"
            }`}
          >
            <Megaphone className="h-3.5 w-3.5" />
            Ads
          </button>
        </div>

        {mainTab === "tickets" ? (
          <>
            <Link
              href="/tickets"
              className="flex min-h-[44px] items-center justify-between rounded-2xl border border-red-200 bg-red-50/70 px-4 text-xs font-extrabold text-[#c8102e]"
            >
              <span className="flex items-center gap-2">
                <Ticket className="h-4 w-4" />
                View My Booked QR Tickets
              </span>
              <span>Open →</span>
            </Link>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search match tickets & cup passes..."
                aria-label="Search Tickets"
                className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#c8102e] focus:outline-none"
              />
            </div>

            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
              {TICKET_CATEGORIES.map((cat) => (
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
              <div className="space-y-3">
                <Skeleton className="h-28 w-full rounded-2xl" />
                <Skeleton className="h-28 w-full rounded-2xl" />
              </div>
            ) : errorMsg ? (
              <EmptyState
                icon={<Ticket className="h-6 w-6 text-[#c8102e]" />}
                title="Could not load tickets"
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
            ) : ticketItems.length === 0 ? (
              <EmptyState
                icon={<Ticket className="h-6 w-6" />}
                title="No matching tickets"
                description="Try another search query or check Community Ads for bookable sessions."
              />
            ) : (
              <section className="space-y-2.5">
                {ticketItems.map((ticket) => renderTicketCard(ticket))}
              </section>
            )}
          </>
        ) : mainTab === "products" ? (
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search jerseys, caps, accessories..."
                aria-label="Search Products"
                className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#c8102e] focus:outline-none"
              />
            </div>

            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
              {PRODUCT_CATEGORIES.map((cat) => (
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
                <Skeleton className="h-48 w-full rounded-2xl" />
                <Skeleton className="h-48 w-full rounded-2xl" />
              </div>
            ) : errorMsg ? (
              <EmptyState
                icon={<ShoppingBag className="h-6 w-6 text-[#c8102e]" />}
                title="Could not load products"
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
            ) : merchItems.length === 0 ? (
              <EmptyState
                icon={<ShoppingBag className="h-6 w-6" />}
                title="No matching products"
                description="Try a different category or search query."
              />
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {merchItems.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onSelect={openDetail}
                  />
                ))}
              </div>
            )}
          </>
        ) : (
          /* Dedicated Ads Section */
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
              <Link
                href="/ads/new"
                className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#c8102e] px-3 text-xs font-extrabold text-white shadow-xs"
              >
                <Plus className="h-4 w-4" />
                Post an Ad
              </Link>
              {canModerateAds(profile?.role) && (
                <Link
                  href="/admin/ads"
                  className="flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-purple-200 bg-purple-50 px-3 text-xs font-extrabold text-purple-700"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Review
                </Link>
              )}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={adSearch}
                  onChange={(e) => setAdSearch(e.target.value)}
                  placeholder="Search open gyms, clinics, camps..."
                  aria-label="Search offers"
                  className="w-full min-h-[42px] rounded-2xl border border-slate-200 bg-white pl-10 pr-3 text-xs text-slate-900 focus:border-[#c8102e] focus:outline-none"
                />
              </div>
              <select
                value={adSort}
                onChange={(e) => setAdSort(e.target.value as "soonest" | "newest")}
                aria-label="Sort offers"
                className="min-h-[42px] rounded-2xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700"
              >
                <option value="soonest">Soonest</option>
                <option value="newest">Newest</option>
              </select>
            </div>

            {/* Quick Filter Chips */}
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {[
                {
                  label: "All",
                  active: adPrice === "all" && adWhen === "all",
                  onClick: () => {
                    setAdPrice("all");
                    setAdWhen("all");
                  },
                },
                {
                  label: "Free",
                  active: adPrice === "free",
                  onClick: () => setAdPrice(adPrice === "free" ? "all" : "free"),
                },
                {
                  label: "Paid",
                  active: adPrice === "paid",
                  onClick: () => setAdPrice(adPrice === "paid" ? "all" : "paid"),
                },
                {
                  label: "Today",
                  active: adWhen === "today",
                  onClick: () => setAdWhen(adWhen === "today" ? "all" : "today"),
                },
                {
                  label: "This weekend",
                  active: adWhen === "weekend",
                  onClick: () => setAdWhen(adWhen === "weekend" ? "all" : "weekend"),
                },
              ].map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={chip.onClick}
                  className={`min-h-[36px] shrink-0 rounded-full border px-3.5 text-xs font-bold transition ${
                    chip.active
                      ? "border-[#c8102e] bg-[#c8102e] text-white"
                      : "border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={adCategory}
                onChange={(e) => setAdCategory(e.target.value)}
                aria-label="Category filter"
                className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700"
              >
                <option value="All">All categories</option>
                {AD_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={adSport}
                onChange={(e) => setAdSport(e.target.value)}
                aria-label="Sport filter"
                className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700"
              >
                <option value="All">All sports</option>
                {ALL_SPORTS.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            {adsLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-44 w-full rounded-2xl" />
                <Skeleton className="h-44 w-full rounded-2xl" />
              </div>
            ) : adsError ? (
              <EmptyState
                title="Could not load offers"
                description={adsError}
                action={
                  <button
                    type="button"
                    onClick={() => void loadAds(0, false)}
                    className="min-h-[44px] rounded-2xl bg-[#c8102e] px-5 text-xs font-bold text-white"
                  >
                    Retry
                  </button>
                }
              />
            ) : ads.length === 0 ? (
              <EmptyState
                icon={<Tag className="h-6 w-6" />}
                title="No offers right now."
                description="Be the first to post one for the FanZone community."
                action={
                  <Link
                    href="/ads/new"
                    className="inline-flex min-h-[44px] items-center rounded-2xl bg-[#c8102e] px-5 text-xs font-extrabold text-white"
                  >
                    Post an ad
                  </Link>
                }
              />
            ) : (
              <div className="space-y-5">
                {offersList.length > 0 && (
                  <section className="space-y-3">
                    {offersList.map((ad) => {
                      const nextSlot = ad.slots?.[0];
                      const seatsLeft = (ad.slots || []).reduce(
                        (s, slot) => s + Math.max(0, slot.seats_total - slot.seats_booked),
                        0
                      );
                      return (
                        <Link
                          key={ad.id}
                          href={`/ads/${ad.id}`}
                          className="block overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition hover:border-[#c8102e]"
                        >
                          {ad.cover_url && (
                            <div className="relative h-40 w-full bg-slate-100">
                              <img
                                src={ad.cover_url}
                                alt={ad.title}
                                className="h-full w-full object-cover"
                              />
                              <span
                                className={`absolute left-3 top-3 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white ${
                                  Number(ad.price_per_seat) === 0
                                    ? "bg-emerald-600"
                                    : "bg-[#c8102e]"
                                }`}
                              >
                                {Number(ad.price_per_seat) === 0
                                  ? "FREE"
                                  : formatINR(Number(ad.price_per_seat))}
                              </span>
                            </div>
                          )}
                          <div className="p-3.5 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                                {ad.category}
                              </span>
                              <div className="flex items-center gap-1">
                                <span className="text-[11px] font-semibold text-slate-500">
                                  {ad.poster_name}
                                </span>
                                {ad.poster?.role && <RoleBadge role={ad.poster.role} />}
                              </div>
                            </div>
                            <h3 className="text-sm font-black text-slate-900">{ad.title}</h3>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                              {nextSlot && (
                                <span className="inline-flex items-center gap-1 font-semibold">
                                  <Calendar className="h-3.5 w-3.5 text-[#c8102e]" />
                                  {new Date(nextSlot.starts_at).toLocaleDateString("en-US", {
                                    weekday: "short",
                                    day: "numeric",
                                    month: "short",
                                    hour: "numeric",
                                    minute: "2-digit",
                                  })}
                                </span>
                              )}
                              <span className="font-bold text-emerald-700">
                                {seatsLeft} seats left
                              </span>
                            </div>
                            <p className="flex items-center gap-1 text-[11px] text-slate-500">
                              <MapPin className="h-3 w-3 shrink-0" />
                              {ad.venue}, {ad.city}
                            </p>
                          </div>
                        </Link>
                      );
                    })}
                  </section>
                )}

                {infoList.length > 0 && (
                  <section className="space-y-2.5">
                    <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      Announcements ({infoList.length})
                    </h2>
                    <div className="space-y-2">
                      {infoList.map((ad) => (
                        <Link
                          key={ad.id}
                          href={`/ads/${ad.id}`}
                          className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs hover:border-[#c8102e]"
                        >
                          {ad.cover_url && (
                            <img
                              src={ad.cover_url}
                              alt={ad.title}
                              className="h-16 w-16 shrink-0 rounded-xl object-cover bg-slate-100"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <span className="text-[10px] font-bold uppercase text-slate-400">
                              {ad.category} • Ad
                            </span>
                            <h3 className="truncate text-sm font-bold text-slate-900">
                              {ad.title}
                            </h3>
                            <p className="truncate text-[11px] text-slate-500">
                              {ad.venue}, {ad.city}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </section>
                )}

                {adsHasMore && (
                  <button
                    type="button"
                    onClick={() => void loadAds(ads.length, true)}
                    className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
                  >
                    Load more offers
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <BottomSheet
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.name || "Item Details"}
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
                    className="h-52 w-full shrink-0 rounded-2xl object-cover bg-slate-100"
                  />
                )
              )}
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xl font-black text-[#c8102e] tabular-nums">
                {formatCurrency(selected.price)}
              </span>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                {selected.stock > 0
                  ? `${selected.stock} ${isTicketCategory(selected.category) ? "passes left" : "in stock"}`
                  : "Sold out"}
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
                  {isTicketCategory(selected.category) ? "Stand / Pass Tier" : "Size"}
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
                {isTicketCategory(selected.category) ? "Add Ticket" : "Add to cart"} •{" "}
                {formatCurrency(selected.price * qty)}
              </button>
            </div>
          </div>
        )}
      </BottomSheet>
    </>
  );
}

export default function TicketsAndProductsPage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="space-y-3">
            <Skeleton className="h-12 w-full rounded-2xl" />
            <Skeleton className="h-44 w-full rounded-2xl" />
          </div>
        }
      >
        <TicketsAndProductsContent />
      </Suspense>
    </AppShell>
  );
}
