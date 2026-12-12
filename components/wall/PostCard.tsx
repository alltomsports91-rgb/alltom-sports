"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  Flag,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Share2,
  Trash2,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { RoleBadge } from "@/components/ui/RoleBadge";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import type { Post } from "@/lib/types";
import { canDeleteAnyPost } from "@/lib/permissions";
import { formatTimeAgo } from "@/lib/utils";

interface PostCardProps {
  post: Post;
  isSaved?: boolean;
  onToggleLike: (post: Post) => void;
  onOpenComments: (postId: string) => void;
  onToggleSave?: (post: Post) => void;
  onDeleted: (postId: string) => void;
}

export function PostCard({
  post,
  isSaved,
  onToggleLike,
  onOpenComments,
  onToggleSave,
  onDeleted,
}: PostCardProps) {
  const saved = isSaved ?? Boolean(post.viewer_has_saved);
  const { user, profile } = useApp();
  const { showToast } = useToast();
  const supabase = createClient();

  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const canDelete = user?.id === post.author_id || canDeleteAnyPost(profile?.role);

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/wall?post=${post.id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast("Post link copied!", "success");
    } catch {
      showToast("Share link ready: " + shareUrl, "info");
    }
  };

  const handleReport = async () => {
    setMenuOpen(false);
    if (!user) return;
    setBusy(true);
    try {
      const { error } = await supabase.from("reports").insert({
        post_id: post.id,
        reporter_id: user.id,
        reason: "Inappropriate or spam content",
      });
      if (error) {
        showToast(error.message, "error");
        return;
      }
      showToast("Post reported to moderators.", "info");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setMenuOpen(false);
    setBusy(true);
    try {
      const { error } = await supabase.from("posts").delete().eq("id", post.id);
      if (error) {
        showToast(error.message, "error");
        return;
      }
      showToast("Post deleted.", "success");
      onDeleted(post.id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="relative rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs transition">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <Link
          href={`/profile/${post.author_id}`}
          className="flex min-w-0 items-center gap-2.5 group"
        >
          <Avatar src={post.author?.avatar_url} name={post.author?.name} size="md" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="truncate text-sm font-bold text-slate-900 group-hover:underline">
                {post.author?.name || "FanZone Member"}
              </span>
              {post.author?.role && !post.is_announcement && (
                <RoleBadge role={post.author.role} />
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              {formatTimeAgo(post.created_at)}
              {post.is_announcement ? " • Official post" : ""}
            </p>
          </div>
        </Link>

        <div className="relative">
          <button
            type="button"
            disabled={busy}
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Post options"
            className="flex h-10 w-10 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-800"
          >
            <MoreHorizontal className="h-5 w-5" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-10 z-20 w-40 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
              <button
                type="button"
                onClick={handleReport}
                className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Flag className="h-3.5 w-3.5 text-orange-500" />
                Report
              </button>
              {canDelete && (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Crimson Kicker for Official / Announcements */}
      {post.is_announcement && (
        <p className="mt-3 text-[11px] font-extrabold uppercase tracking-wider text-[#c8102e]">
          MATCH DAY UPDATE
        </p>
      )}

      {/* Caption / Body */}
      {post.body && (
        <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 break-words">
          {post.body}
        </p>
      )}

      {/* Media */}
      {post.media_url && post.media_type === "image" && (
        <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
          <img
            src={post.media_url}
            alt={post.body || "FanZone post image"}
            className="max-h-[380px] w-full object-cover"
            loading="lazy"
          />
        </div>
      )}

      {post.media_url && post.media_type === "video" && (
        <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-black">
          <video
            src={post.media_url}
            controls
            playsInline
            preload="metadata"
            className="max-h-[380px] w-full"
          />
        </div>
      )}

      {/* Action Bar (Like • Comment • Share • Save) */}
      <div className="mt-3 flex items-center justify-between gap-1 border-t border-slate-100 pt-1.5">
        <div className="grid flex-1 grid-cols-3">
          <button
            type="button"
            onClick={() => onToggleLike(post)}
            aria-label={post.viewer_has_liked ? "Unlike post" : "Like post"}
            className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition active:scale-95 ${
              post.viewer_has_liked
                ? "text-[#c8102e]"
                : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            }`}
          >
            <Heart
              className={`h-4 w-4 ${
                post.viewer_has_liked ? "fill-[#c8102e] text-[#c8102e]" : ""
              }`}
            />
            <span>
              Like{(post.likes_count ?? 0) > 0 ? ` (${post.likes_count})` : ""}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenComments(post.id)}
            aria-label="Open comments"
            className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-xs font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
          >
            <MessageCircle className="h-4 w-4" />
            <span>
              Comment{(post.comments_count ?? 0) > 0 ? ` (${post.comments_count})` : ""}
            </span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            aria-label="Share post"
            className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-xs font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
          >
            <Share2 className="h-4 w-4" />
            <span>Share</span>
          </button>
        </div>

        {onToggleSave && (
          <button
            type="button"
            onClick={() => onToggleSave(post)}
            aria-label={saved ? "Remove from saved" : "Save post"}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition active:scale-95 ${
              saved
                ? "text-[#c8102e] bg-red-50/70"
                : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            }`}
          >
            <Bookmark
              className={`h-4 w-4 ${saved ? "fill-[#c8102e] text-[#c8102e]" : ""}`}
            />
          </button>
        )}
      </div>
    </article>
  );
}
