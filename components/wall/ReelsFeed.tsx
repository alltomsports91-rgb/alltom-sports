"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  Film,
  Heart,
  MessageCircle,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { RoleBadge } from "@/components/ui/RoleBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { useSavedPosts } from "@/hooks/useSavedPosts";
import { createClient } from "@/lib/supabase/client";
import type { Post } from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/utils";

interface ReelsFeedProps {
  onOpenComments: (postId: string) => void;
  savedIds?: Set<string>;
  onToggleSave?: (post: Post) => void;
  commentCountDeltas?: Record<string, number>;
}

export function ReelsFeed({
  onOpenComments,
  savedIds: externalSavedIds,
  onToggleSave: externalToggleSave,
}: ReelsFeedProps) {
  const { user } = useApp();
  const { showToast } = useToast();
  const internalSaved = useSavedPosts();
  const activeSavedIds = externalSavedIds ?? internalSaved.savedIds;
  const handleToggleSave = externalToggleSave ?? internalSaved.toggleSave;
  const supabase = createClient();

  const [reels, setReels] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeIdx, setActiveIdx] = useState(0);
  const [muted, setMuted] = useState(true);

  const containerRef = useRef<HTMLDivElement>(null);
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);

  const loadReels = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("posts")
        .select("*, author:profiles!posts_author_id_fkey(*), likes(user_id), comments(id)")
        .eq("is_reel", true)
        .order("created_at", { ascending: false })
        .limit(20);

      if (error) {
        showToast(error.message, "error");
        return;
      }

      const formatted: Post[] = (data || []).map((row) => {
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
      setReels(formatted);
    } finally {
      setLoading(false);
    }
  }, [showToast, supabase, user]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadReels();
    }, 0);
    return () => clearTimeout(t);
  }, [loadReels]);

  // Track active snapped reel via scrollsnapchange with IntersectionObserver fallback
  useEffect(() => {
    const container = containerRef.current;
    if (!container || reels.length === 0) return;

    if ("onscrollsnapchange" in HTMLElement.prototype) {
      const handler = (e: Event) => {
        const snapTarget = (e as unknown as { snapTargetBlock?: HTMLElement })
          .snapTargetBlock;
        if (!snapTarget) return;
        const idxAttr = snapTarget.getAttribute("data-reel-idx");
        if (idxAttr !== null) {
          setActiveIdx(Number(idxAttr));
        }
      };
      container.addEventListener("scrollsnapchange", handler);
      return () => container.removeEventListener("scrollsnapchange", handler);
    }

    const items = container.querySelectorAll("[data-reel-idx]");
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.65) {
            const idx = Number(entry.target.getAttribute("data-reel-idx"));
            if (!Number.isNaN(idx)) setActiveIdx(idx);
          }
        }
      },
      { root: container, threshold: 0.7 }
    );
    items.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [reels.length]);

  // Autoplay active reel and pause others
  useEffect(() => {
    videoRefs.current.forEach((video, idx) => {
      if (!video) return;
      video.muted = muted;
      if (idx === activeIdx) {
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    });
  }, [activeIdx, muted, reels.length]);

  const handleLike = async (reel: Post) => {
    if (!user) return;
    const liked = Boolean(reel.viewer_has_liked);
    setReels((prev) =>
      prev.map((r) =>
        r.id === reel.id
          ? {
              ...r,
              viewer_has_liked: !liked,
              likes_count: Math.max(0, (r.likes_count ?? 0) + (liked ? -1 : 1)),
            }
          : r
      )
    );

    if (liked) {
      await supabase
        .from("likes")
        .delete()
        .eq("post_id", reel.id)
        .eq("user_id", user.id);
    } else {
      await supabase
        .from("likes")
        .insert({ post_id: reel.id, user_id: user.id });
    }
  };

  if (loading) {
    return <Skeleton className="h-[calc(100dvh-195px)] w-full rounded-3xl" />;
  }

  if (reels.length === 0) {
    return (
      <EmptyState
        icon={<Film className="h-6 w-6" />}
        title="No reels yet"
        description="Upload a short highlight clip in + Create!"
        action={
          <Link
            href="/create"
            className="inline-flex min-h-[44px] items-center rounded-2xl bg-emerald-500 px-5 text-xs font-extrabold text-slate-950"
          >
            Create Reel
          </Link>
        }
      />
    );
  }

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      aria-label="Reels video feed"
      className="h-[calc(100dvh-195px)] w-full overflow-y-auto snap-y snap-mandatory no-scrollbar rounded-3xl border border-slate-800 bg-black"
    >
      {reels.map((reel, idx) => (
        <div
          key={reel.id}
          data-reel-idx={idx}
          className="relative h-full w-full snap-start snap-always bg-black"
        >
          <video
            ref={(el) => {
              videoRefs.current[idx] = el;
            }}
            src={reel.media_url || ""}
            loop
            playsInline
            muted={muted}
            onClick={() => setMuted((m) => !m)}
            className="h-full w-full cursor-pointer object-cover"
          />

          {/* Top Mute Pill */}
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? "Unmute video" : "Mute video"}
            className="absolute right-3.5 top-3.5 flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur"
          >
            {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
          </button>

          {/* Right Action Overlay */}
          <div className="absolute bottom-20 right-3 flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={() => handleLike(reel)}
              aria-label="Like reel"
              className="flex flex-col items-center gap-1"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/55 backdrop-blur">
                <Heart
                  className={`h-6 w-6 ${
                    reel.viewer_has_liked
                      ? "fill-rose-500 text-rose-500"
                      : "text-white"
                  }`}
                />
              </span>
              <span className="text-xs font-bold text-white drop-shadow">
                {reel.likes_count ?? 0}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onOpenComments(reel.id)}
              aria-label="Open reel comments"
              className="flex flex-col items-center gap-1"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/55 backdrop-blur">
                <MessageCircle className="h-6 w-6 text-white" />
              </span>
              <span className="text-xs font-bold text-white drop-shadow">
                {reel.comments_count ?? 0}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleToggleSave(reel)}
              aria-label={activeSavedIds.has(reel.id) ? "Remove saved reel" : "Save reel"}
              className="flex flex-col items-center gap-1"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/55 backdrop-blur">
                <Bookmark
                  className={`h-6 w-6 ${
                    activeSavedIds.has(reel.id)
                      ? "fill-amber-400 text-amber-400"
                      : "text-white"
                  }`}
                />
              </span>
              <span className="text-[11px] font-bold text-white drop-shadow">
                {activeSavedIds.has(reel.id) ? "Saved" : "Save"}
              </span>
            </button>
          </div>

          {/* Bottom Author & Caption Overlay */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-4 pr-16">
            <Link
              href={`/profile/${reel.author_id}`}
              className="pointer-events-auto inline-flex items-center gap-2.5"
            >
              <Avatar
                src={reel.author?.avatar_url}
                name={reel.author?.name}
                size="sm"
              />
              <span className="text-sm font-bold text-white">
                {reel.author?.name || "Member"}
              </span>
              {reel.author?.role && <RoleBadge role={reel.author.role} />}
            </Link>
            {reel.body && (
              <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-100">
                {reel.body}
              </p>
            )}
            <p className="mt-1 text-[10px] text-slate-400">
              {muted ? "Tap video to unmute" : "Sound on"}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
