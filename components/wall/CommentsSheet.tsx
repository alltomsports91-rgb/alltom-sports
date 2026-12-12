"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Send, Trash2 } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Avatar } from "@/components/ui/Avatar";
import { RoleBadge } from "@/components/ui/RoleBadge";
import { Skeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import type { Comment } from "@/lib/types";
import { canDeleteAnyPost } from "@/lib/permissions";
import { formatTimeAgo } from "@/lib/utils";

interface CommentsSheetProps {
  postId: string | null;
  onClose: () => void;
  onCommentCountChange?: (postId: string, delta: number) => void;
}

export function CommentsSheet({
  postId,
  onClose,
  onCommentCountChange,
}: CommentsSheetProps) {
  const { user, profile } = useApp();
  const { showToast } = useToast();
  const supabase = createClient();

  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(false);
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadComments = useCallback(async () => {
    if (!postId) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("comments")
        .select("*, author:profiles!comments_user_id_fkey(*)")
        .eq("post_id", postId)
        .order("created_at", { ascending: true });

      if (error) {
        showToast("Could not load comments", "error");
        return;
      }
      setComments((data as Comment[]) || []);
    } finally {
      setLoading(false);
    }
  }, [postId, showToast, supabase]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (postId) void loadComments();
      else setComments([]);
    }, 0);
    return () => clearTimeout(t);
  }, [loadComments, postId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postId || !user || !text.trim()) return;
    setSubmitting(true);
    try {
      const { data, error } = await supabase
        .from("comments")
        .insert({
          post_id: postId,
          user_id: user.id,
          body: text.trim(),
        })
        .select("*, author:profiles!comments_user_id_fkey(*)")
        .single();

      if (error) {
        showToast(error.message, "error");
        return;
      }
      setComments((prev) => [...prev, data as Comment]);
      setText("");
      onCommentCountChange?.(postId, 1);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (commentId: string) => {
    if (!postId) return;
    const { error } = await supabase.from("comments").delete().eq("id", commentId);
    if (error) {
      showToast(error.message, "error");
      return;
    }
    setComments((prev) => prev.filter((c) => c.id !== commentId));
    onCommentCountChange?.(postId, -1);
  };

  return (
    <BottomSheet open={Boolean(postId)} onClose={onClose} title="Comments">
      <div className="space-y-4">
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : comments.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">
            No comments yet. Start the conversation!
          </p>
        ) : (
          <div className="space-y-3 max-h-[48dvh] overflow-y-auto pr-1">
            {comments.map((c) => {
              const canDelete =
                user?.id === c.user_id || canDeleteAnyPost(profile?.role);
              return (
                <div
                  key={c.id}
                  className="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3"
                >
                  <Link href={`/profile/${c.user_id}`} onClick={onClose}>
                    <Avatar
                      src={c.author?.avatar_url}
                      name={c.author?.name}
                      size="sm"
                    />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Link
                        href={`/profile/${c.user_id}`}
                        onClick={onClose}
                        className="text-xs font-bold text-slate-900 hover:underline"
                      >
                        {c.author?.name || "Member"}
                      </Link>
                      {c.author?.role && <RoleBadge role={c.author.role} />}
                      <span className="text-[11px] text-slate-400">
                        {formatTimeAgo(c.created_at)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm leading-snug text-slate-700 break-words">
                      {c.body}
                    </p>
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDelete(c.id)}
                      aria-label="Delete comment"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex items-center gap-2 pt-2 border-t border-slate-200">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Write a comment..."
            aria-label="Write a comment"
            className="flex-1 min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#c8102e] focus:outline-none"
          />
          <button
            type="submit"
            disabled={submitting || !text.trim()}
            aria-label="Send comment"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#c8102e] text-white transition hover:bg-[#a50d26] disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </BottomSheet>
  );
}
