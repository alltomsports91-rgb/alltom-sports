"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Flag,
  Heart,
  Megaphone,
  MessageCircle,
  MoreHorizontal,
  Pin,
  Share2,
  Trash2,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { RoleBadge } from "@/components/ui/RoleBadge";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import type { Post } from "@/lib/types";
import { formatTimeAgo, isAdminRole } from "@/lib/utils";

interface PostCardProps {
  post: Post;
  onToggleLike: (post: Post) => void;
  onOpenComments: (postId: string) => void;
  onDeleted: (postId: string) => void;
}

export function PostCard({
  post,
  onToggleLike,
  onOpenComments,
  onDeleted,
}: PostCardProps) {
  const { user, profile } = useApp();
  const { showToast } = useToast();
  const supabase = createClient();

  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const canDelete = user?.id === post.author_id || isAdminRole(profile?.role);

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
    <article
      className={`relative rounded-3xl border p-4 shadow-lg transition ${
        post.is_announcement
          ? "border-orange-400/40 bg-gradient-to-br from-orange-950/35 via-[#131b2e] to-[#101726]"
          : "border-slate-800/80 bg-[#101726]"
      }`}
    >
      {/* Official / Pinned Banner */}
      {(post.is_announcement || post.is_pinned) && (
        <div className="mb-3 flex items-center gap-2">
          {post.is_announcement && (
            <span className="inline-flex items-center gap-1 rounded-full border border-orange-400/40 bg-orange-500/20 px-2.5 py-0.5 text-[11px] font-bold text-orange-300">
              <Megaphone className="h-3 w-3" />
              Official
            </span>
          )}
          {post.is_pinned && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
              <Pin className="h-3 w-3" />
              Pinned
            </span>
          )}
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <Link
          href={`/profile/${post.author_id}`}
          className="flex min-w-0 items-center gap-2.5 group"
        >
          <Avatar src={post.author?.avatar_url} name={post.author?.name} size="md" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="truncate text-sm font-bold text-white group-hover:underline">
                {post.author?.name || "FanZone Member"}
              </span>
              {post.author?.role && <RoleBadge role={post.author.role} />}
            </div>
            <p className="text-[11px] text-slate-400">{formatTimeAgo(post.created_at)}</p>
          </div>
        </Link>

        <div className="relative">
          <button
            type="button"
            disabled={busy}
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Post options"
            className="flex h-11 w-11 items-center justify-center rounded-full text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <MoreHorizontal className="h-5 w-5" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-11 z-20 w-40 rounded-2xl border border-slate-700 bg-[#172136] p-1.5 shadow-xl">
              <button
                type="button"
                onClick={handleReport}
                className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-slate-200 hover:bg-slate-800"
              >
                <Flag className="h-3.5 w-3.5 text-orange-400" />
                Report
              </button>
              {canDelete && (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-rose-300 hover:bg-rose-500/15"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Caption / Body */}
      {post.body && (
        <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-100 break-words">
          {post.body}
        </p>
      )}

      {/* Media */}
      {post.media_url && post.media_type === "image" && (
        <div className="mt-3 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
          <img
            src={post.media_url}
            alt={post.body || "FanZone post image"}
            className="max-h-[420px] w-full object-cover"
            loading="lazy"
          />
        </div>
      )}

      {post.media_url && post.media_type === "video" && (
        <div className="mt-3 overflow-hidden rounded-2xl border border-slate-800 bg-black">
          <video
            src={post.media_url}
            controls
            playsInline
            preload="metadata"
            className="max-h-[420px] w-full"
          />
        </div>
      )}

      {/* Action Bar */}
      <div className="mt-3 flex items-center justify-between border-t border-slate-800/80 pt-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onToggleLike(post)}
            aria-label={post.viewer_has_liked ? "Unlike post" : "Like post"}
            className={`flex min-h-[44px] items-center gap-1.5 rounded-2xl px-3 text-xs font-bold transition active:scale-95 ${
              post.viewer_has_liked
                ? "text-rose-400 bg-rose-500/10"
                : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
            }`}
          >
            <Heart
              className={`h-4 w-4 ${
                post.viewer_has_liked ? "fill-rose-400 text-rose-400" : ""
              }`}
            />
            <span>{post.likes_count ?? 0}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenComments(post.id)}
            aria-label="Open comments"
            className="flex min-h-[44px] items-center gap-1.5 rounded-2xl px-3 text-xs font-bold text-slate-300 transition hover:bg-slate-800/70 hover:text-white"
          >
            <MessageCircle className="h-4 w-4" />
            <span>{post.comments_count ?? 0}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleShare}
          aria-label="Share post"
          className="flex min-h-[44px] items-center gap-1.5 rounded-2xl px-3 text-xs font-semibold text-slate-300 transition hover:bg-slate-800/70 hover:text-white"
        >
          <Share2 className="h-4 w-4" />
          <span>Share</span>
        </button>
      </div>
    </article>
  );
}
