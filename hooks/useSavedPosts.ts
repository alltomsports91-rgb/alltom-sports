"use client";

import { useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import type { Post } from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/utils";

function readLocalSavedIds(userId: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(`fanzone_saved_${userId}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function writeLocalSavedIds(userId: string, ids: string[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`fanzone_saved_${userId}`, JSON.stringify(ids));
  } catch {
    // Ignore storage quota errors
  }
}

export function useSavedPosts() {
  const { user } = useApp();
  const { showToast } = useToast();
  const supabase = createClient();

  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [savedPosts, setSavedPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);

  const loadSaved = useCallback(async () => {
    if (!user || !isSupabaseConfigured()) {
      setSavedIds(new Set());
      setSavedPosts([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/posts/saved", { cache: "no-store" });
      const json = await res.json().catch(() => null);

      if (res.ok && json?.ok && !json.migration_pending) {
        const ids: string[] = Array.isArray(json.postIds) ? json.postIds : [];
        setSavedIds(new Set(ids));
        setSavedPosts((json.posts as Post[]) || []);
        writeLocalSavedIds(user.id, ids);
        return;
      }

      // Fallback when saved_posts migration hasn't been run yet in Supabase SQL Editor
      const localIds = readLocalSavedIds(user.id);
      setSavedIds(new Set(localIds));
      if (localIds.length > 0) {
        const { data: fallbackRows } = await supabase
          .from("posts")
          .select("*, author:profiles!posts_author_id_fkey(*)")
          .in("id", localIds);
        const byId = new Map<string, Post>();
        for (const p of (fallbackRows as Post[]) || []) {
          byId.set(p.id, { ...p, viewer_has_saved: true });
        }
        setSavedPosts(
          localIds.map((id) => byId.get(id)).filter((p): p is Post => Boolean(p))
        );
      } else {
        setSavedPosts([]);
      }
    } finally {
      setLoading(false);
    }
  }, [supabase, user]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadSaved();
    }, 0);
    return () => clearTimeout(t);
  }, [loadSaved]);

  const toggleSave = useCallback(
    async (post: Post) => {
      if (!user) return;
      const currentlySaved = savedIds.has(post.id);

      // Optimistic update
      const nextSet = new Set(savedIds);
      if (currentlySaved) nextSet.delete(post.id);
      else nextSet.add(post.id);
      setSavedIds(nextSet);

      if (currentlySaved) {
        setSavedPosts((prev) => prev.filter((p) => p.id !== post.id));
      } else {
        setSavedPosts((prev) => [
          { ...post, viewer_has_saved: true },
          ...prev.filter((p) => p.id !== post.id),
        ]);
      }

      const orderedIds = Array.from(nextSet);
      writeLocalSavedIds(user.id, orderedIds);

      try {
        const res = await fetch(
          currentlySaved
            ? `/api/posts/saved?post_id=${encodeURIComponent(post.id)}`
            : "/api/posts/saved",
          {
            method: currentlySaved ? "DELETE" : "POST",
            headers: { "Content-Type": "application/json" },
            body: currentlySaved ? undefined : JSON.stringify({ post_id: post.id }),
          }
        );
        const json = await res.json().catch(() => null);

        if (json?.migration_pending) {
          showToast(
            currentlySaved ? "Removed from saved" : "Saved to your collection",
            "success"
          );
          return;
        }

        if (!res.ok || !json?.ok) {
          // Rollback
          setSavedIds(savedIds);
          writeLocalSavedIds(user.id, Array.from(savedIds));
          showToast(json?.error || "Could not update saved state", "error");
          return;
        }

        showToast(
          currentlySaved ? "Removed from saved" : "Saved to your collection",
          "success"
        );
      } catch {
        setSavedIds(savedIds);
        writeLocalSavedIds(user.id, Array.from(savedIds));
        showToast("Network error updating saved item", "error");
      }
    },
    [savedIds, showToast, user]
  );

  return {
    savedIds,
    savedPosts,
    loading,
    reloadSaved: loadSaved,
    toggleSave,
  };
}
