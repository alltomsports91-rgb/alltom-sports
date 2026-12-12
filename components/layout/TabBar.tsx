"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Calendar, Home, MessageCircle, ShoppingBag } from "lucide-react";
import { useCartStore } from "@/hooks/useCartStore";

const TABS = [
  { href: "/wall", label: "Home", icon: Home },
  { href: "/schedule", label: "Schedule", icon: Calendar },
  { href: "/chats", label: "Chat", icon: MessageCircle },
  { href: "/store", label: "Store", icon: ShoppingBag },
];

export function TabBar() {
  const pathname = usePathname();
  const cartCount = useCartStore((s) =>
    s.items.reduce((sum, item) => sum + item.quantity, 0)
  );

  return (
    <nav
      aria-label="Primary navigation"
      className="sticky bottom-0 z-30 border-t border-slate-200 bg-white/95 px-2 pt-1.5 pb-safe backdrop-blur-lg"
    >
      <ul className="grid grid-cols-4 items-center">
        {TABS.map((tab) => {
          const isActive =
            pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          const Icon = tab.icon;

          return (
            <li key={tab.href} className="flex justify-center">
              <Link
                href={tab.href}
                aria-current={isActive ? "page" : undefined}
                className={`relative flex min-h-[48px] min-w-[64px] flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-1 text-[11px] font-bold transition ${
                  isActive
                    ? "text-[#c8102e]"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <Icon className={`h-5 w-5 ${isActive ? "text-[#c8102e]" : ""}`} />
                <span>{tab.label}</span>
                {tab.href === "/store" && cartCount > 0 && (
                  <span className="absolute right-3 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#c8102e] px-1 text-[10px] font-bold text-white">
                    {cartCount}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
