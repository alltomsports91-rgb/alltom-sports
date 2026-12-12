"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Calendar, Home, MessageCircle, Shield, ShoppingBag, Ticket } from "lucide-react";
import { useCartStore } from "@/hooks/useCartStore";

const TABS = [
  { href: "/wall", label: "Home", icon: Home },
  { href: "/schedule", label: "Schedule", icon: Calendar },
  { href: "/teams", label: "Teams", icon: Shield },
  { href: "/chats", label: "Chats", icon: MessageCircle },
  { href: "/store", label: "Tickets & Products", twoLine: ["Tickets &", "Products"], icon: Ticket },
];

export function TabBar() {
  const pathname = usePathname();
  const cartCount = useCartStore((s) =>
    s.items.reduce((sum, item) => sum + item.quantity, 0)
  );

  return (
    <nav
      aria-label="Primary navigation"
      className="sticky bottom-0 z-30 border-t border-slate-200 bg-white/95 px-1 pt-1.5 pb-safe backdrop-blur-lg"
    >
      <ul className="grid grid-cols-5 items-center">
        {TABS.map((tab) => {
          const isActive =
            pathname === tab.href ||
            pathname.startsWith(`${tab.href}/`) ||
            (tab.href === "/store" && pathname.startsWith("/ads"));
          const Icon = tab.icon;

          return (
            <li key={tab.href} className="flex justify-center">
              <Link
                href={tab.href}
                aria-current={isActive ? "page" : undefined}
                className={`relative flex min-h-[50px] w-full flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1 font-bold transition ${
                  isActive
                    ? "text-[#c8102e]"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                {tab.href === "/store" ? (
                  <span className="flex items-center gap-0.5">
                    <Ticket className={`h-4 w-4 ${isActive ? "text-[#c8102e]" : ""}`} />
                    <ShoppingBag className={`h-3.5 w-3.5 ${isActive ? "text-[#c8102e]" : ""}`} />
                  </span>
                ) : (
                  <Icon className={`h-5 w-5 ${isActive ? "text-[#c8102e]" : ""}`} />
                )}

                {tab.twoLine ? (
                  <span className="flex flex-col items-center text-[9.5px] leading-[1.05]">
                    <span>{tab.twoLine[0]}</span>
                    <span>{tab.twoLine[1]}</span>
                  </span>
                ) : (
                  <span className="truncate text-[10.5px]">{tab.label}</span>
                )}

                {tab.href === "/store" && cartCount > 0 && (
                  <span className="absolute right-2 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#c8102e] px-1 text-[10px] font-bold text-white">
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
