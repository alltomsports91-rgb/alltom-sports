"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  FileText,
  Film,
  Flame,
  Plus,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PostCard } from "@/components/wall/PostCard";
import { AdCard } from "@/components/ads/AdCard";
import { ReelsFeed } from "@/components/wall/ReelsFeed";
import { CommentsSheet } from "@/components/wall/CommentsSheet";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { PostSkeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { useSavedPosts } from "@/hooks/useSavedPosts";
import { createClient } from "@/lib/supabase/client";
import type { AdItem, Match, Post } from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/utils";

const PAGE_SIZE = 10;

export default function WallPage() {
  const { user } = useApp();
  const { showToast } = useToast();
  const { savedIds, toggleSave } = useSavedPosts();
  const supabase = createClient();

  const [tab, setTab] = useState<"posts" | "reels">("posts");
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [reminderDismissed, setReminderDismissed] = useState(false);

  const [posts, setPosts] = useState<Post[]>([]);
  const [feedAds, setFeedAds] = useState<AdItem[]>([]);
  const [nextMatch, setNextMatch] = useState<Match | null>(null);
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
        const [feedRes, matchRes] = await Promise.all([
          fetch(`/api/feed?offset=${offset}&limit=${PAGE_SIZE}`),
          offset === 0
            ? supabase
                .from("matches")
                .select(
                  "*, home_team:teams!matches_home_team_id_fkey(*), away_team:teams!matches_away_team_id_fkey(*)"
                )
                .eq("status", "upcoming")
                .order("starts_at", { ascending: true })
                .limit(1)
            : Promise.resolve({ data: null }),
        ]);

        if (matchRes.data && matchRes.data.length > 0) {
          setNextMatch(matchRes.data[0] as Match);
        }

        const feedJson = await feedRes.json().catch(() => null);
        if (feedRes.ok && feedJson?.ok && Array.isArray(feedJson.items)) {
          const items = feedJson.items as Array<{
            itemType: "post" | "ad";
            post?: Post;
            ad?: AdItem;
          }>;
          const serverPosts = items
            .filter((x) => x.itemType === "post" && x.post)
            .map((x) => x.post as Post);
          const serverAds = items
            .filter((x) => x.itemType === "ad" && x.ad)
            .map((x) => x.ad as AdItem);

          setHasMore(Boolean(feedJson.hasMore));
          setPosts((prev) => {
            if (!append) return serverPosts;
            const existingIds = new Set(prev.map((p) => p.id));
            return [...prev, ...serverPosts.filter((p) => !existingIds.has(p.id))];
          });
          setFeedAds((prev) => {
            if (!append) return serverAds;
            return [...prev, ...serverAds];
          });
          return;
        }

        // Fallback direct query if feed API is unavailable
        const { data: rawPosts, error } = await supabase
          .from("posts")
          .select(
            "*, author:profiles!posts_author_id_fkey(*), likes(user_id), comments(id)"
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
            .select("*, author:profiles!posts_author_id_fkey(*)")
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
      [...posts].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      ),
    [posts]
  );

  return (
    <AppShell showSearch>
      <div className="space-y-4 pb-16">
        {/* THE WALL Title + Posts | Reels Switch */}
        <div className="flex items-end justify-between gap-2">
          <div>
            <h1 className="text-xl font-black uppercase tracking-tight text-slate-900 leading-none">
              THE WALL
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Your sports community, at a glance
            </p>
          </div>

          <div className="grid grid-cols-2 rounded-xl border border-slate-200 bg-white p-0.5 shadow-xs">
            <button
              type="button"
              onClick={() => setTab("posts")}
              className={`min-h-[34px] rounded-lg px-3 text-xs font-bold transition ${
                tab === "posts"
                  ? "bg-[#c8102e] text-white"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              Posts
            </button>
            <button
              type="button"
              onClick={() => setTab("reels")}
              className={`min-h-[34px] rounded-lg px-3 text-xs font-bold transition ${
                tab === "reels"
                  ? "bg-[#c8102e] text-white"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              Reels
            </button>
          </div>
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
                icon={<Flame className="h-6 w-6 text-[#c8102e]" />}
                title="Could not load feed"
                description={errorMsg}
                action={
                  <button
                    type="button"
                    onClick={() => fetchPosts(0, false)}
                    className="min-h-[44px] rounded-2xl bg-[#c8102e] px-5 text-xs font-bold text-white"
                  >
                    Retry
                  </button>
                }
              />
            ) : (
              <>
                {/* Community Feed */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                      COMMUNITY
                    </h2>
                    <span className="text-[11px] font-medium text-slate-400">
                      Fans, Players & Clubs
                    </span>
                  </div>

                  {sortedPosts.length === 0 ? (
                    <EmptyState
                      icon={<Flame className="h-6 w-6" />}
                      title="No posts yet"
                      description="Tap the + button to share a post or reel!"
                    />
                  ) : (
                    <>
                      {sortedPosts.map((post, idx) => {
                        const adSlotIdx =
                          (idx + 1) % 5 === 0 ? Math.floor(idx / 5) : -1;
                        const adItem =
                          adSlotIdx >= 0 ? feedAds[adSlotIdx] : undefined;
                        return (
                          <React.Fragment key={post.id}>
                            <PostCard
                              post={post}
                              isSaved={savedIds.has(post.id)}
                              onToggleLike={handleToggleLike}
                              onOpenComments={(id) => setCommentPostId(id)}
                              onToggleSave={(p) => void toggleSave(p)}
                              onDeleted={(id) =>
                                setPosts((prev) => prev.filter((p) => p.id !== id))
                              }
                            />
                            {adItem && (
                              <AdCard
                                key={`wall-ad-${adItem.id}-${idx}`}
                                ad={adItem}
                                onHidden={(hiddenId) =>
                                  setFeedAds((prev) =>
                                    prev.filter((a) => a.id !== hiddenId)
                                  )
                                }
                              />
                            )}
                          </React.Fragment>
                        );
                      })}

                      {hasMore && (
                        <button
                          type="button"
                          disabled={loadingMore}
                          onClick={() => fetchPosts(posts.length, true)}
                          className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          {loadingMore ? "Loading more..." : "Load more posts"}
                        </button>
                      )}
                    </>
                  )}
                </section>

                {/* Quick Reminder */}
                {!reminderDismissed && (
                  <div className="rounded-2xl border border-red-200 bg-[#fef2f2] p-4 shadow-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#c8102e]">
                        QUICK REMINDER
                      </span>
                      <button
                        type="button"
                        onClick={() => setReminderDismissed(true)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#c8102e] hover:underline"
                      >
                        Dismiss <X className="h-3 w-3" />
                      </button>
                    </div>
                    <Link
                      href={nextMatch ? `/schedule/${nextMatch.id}` : "/schedule"}
                      className="mt-1.5 block text-xs font-extrabold text-slate-900 hover:underline"
                    >
                      {nextMatch
                        ? `${nextMatch.home_team?.name || "Home"} vs ${
                            nextMatch.away_team?.name || "Away"
                          } • ${new Date(nextMatch.starts_at).toLocaleDateString(
                            "en-US",
                            { weekday: "short", month: "short", day: "numeric" }
                          )}`
                        : "Check upcoming matchdays & training drills in Schedule"}
                    </Link>
                  </div>
                )}
              </>
            )}
          </div>
        ) : (
          <ReelsFeed
            onOpenComments={(id) => setCommentPostId(id)}
            savedIds={savedIds}
            onToggleSave={(p) => void toggleSave(p)}
          />
        )}
      </div>

      {/* Bottom-right Floating + Button for Post / Reel / Content */}
      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-20 mx-auto flex max-w-[430px] justify-end px-4">
        <button
          type="button"
          onClick={() => setCreateMenuOpen(true)}
          aria-label="Create post or reel"
          className="pointer-events-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#c8102e] text-white shadow-xl shadow-red-900/25 transition hover:bg-[#a50d26] active:scale-95"
        >
          <Plus className="h-7 w-7" />
        </button>
      </div>

      {/* Quick Create Sheet (Post vs Reel) */}
      <BottomSheet
        open={createMenuOpen}
        onClose={() => setCreateMenuOpen(false)}
        title="Share to FanZone"
      >
        <div className="grid grid-cols-1 gap-3">
          <Link
            href="/create?type=post"
            onClick={() => setCreateMenuOpen(false)}
            className="flex min-h-[60px] items-center gap-3.5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 transition hover:border-[#c8102e] hover:bg-red-50/50"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#c8102e] text-white">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold text-slate-900">Create Post</p>
              <p className="text-xs text-slate-500">
                Share match photos or text updates (+5 pts)
              </p>
            </div>
          </Link>

          <Link
            href="/create?type=reel"
            onClick={() => setCreateMenuOpen(false)}
            className="flex min-h-[60px] items-center gap-3.5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 transition hover:border-[#c8102e] hover:bg-red-50/50"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Film className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold text-slate-900">Upload Reel</p>
              <p className="text-xs text-slate-500">
                Vertical highlight clip up to 30 seconds (+5 pts)
              </p>
            </div>
          </Link>
        </div>
      </BottomSheet>

      <CommentsSheet
        postId={commentPostId}
        onClose={() => setCommentPostId(null)}
        onCommentCountChange={handleCommentCountChange}
      />
    </AppShell>
  );
}
