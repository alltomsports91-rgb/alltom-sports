"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { WalletHub } from "@/components/wallet/WalletHub";

export default function WalletPage() {
  return (
    <AppShell>
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <Link
            href="/wall"
            aria-label="Back to Home"
            className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 shadow-xs"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="text-xl font-black uppercase tracking-tight text-slate-900">
              FanZone Wallet
            </h1>
            <p className="text-xs text-slate-500">
              Points, money balance (₹) &amp; coupons
            </p>
          </div>
        </div>

        <WalletHub />
      </div>
    </AppShell>
  );
}
