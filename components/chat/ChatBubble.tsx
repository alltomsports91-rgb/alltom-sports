"use client";

import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Copy,
  Flag,
  MoreHorizontal,
  Pin,
  Reply,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { RoleBadge } from "@/components/ui/RoleBadge";
import { CHAT_REACTION_EMOJIS } from "@/lib/chatPermissions";
import type { Message } from "@/lib/types";
import { formatTimeAgo } from "@/lib/utils";

export interface UiMessage extends Message {
  _localStatus?: "pending" | "failed";
}

interface ChatBubbleProps {
  message: UiMessage;
  currentUserId?: string | null;
  isOwn: boolean;
  isModerator: boolean;
  groupedWithPrev: boolean;
  canReport: boolean;
  onOpenActions: (msg: UiMessage) => void;
  onReact: (msgId: string, emoji: string) => void;
  onJumpToMessage: (msgId: string) => void;
  onOpenImage: (url: string) => void;
  onRetry?: (msg: UiMessage) => void;
}

export function ChatBubble({
  message,
  currentUserId,
  isOwn,
  isModerator,
  groupedWithPrev,
  canReport,
  onOpenActions,
  onReact,
  onJumpToMessage,
  onOpenImage,
  onRetry,
}: ChatBubbleProps) {
  // System message centered pill
  if (message.kind === "system" || !message.sender_id) {
    return (
      <div id={`msg-${message.id}`} className="flex justify-center py-1">
        <div className="max-w-[88%] rounded-full border border-slate-200 bg-white/90 px-3.5 py-1.5 text-center text-[11px] font-semibold text-slate-600 shadow-2xs break-words">
          {message.body}
        </div>
      </div>
    );
  }

  const isDeleted = Boolean(message.deleted_at);
  const reactionCounts = new Map<string, { count: number; reactedByMe: boolean }>();
  for (const r of message.reactions || []) {
    const prev = reactionCounts.get(r.emoji) || { count: 0, reactedByMe: false };
    reactionCounts.set(r.emoji, {
      count: prev.count + 1,
      reactedByMe: prev.reactedByMe || r.user_id === currentUserId,
    });
  }

  return (
    <div
      id={`msg-${message.id}`}
      className={`flex items-end gap-2 ${isOwn ? "flex-row-reverse" : "flex-row"} ${
        groupedWithPrev ? "mt-0.5" : "mt-2"
      }`}
    >
      {!isOwn && (
        <div className="w-7 shrink-0">
          {!groupedWithPrev ? (
            <Link href={`/profile/${message.sender_id}`}>
              <Avatar
                src={message.sender?.avatar_url}
                name={message.sender?.name}
                size="xs"
              />
            </Link>
          ) : null}
        </div>
      )}

      <div
        className={`flex flex-col max-w-[78%] ${
          isOwn ? "items-end" : "items-start"
        }`}
      >
        <div
          onContextMenu={(e) => {
            if (!isDeleted && message._localStatus !== "pending") {
              e.preventDefault();
              onOpenActions(message);
            }
          }}
          className={`relative rounded-2xl px-3.5 py-2 text-sm shadow-2xs transition ${
            isDeleted
              ? "border border-slate-200 bg-slate-100 text-slate-500 italic"
              : isOwn
              ? "rounded-br-sm bg-[#c8102e] text-white"
              : "rounded-bl-sm border border-slate-200 bg-white text-slate-900"
          } ${message._localStatus === "pending" ? "opacity-70" : ""}`}
        >
          {!isOwn && !groupedWithPrev && !isDeleted && (
            <div className="mb-1 flex items-center gap-1.5 flex-wrap">
              <Link
                href={`/profile/${message.sender_id}`}
                className="text-[11px] font-bold text-slate-900 hover:underline"
              >
                {message.sender?.name || "Member"}
              </Link>
              {message.sender?.role && <RoleBadge role={message.sender.role} />}
            </div>
          )}

          {message.reply_message && !isDeleted && (
            <button
              type="button"
              onClick={() => onJumpToMessage(message.reply_message!.id)}
              className={`mb-1.5 block w-full rounded-xl border-l-2 px-2.5 py-1.5 text-left text-[11px] ${
                isOwn
                  ? "border-white/70 bg-black/15 text-white/90"
                  : "border-[#c8102e] bg-slate-50 text-slate-700"
              }`}
            >
              <p className="font-bold truncate">
                {message.reply_message.sender?.name || "Member"}
              </p>
              <p className="truncate opacity-85">
                {message.reply_message.deleted_at
                  ? "Message removed"
                  : message.reply_message.body || "Photo"}
              </p>
            </button>
          )}

          {isDeleted ? (
            <p className="text-xs">Message removed</p>
          ) : (
            <>
              {message.image_url && (
                <button
                  type="button"
                  onClick={() => onOpenImage(message.image_url!)}
                  className="mb-1.5 block w-full overflow-hidden rounded-xl"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={message.image_url}
                    alt="Chat attachment"
                    className="max-h-56 w-full rounded-xl object-cover"
                  />
                </button>
              )}

              {message.body && (
                <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-snug">
                  {message.body}
                </p>
              )}
            </>
          )}

          <div
            className={`mt-1 flex items-center justify-between gap-2 text-[10px] ${
              isDeleted
                ? "text-slate-400"
                : isOwn
                ? "text-white/80"
                : "text-slate-400"
            }`}
          >
            <span className="flex items-center gap-1">
              {message.is_pinned && !isDeleted && (
                <Pin className={`h-3 w-3 ${isOwn ? "text-amber-300" : "text-[#c8102e]"}`} />
              )}
              {message._localStatus === "pending"
                ? "Sending..."
                : message._localStatus === "failed"
                ? "Failed"
                : formatTimeAgo(message.created_at)}
            </span>

            {!isDeleted && message._localStatus !== "pending" && (
              <div className="flex items-center gap-1">
                {message._localStatus === "failed" && onRetry ? (
                  <button
                    type="button"
                    onClick={() => onRetry(message)}
                    className="inline-flex items-center gap-1 rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-bold text-white"
                  >
                    <RotateCcw className="h-2.5 w-2.5" />
                    Retry
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenActions(message)}
                    aria-label="Message actions"
                    className="rounded p-1 hover:bg-black/10"
                  >
                    <MoreHorizontal className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Reaction Chips */}
        {reactionCounts.size > 0 && !isDeleted && (
          <div className="mt-1 flex flex-wrap gap-1">
            {Array.from(reactionCounts.entries()).map(([emoji, info]) => (
              <button
                key={emoji}
                type="button"
                onClick={() => onReact(message.id, emoji)}
                className={`inline-flex min-h-[26px] items-center gap-1 rounded-full border px-2 text-[11px] font-bold transition ${
                  info.reactedByMe
                    ? "border-[#c8102e] bg-rose-50 text-[#c8102e]"
                    : "border-slate-200 bg-white text-slate-700"
                }`}
              >
                <span>{emoji}</span>
                <span className="tabular-nums">{info.count}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Unused icon references kept tree-shakeable if needed in action sheet */}
      {false && (isModerator || canReport) && (
        <span className="hidden">
          <AlertTriangle />
          <Copy />
          <Flag />
          <Reply />
          <Trash2 />
          {CHAT_REACTION_EMOJIS[0]}
        </span>
      )}
    </div>
  );
}
