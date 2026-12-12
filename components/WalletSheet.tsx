"use client";

import React from "react";
import Link from "next/link";
import { Maximize2 } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { useApp } from "@/components/AuthProvider";
import { WalletHub } from "@/components/wallet/WalletHub";

export function WalletSheet() {
  const { isWalletOpen, setWalletOpen } = useApp();

  return (
    <BottomSheet
      open={isWalletOpen}
      onClose={() => setWalletOpen(false)}
      title="FanZone Wallet"
    >
      {isWalletOpen && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <Link
              href="/wallet"
              onClick={() => setWalletOpen(false)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#c8102e] hover:underline"
            >
              <Maximize2 className="h-3 w-3" />
              Open full Wallet
            </Link>
          </div>
          <WalletHub compact />
        </div>
      )}
    </BottomSheet>
  );
}
