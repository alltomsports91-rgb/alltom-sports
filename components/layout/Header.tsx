"use client";

import React from "react";
import Link from "next/link";
import { Bell, QrCode, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/AuthProvider";
import { PointsBadge } from "@/components/ui/PointsBadge";
import { Avatar } from "@/components/ui/Avatar";
import { isAdminRole } from "@/lib/utils";

export function Header() {
  const { profile, unreadCount, setWalletOpen } = useApp();

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#070b14]/90 px-3.5 py-2 backdrop-blur-lg pt-safe">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/wall"
          className="flex min-h-[44px] items-center gap-2 rounded-xl pr-2"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-lime-500 text-sm font-black text-slate-950 shadow-md shadow-emerald-500/20">
            FZ
          </div>
          <span className="text-base font-extrabold tracking-tight text-white">
            Fan<span className="text-emerald-400">Zone</span>
          </span>
        </Link>

        <div className="flex items-center gap-1.5">
          <PointsBadge
            points={profile?.points_balance ?? 0}
            onClick={() => setWalletOpen(true)}
          />

          {isAdminRole(profile?.role) && (
            <Link
              href="/admin/qr"
              aria-label="Admin QR Generator"
              title="Admin QR Generator"
              className="flex h-11 w-11 items-center justify-center rounded-full text-orange-400 transition hover:bg-slate-800"
            >
              <ShieldCheck className="h-5 w-5" />
            </Link>
          )}

          <Link
            href="/scan"
            aria-label="Scan QR Code"
            className="flex h-11 w-11 items-center justify-center rounded-full text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            <QrCode className="h-5 w-5" />
          </Link>

          <Link
            href="/notifications"
            aria-label="Notifications"
            className="relative flex h-11 w-11 items-center justify-center rounded-full text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <span
                aria-label={`${unreadCount} unread notifications`}
                className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-orange-500 ring-2 ring-[#070b14]"
              />
            )}
          </Link>

          <Link
            href="/profile"
            aria-label="Own Profile"
            className="flex h-11 w-11 items-center justify-center rounded-full"
          >
            <Avatar src={profile?.avatar_url} name={profile?.name} size="sm" />
          </Link>
        </div>
      </div>
    </header>
  );
}
