"use client";

import React from "react";
import Link from "next/link";
import { Pin, Trash2 } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { RoleBadge } from "@/components/ui/RoleBadge";
import type { Message } from "@/lib/types";
import { formatTimeAgo } from "@/lib/utils";

interface ChatBubbleProps {
  message: Message;
  isOwn: boolean;
  isAdmin: boolean;
  onPinToggle: (msg: Message) => void;
  onDelete: (msgId: string) => void;
}

export function ChatBubble({
  message,
  isOwn,
  isAdmin,
  onPinToggle,
  onDelete,
}: ChatBubbleProps) {
  const canDelete = isOwn || isAdmin;

  return (
    <div
      className={`flex items-end gap-2 ${isOwn ? "flex-row-reverse" : "flex-row"}`}
    >
      {!isOwn && (
        <Link href={`/profile/${message.sender_id}`} className="shrink-0">
          <Avatar
            src={message.sender?.avatar_url}
            name={message.sender?.name}
            size="xs"
          />
        </Link>
      )}

      <div
        className={`group max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm shadow ${
          isOwn
            ? "rounded-br-sm bg-emerald-500 text-slate-950"
            : "rounded-bl-sm border border-slate-800 bg-[#172136] text-slate-100"
        }`}
      >
        {!isOwn && (
          <div className="mb-1 flex items-center gap-1.5 flex-wrap">
            <Link
              href={`/profile/${message.sender_id}`}
              className="text-[11px] font-bold text-white hover:underline"
            >
              {message.sender?.name || "Member"}
            </Link>
            {message.sender?.role && <RoleBadge role={message.sender.role} />}
          </div>
        )}

        {message.image_url && (
          <img
            src={message.image_url}
            alt="Chat attachment"
            className="mb-1.5 max-h-52 w-full rounded-xl object-cover"
          />
        )}

        {message.body && (
          <p className="whitespace-pre-wrap break-words leading-snug">
            {message.body}
          </p>
        )}

        <div
          className={`mt-1 flex items-center justify-between gap-3 text-[10px] ${
            isOwn ? "text-emerald-950/70" : "text-slate-400"
          }`}
        >
          <span className="flex items-center gap-1">
            {message.is_pinned && <Pin className="h-3 w-3 text-orange-400" />}
            {formatTimeAgo(message.created_at)}
          </span>

          {(isAdmin || canDelete) && (
            <div className="flex items-center gap-1">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onPinToggle(message)}
                  aria-label={message.is_pinned ? "Unpin message" : "Pin message"}
                  className={`rounded p-1 hover:bg-black/15 ${
                    message.is_pinned ? "text-orange-400" : ""
                  }`}
                >
                  <Pin className="h-3 w-3" />
                </button>
              )}
              {canDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(message.id)}
                  aria-label="Delete message"
                  className="rounded p-1 hover:bg-black/15 hover:text-rose-500"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
