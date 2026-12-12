"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/utils";

interface AppContextValue {
  user: User | null;
  profile: Profile | null;
  unreadCount: number;
  loading: boolean;
  isWalletOpen: boolean;
  setWalletOpen: (open: boolean) => void;
  refreshProfile: () => Promise<void>;
  refreshUnread: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isWalletOpen, setWalletOpen] = useState(false);

  const supabase = createClient();

  const fetchProfileAndUnread = useCallback(
    async (uid: string) => {
      if (!isSupabaseConfigured()) return;
      const [{ data: prof }, { count }] = await Promise.all([
        supabase
          .from("profiles")
          .select("*, team:teams!profiles_team_id_fkey(*)")
          .eq("id", uid)
          .single(),
        supabase
          .from("notifications")
          .select("*", { count: "exact", head: true })
          .eq("user_id", uid)
          .eq("read", false),
      ]);
      if (prof) setProfile(prof as Profile);
      setUnreadCount(count ?? 0);
    },
    [supabase]
  );

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    await fetchProfileAndUnread(user.id);
  }, [fetchProfileAndUnread, user]);

  const refreshUnread = useCallback(async () => {
    if (!user || !isSupabaseConfigured()) return;
    const { count } = await supabase
      .from("notifications")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("read", false);
    setUnreadCount(count ?? 0);
  }, [supabase, user]);

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      const t = setTimeout(() => setLoading(false), 0);
      return () => clearTimeout(t);
    }

    let active = true;
    supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      setUser(data.user ?? null);
      if (data.user) {
        fetchProfileAndUnread(data.user.id).finally(() => {
          if (active) setLoading(false);
        });
      } else {
        setLoading(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      if (nextUser) {
        fetchProfileAndUnread(nextUser.id);
      } else {
        setProfile(null);
        setUnreadCount(0);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [fetchProfileAndUnread, supabase]);

  // Realtime notification dot listener
  useEffect(() => {
    if (!user || !isSupabaseConfigured()) return;
    const channel = supabase
      .channel(`notif-badge-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          refreshUnread();
          refreshProfile();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [refreshProfile, refreshUnread, supabase, user]);

  return (
    <AppContext.Provider
      value={{
        user,
        profile,
        unreadCount,
        loading,
        isWalletOpen,
        setWalletOpen,
        refreshProfile,
        refreshUnread,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
