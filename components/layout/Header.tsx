"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  Calendar,
  ClipboardCheck,
  LogOut,
  Megaphone,
  Menu,
  Package,
  PlusCircle,
  QrCode,
  Settings,
  ShoppingBag,
  Ticket,
  Wallet,
  X,
} from "lucide-react";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { PointsBadge } from "@/components/ui/PointsBadge";
import { Avatar } from "@/components/ui/Avatar";
import { HomeHeaderSearch } from "@/components/search/HomeHeaderSearch";
import { createClient } from "@/lib/supabase/client";
import {
  canAnnounce,
  canCreateMatch,
  canEditTeamData,
  canGenerateQR,
  canManageStore,
  canModerateAds,
  canScanQR,
  normalizeRole,
} from "@/lib/permissions";

export function Header({ showSearch = false }: { showSearch?: boolean }) {
  const router = useRouter();
  const { profile, unreadCount, setWalletOpen } = useApp();
  const { showToast } = useToast();
  const supabase = createClient();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pendingAdsCount, setPendingAdsCount] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const isOrganizer = canModerateAds(profile?.role);

  useEffect(() => {
    if (!isOrganizer) return;
    let active = true;
    const loadPending = async () => {
      const res = await supabase
        .from("ads")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending");
      if (active && !res.error) {
        setPendingAdsCount(res.count ?? 0);
      }
    };
    void loadPending();

    const ch = supabase
      .channel("header-pending-ads")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "ads" },
        () => {
          void loadPending();
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(ch);
    };
  }, [isOrganizer, supabase]);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (drawerOpen && !d.open) d.showModal();
    else if (!drawerOpen && d.open) d.close();
  }, [drawerOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if ("closedBy" in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
      pressedOutside = false;
    };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  const handleLogout = async () => {
    setDrawerOpen(false);
    await supabase.auth.signOut();
    showToast("Logged out", "info");
    router.push("/login");
    router.refresh();
  };

  return (
    <>
      <header className="sticky top-0 z-30 bg-[#c8102e] px-3 py-2 text-white shadow-md pt-safe">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              aria-expanded={drawerOpen}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white transition hover:bg-white/15"
            >
              <Menu className="h-5 w-5" />
            </button>

            <Link
              href="/wall"
              aria-label="Allt Om Sports Home"
              className="flex shrink-0 items-center rounded-2xl bg-[#f4f4f6] px-2.5 py-1 shadow-xs ring-1 ring-white/50 transition hover:brightness-105"
            >
              <img
                src="/images/allt-om-sports-wide.png"
                alt="Allt Om Sports"
                className="h-9 w-auto object-contain"
              />
            </Link>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            <PointsBadge
              points={profile?.points_balance ?? 0}
              onClick={() => setWalletOpen(true)}
            />

            {canScanQR(profile?.role) && (
              <Link
                href="/scan"
                aria-label="Scan QR Code"
                className="flex h-9 w-9 items-center justify-center rounded-full text-white transition hover:bg-white/15"
              >
                <QrCode className="h-5 w-5" />
              </Link>
            )}

            <Link
              href="/notifications"
              aria-label="Notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-full text-white transition hover:bg-white/15"
            >
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span
                  aria-label={`${unreadCount} unread notifications`}
                  className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-amber-300 ring-2 ring-[#c8102e]"
                />
              )}
            </Link>

            <Link
              href="/profile"
              aria-label="Own Profile"
              className="flex h-9 w-9 items-center justify-center rounded-full"
            >
              <Avatar
                src={profile?.avatar_url}
                name={profile?.name}
                size="sm"
                className="border-white/40"
              />
            </Link>
          </div>
        </div>

        {showSearch && <HomeHeaderSearch />}
      </header>

      {/* Utility Drawer: Orders, Settings, Wallet, Logout */}
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onClose={() => setDrawerOpen(false)}
        {...({ closedby: "any" } as Record<string, string>)}
        className="fixed inset-y-0 left-0 right-auto m-0 h-dvh w-72 max-w-[82vw] bg-white text-slate-900 shadow-2xl p-0 open:flex open:flex-col"
      >
        <div className="flex items-center justify-between bg-[#c8102e] px-4 py-4 text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar
              src={profile?.avatar_url}
              name={profile?.name}
              size="sm"
              className="border-white/40"
            />
            <div className="min-w-0">
              <h1 id={titleId} className="truncate text-sm font-black uppercase tracking-wide">
                {profile?.name || "Allt Om Sports Member"}
              </h1>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-white/80">
                {normalizeRole(profile?.role)} • {profile?.points_balance ?? 0} pts
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close menu"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white hover:bg-white/15"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex flex-1 flex-col justify-between p-3 overflow-y-auto">
          <div className="space-y-1 text-sm font-semibold">
            <Link
              href="/ads/new"
              onClick={() => setDrawerOpen(false)}
              className="flex min-h-[46px] items-center gap-3 rounded-xl px-3 text-slate-800 hover:bg-red-50 hover:text-[#c8102e]"
            >
              <PlusCircle className="h-4 w-4 shrink-0 text-[#c8102e]" />
              <span>Post an ad</span>
            </Link>

            <Link
              href="/tickets"
              onClick={() => setDrawerOpen(false)}
              className="flex min-h-[46px] items-center gap-3 rounded-xl px-3 text-slate-800 hover:bg-red-50 hover:text-[#c8102e]"
            >
              <Ticket className="h-4 w-4 shrink-0 text-[#c8102e]" />
              <span>My tickets</span>
            </Link>

            <Link
              href="/store/orders"
              onClick={() => setDrawerOpen(false)}
              className="flex min-h-[46px] items-center gap-3 rounded-xl px-3 text-slate-800 hover:bg-red-50 hover:text-[#c8102e]"
            >
              <Package className="h-4 w-4 shrink-0 text-[#c8102e]" />
              <span>Orders</span>
            </Link>

            <Link
              href="/profile"
              onClick={() => setDrawerOpen(false)}
              className="flex min-h-[46px] items-center gap-3 rounded-xl px-3 text-slate-800 hover:bg-red-50 hover:text-[#c8102e]"
            >
              <Settings className="h-4 w-4 shrink-0 text-[#c8102e]" />
              <span>Profile & Settings</span>
            </Link>

            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                setWalletOpen(true);
              }}
              className="flex min-h-[46px] w-full items-center gap-3 rounded-xl px-3 text-left text-slate-800 hover:bg-red-50 hover:text-[#c8102e]"
            >
              <Wallet className="h-4 w-4 shrink-0 text-[#c8102e]" />
              <span>Wallet & Coupons</span>
            </button>

            {(canGenerateQR(profile?.role) ||
              canManageStore(profile?.role) ||
              canModerateAds(profile?.role) ||
              canCreateMatch(profile?.role) ||
              canEditTeamData(profile?.role) ||
              canAnnounce(profile?.role)) && (
              <div className="pt-3 mt-2 border-t border-slate-100 space-y-1">
                <p className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  Manage
                </p>

                {canModerateAds(profile?.role) && (
                  <Link
                    href="/admin/ads"
                    onClick={() => setDrawerOpen(false)}
                    className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 text-amber-900 hover:bg-amber-100"
                  >
                    <span className="flex items-center gap-3">
                      <ClipboardCheck className="h-4 w-4 shrink-0 text-amber-700" />
                      <span>Review ads</span>
                    </span>
                    {pendingAdsCount > 0 && (
                      <span className="rounded-full bg-[#c8102e] px-2 py-0.5 text-[10px] font-extrabold text-white tabular-nums">
                        {pendingAdsCount}
                      </span>
                    )}
                  </Link>
                )}

                {canGenerateQR(profile?.role) && (
                  <Link
                    href="/admin/qr"
                    onClick={() => setDrawerOpen(false)}
                    className="flex min-h-[44px] items-center gap-3 rounded-xl bg-purple-50 px-3 text-purple-800"
                  >
                    <QrCode className="h-4 w-4 shrink-0" />
                    <span>Generate QR</span>
                  </Link>
                )}

                {canManageStore(profile?.role) && (
                  <>
                    <Link
                      href="/store/manage"
                      onClick={() => setDrawerOpen(false)}
                      className="flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-slate-800 hover:bg-purple-50 hover:text-purple-800"
                    >
                      <ShoppingBag className="h-4 w-4 shrink-0 text-purple-600" />
                      <span>Manage Products</span>
                    </Link>
                    <Link
                      href="/store/orders?all=1"
                      onClick={() => setDrawerOpen(false)}
                      className="flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-slate-800 hover:bg-purple-50 hover:text-purple-800"
                    >
                      <Package className="h-4 w-4 shrink-0 text-purple-600" />
                      <span>All Club Orders</span>
                    </Link>
                  </>
                )}

                {(canCreateMatch(profile?.role) || canEditTeamData(profile?.role)) && (
                  <Link
                    href="/schedule"
                    onClick={() => setDrawerOpen(false)}
                    className="flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-slate-800 hover:bg-red-50 hover:text-[#c8102e]"
                  >
                    <Calendar className="h-4 w-4 shrink-0 text-[#c8102e]" />
                    <span>
                      {canCreateMatch(profile?.role)
                        ? "Fixtures & Availability"
                        : "Squad Availability & Stats"}
                    </span>
                  </Link>
                )}

                {canAnnounce(profile?.role) && (
                  <Link
                    href="/create"
                    onClick={() => setDrawerOpen(false)}
                    className="flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-slate-800 hover:bg-red-50 hover:text-[#c8102e]"
                  >
                    <Megaphone className="h-4 w-4 shrink-0 text-[#c8102e]" />
                    <span>Official Announcement</span>
                  </Link>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="flex min-h-[46px] w-full items-center gap-3 rounded-xl border border-slate-200 px-3 text-left text-sm font-bold text-rose-600 hover:bg-rose-50"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Log Out</span>
          </button>
        </nav>
      </dialog>
    </>
  );
}
