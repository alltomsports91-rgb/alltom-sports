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
  showSearch?: boolean;
}

export function AppShell({
  children,
  hideHeader = false,
  hideTabBar = false,
  noPadding = false,
  showSearch = false,
}: AppShellProps) {
  return (
    <div className="min-h-dvh w-full bg-[#e5e7eb] flex justify-center">
      <div className="relative flex min-h-dvh w-full max-w-[430px] flex-col bg-[#f5f6f8] shadow-xl md:border-x md:border-slate-200">
        {!hideHeader && <Header showSearch={showSearch} />}
        <main className={`flex-1 ${noPadding ? "" : "px-3.5 py-4"}`}>
          {children}
        </main>
        {!hideTabBar && (
          <Suspense
            fallback={<div className="h-16 border-t border-slate-200 bg-white" />}
          >
            <TabBar />
          </Suspense>
        )}
        <WalletSheet />
      </div>
    </div>
  );
}
