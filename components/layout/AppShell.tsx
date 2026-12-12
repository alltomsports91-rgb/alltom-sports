"use client";

import React, { Suspense } from "react";
import { Header } from "./Header";
import { TabBar } from "./TabBar";
import { WalletSheet } from "@/components/WalletSheet";

interface AppShellProps {
  children: React.ReactNode;
  hideHeader?: boolean;
  hideTabBar?: boolean;
  noPadding?: boolean;
}

export function AppShell({
  children,
  hideHeader = false,
  hideTabBar = false,
  noPadding = false,
}: AppShellProps) {
  return (
    <div className="min-h-dvh w-full bg-[#04070e] flex justify-center">
      <div className="relative flex min-h-dvh w-full max-w-[430px] flex-col bg-[#070b14] shadow-2xl shadow-black/80 md:border-x md:border-slate-800/70">
        {!hideHeader && <Header />}
        <main className={`flex-1 ${noPadding ? "" : "px-3.5 py-4"}`}>
          {children}
        </main>
        {!hideTabBar && (
          <Suspense fallback={<div className="h-16 border-t border-slate-800/80 bg-[#070b14]" />}>
            <TabBar />
          </Suspense>
        )}
        <WalletSheet />
      </div>
    </div>
  );
}
