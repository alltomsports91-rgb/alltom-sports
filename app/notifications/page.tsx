"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { EmptyState } from "@/components/ui/EmptyState";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import type { NotificationItem } from "@/lib/types";
import { formatTimeAgo, isSupabaseConfigured } from "@/lib/utils";

export default function NotificationsPage() {
  const router = useRouter();
  const { user, refreshUnread } = useApp();
  const { showToast } = useToast();
  const supabase = createClient();

  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    if (!user || !isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("notifications")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(40);
      if (error) {
        showToast(error.message, "error");
        return;
      }
      setItems((data as NotificationItem[]) || []);
    } finally {
      setLoading(false);
    }
  }, [showToast, supabase, user]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadNotifications();
    }, 0);
    return () => clearTimeout(t);
  }, [loadNotifications]);

  const handleTap = async (item: NotificationItem) => {
    if (!item.read) {
      setItems((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, read: true } : n))
      );
      await supabase.from("notifications").update({ read: true }).eq("id", item.id);
      await refreshUnread();
    }
    if (item.link) {
      router.push(item.link);
    }
  };

  const markAllRead = async () => {
    if (!user) return;
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    await supabase
      .from("notifications")
      .update({ read: true })
      .eq("user_id", user.id)
      .eq("read", false);
    await refreshUnread();
    showToast("All notifications marked read", "success");
  };

  const hasUnread = items.some((n) => !n.read);

  return (
    <AppShell>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-black uppercase tracking-tight text-slate-900">
              Notifications
            </h1>
            <p className="text-xs text-slate-500">
              Announcements, matches, follows & points alerts
            </p>
          </div>
          {hasUnread && (
            <button
              type="button"
              onClick={markAllRead}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#c8102e] hover:bg-slate-50"
            >
              <CheckCheck className="h-4 w-4" />
              Mark read
            </button>
          )}
        </div>

        {loading ? (
          <CardListSkeleton count={4} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Bell className="h-6 w-6" />}
            title="All caught up"
            description="Notifications for likes, comments, follows, points, and matches appear here."
          />
        ) : (
          <div className="space-y-2.5">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleTap(item)}
                className={`flex w-full items-start gap-3 rounded-2xl border p-4 text-left shadow-xs transition ${
                  item.read
                    ? "border-slate-200 bg-white text-slate-600"
                    : "border-red-200 bg-red-50/70 text-slate-900"
                }`}
              >
                <span
                  className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                    item.read ? "bg-slate-300" : "bg-[#c8102e]"
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold leading-snug">{item.text}</p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {formatTimeAgo(item.created_at)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
