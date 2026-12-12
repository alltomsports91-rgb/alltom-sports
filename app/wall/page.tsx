"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Flame, Plus, RefreshCw } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PostCard } from "@/components/wall/PostCard";
import { ReelsFeed } from "@/components/wall/ReelsFeed";
import { CommentsSheet } from "@/components/wall/CommentsSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { PostSkeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import type { Post } from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/utils";

const PAGE_SIZE = 10;

export default function WallPage() {
  const { user } = useApp();
  const { showToast } = useToast();
  const supabase = createClient();

  const [tab, setTab] = useState<"posts" | "reels">("posts");
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [commentPostId, setCommentPostId] = useState<string | null>(null);

  const fetchPosts = useCallback(
    async (offset = 0, append = false) => {
      if (!isSupabaseConfigured()) {
        setLoading(false);
        return;
      }
      if (!append) setLoading(true);
      else setLoadingMore(true);
      setErrorMsg(null);

      try {
        const { data: rawPosts, error } = await supabase
          .from("posts")
          .select(
            "*, author:profiles(*), likes(user_id), comments(id)"
          )
          .eq("is_reel", false)
          .order("is_pinned", { ascending: false })
          .order("created_at", { ascending: false })
          .range(offset, offset + PAGE_SIZE - 1);

        if (error) {
          setErrorMsg(error.message);
          return;
        }

        const formatted: Post[] = (rawPosts || []).map((row) => {
          const likesArr = (row.likes as { user_id: string }[]) || [];
          const commentsArr = (row.comments as { id: string }[]) || [];
          return {
            id: row.id,
            author_id: row.author_id,
            body: row.body,
            media_url: row.media_url,
            media_type: row.media_type,
            is_reel: row.is_reel,
            is_announcement: row.is_announcement,
            is_pinned: row.is_pinned,
            created_at: row.created_at,
            author: row.author,
            likes_count: likesArr.length,
            comments_count: commentsArr.length,
            viewer_has_liked: user
              ? likesArr.some((l) => l.user_id === user.id)
              : false,
          };
        });

        setHasMore(formatted.length === PAGE_SIZE);
        setPosts((prev) => {
          if (!append) return formatted;
          const existingIds = new Set(prev.map((p) => p.id));
          return [...prev, ...formatted.filter((p) => !existingIds.has(p.id))];
        });
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [supabase, user]
  );

  useEffect(() => {
    const t = setTimeout(() => {
      void fetchPosts(0, false);
    }, 0);
    return () => clearTimeout(t);
  }, [fetchPosts]);

  // Live Realtime updates for new/deleted posts
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const channel = supabase
      .channel("wall-posts-realtime")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "posts" },
        async (payload) => {
          const inserted = payload.new as Post;
          if (inserted.is_reel) return;
          const { data } = await supabase
            .from("posts")
            .select("*, author:profiles(*)")
            .eq("id", inserted.id)
            .single();
          if (!data) return;
          const fullPost: Post = {
            ...(data as Post),
            likes_count: 0,
            comments_count: 0,
            viewer_has_liked: false,
          };
          setPosts((prev) => {
            if (prev.some((p) => p.id === fullPost.id)) return prev;
            const next = [fullPost, ...prev];
            return next.sort((a, b) => {
              if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
              return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
            });
          });
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "posts" },
        (payload) => {
          const deletedId = (payload.old as { id?: string })?.id;
          if (deletedId) {
            setPosts((prev) => prev.filter((p) => p.id !== deletedId));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase]);

  const handleToggleLike = async (post: Post) => {
    if (!user) {
      showToast("Sign in to like posts", "info");
      return;
    }
    const currentlyLiked = Boolean(post.viewer_has_liked);
    // Optimistic update
    setPosts((prev) =>
      prev.map((p) =>
        p.id === post.id
          ? {
              ...p,
              viewer_has_liked: !currentlyLiked,
              likes_count: Math.max(0, (p.likes_count ?? 0) + (currentlyLiked ? -1 : 1)),
            }
          : p
      )
    );

    if (currentlyLiked) {
      const { error } = await supabase
        .from("likes")
        .delete()
        .eq("post_id", post.id)
        .eq("user_id", user.id);
      if (error) {
        showToast("Could not unlike post", "error");
        fetchPosts(0, false);
      }
    } else {
      const { error } = await supabase
        .from("likes")
        .insert({ post_id: post.id, user_id: user.id });
      if (error) {
        showToast("Could not like post", "error");
        fetchPosts(0, false);
      }
    }
  };

  const handleCommentCountChange = (postId: string, delta: number) => {
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, comments_count: Math.max(0, (p.comments_count ?? 0) + delta) }
          : p
      )
    );
  };

  const sortedPosts = useMemo(
    () =>
      [...posts].sort((a, b) => {
        if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }),
    [posts]
  );

  return (
    <AppShell>
      {/* Top Toggle: Posts | Reels */}
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="grid flex-1 grid-cols-2 rounded-2xl border border-slate-800 bg-[#101726] p-1">
          <button
            type="button"
            onClick={() => setTab("posts")}
            className={`min-h-[42px] rounded-xl text-xs font-bold transition ${
              tab === "posts"
                ? "bg-emerald-500 text-slate-950 shadow"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Posts
          </button>
          <button
            type="button"
            onClick={() => setTab("reels")}
            className={`min-h-[42px] rounded-xl text-xs font-bold transition ${
              tab === "reels"
                ? "bg-emerald-500 text-slate-950 shadow"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Reels
          </button>
        </div>

        <button
          type="button"
          onClick={() => fetchPosts(0, false)}
          aria-label="Refresh feed"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-slate-800 bg-[#101726] text-slate-300 hover:text-white"
        >
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      {tab === "posts" ? (
        <div className="space-y-4">
          {loading ? (
            <>
              <PostSkeleton />
              <PostSkeleton />
            </>
          ) : errorMsg ? (
            <EmptyState
              icon={<Flame className="h-6 w-6 text-rose-400" />}
              title="Could not load feed"
              description={errorMsg}
              action={
                <button
                  type="button"
                  onClick={() => fetchPosts(0, false)}
                  className="min-h-[44px] rounded-2xl bg-emerald-500 px-5 text-xs font-bold text-slate-950"
                >
                  Retry
                </button>
              }
            />
          ) : sortedPosts.length === 0 ? (
            <EmptyState
              icon={<Flame className="h-6 w-6" />}
              title="The Wall is quiet"
              description="Be the first fan or player to share a matchday update!"
              action={
                <Link
                  href="/create"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-emerald-500 px-5 text-xs font-bold text-slate-950"
                >
                  <Plus className="h-4 w-4" />
                  Create Post
                </Link>
              }
            />
          ) : (
            <>
              {sortedPosts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  onToggleLike={handleToggleLike}
                  onOpenComments={(id) => setCommentPostId(id)}
                  onDeleted={(id) =>
                    setPosts((prev) => prev.filter((p) => p.id !== id))
                  }
                />
              ))}

              {hasMore && (
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => fetchPosts(posts.length, true)}
                  className="w-full min-h-[46px] rounded-2xl border border-slate-800 bg-[#101726] text-xs font-bold text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                >
                  {loadingMore ? "Loading more..." : "Load more posts"}
                </button>
              )}
            </>
          )}
        </div>
      ) : (
        <ReelsFeed onOpenComments={(id) => setCommentPostId(id)} />
      )}

      <CommentsSheet
        postId={commentPostId}
        onClose={() => setCommentPostId(null)}
        onCommentCountChange={handleCommentCountChange}
      />
    </AppShell>
  );
}
