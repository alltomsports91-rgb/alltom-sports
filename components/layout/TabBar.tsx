"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Calendar, Home, MessageCircle, PlusCircle, ShoppingBag } from "lucide-react";
import { useCartStore } from "@/hooks/useCartStore";

const TABS = [
  { href: "/wall", label: "Home", icon: Home },
  { href: "/schedule", label: "Schedule", icon: Calendar },
  { href: "/create", label: "Create", icon: PlusCircle, accent: true },
  { href: "/chats", label: "Chats", icon: MessageCircle },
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
      className="sticky bottom-0 z-30 border-t border-slate-800/80 bg-[#070b14]/95 px-2 pt-1.5 pb-safe backdrop-blur-lg"
    >
      <ul className="grid grid-cols-5 items-center">
        {TABS.map((tab) => {
          const isActive =
            pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          const Icon = tab.icon;

          return (
            <li key={tab.href} className="flex justify-center">
              <Link
                href={tab.href}
                aria-current={isActive ? "page" : undefined}
                className={`relative flex min-h-[48px] min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-1 text-[11px] font-semibold transition ${
                  tab.accent
                    ? isActive
                      ? "text-emerald-300"
                      : "text-emerald-400 hover:text-emerald-300"
                    : isActive
                    ? "text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Icon
                  className={`h-5 w-5 ${
                    tab.accent
                      ? "h-6 w-6 text-emerald-400"
                      : isActive
                      ? "text-emerald-400"
                      : ""
                  }`}
                />
                <span>{tab.label}</span>
                {tab.href === "/store" && cartCount > 0 && (
                  <span className="absolute right-2.5 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-orange-500 px-1 text-[10px] font-bold text-slate-950">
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
