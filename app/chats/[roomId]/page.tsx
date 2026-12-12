"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  Check,
  Copy,
  Flag,
  Image as ImageIcon,
  Info,
  LogOut,
  MoreVertical,
  Pin,
  RefreshCw,
  Reply,
  Send,
  ShieldAlert,
  Trash2,
  Users,
  VolumeX,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ChatBubble, type UiMessage } from "@/components/chat/ChatBubble";
import { Avatar } from "@/components/ui/Avatar";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { RoleBadge } from "@/components/ui/RoleBadge";
import { Skeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import {
  canModerateRoom,
  canWriteInRoom,
  CHAT_REACTION_EMOJIS,
  getReadOnlyReasonText,
  getRoomTypeLabel,
} from "@/lib/chatPermissions";
import type { ChatRoom, Message, MessageReaction, RoomMember } from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/utils";

function formatDateSeparator(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) return "Today";
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  if (
    d.getFullYear() === yest.getFullYear() &&
    d.getMonth() === yest.getMonth() &&
    d.getDate() === yest.getDate()
  ) {
    return "Yesterday";
  }
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

function ChatRoomContent() {
  const params = useParams<{ roomId: string }>();
  const router = useRouter();
  const roomId = params?.roomId;

  const { user, profile } = useApp();
  const { showToast } = useToast();
  const supabase = createClient();

  const [room, setRoom] = useState<ChatRoom | null>(null);
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [pinnedMessage, setPinnedMessage] = useState<Message | null>(null);
  const [isMember, setIsMember] = useState(false);
  const [memberRole, setMemberRole] = useState<RoomMember["member_role"] | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [mutedIds, setMutedIds] = useState<Set<string>>(new Set());

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number | null>(null);

  const [text, setText] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [replyTarget, setReplyTarget] = useState<UiMessage | null>(null);
  const [slowModeLeft, setSlowModeLeft] = useState(0);

  const [actionMsg, setActionMsg] = useState<UiMessage | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [showNewMsgPill, setShowNewMsgPill] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const listEndRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);

  useEffect(() => {
    const t = setTimeout(() => setNowMs(Date.now()), 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (slowModeLeft <= 0) return;
    const timer = setInterval(() => {
      setSlowModeLeft((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [slowModeLeft]);

  const scrollToBottom = useCallback((smooth = true) => {
    setTimeout(() => {
      listEndRef.current?.scrollIntoView({ behavior: smooth ? "smooth" : "auto" });
      setShowNewMsgPill(false);
    }, 40);
  }, []);

  const markRead = useCallback(async () => {
    if (!roomId || !user) return;
    await fetch(`/api/chat/rooms/${roomId}/read`, { method: "POST" }).catch(() => null);
  }, [roomId, user]);

  const loadRoom = useCallback(async () => {
    if (!roomId || !isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/chat/rooms/${roomId}?limit=30`);
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error || "Unable to open this chat room.");
        setRoom(null);
        return;
      }
      setRoom(json.room as ChatRoom);
      setMessages((json.messages as UiMessage[]) || []);
      setHasMore(Boolean(json.hasMore));
      setMembers((json.members as RoomMember[]) || []);
      setPinnedMessage((json.pinnedMessage as Message | null) || null);
      setIsMember(Boolean(json.isMember));
      setMemberRole(json.memberRole ?? null);
      setIsMuted(Boolean(json.isMuted));
      setMutedIds(new Set((json.mutedUserIds as string[]) || []));

      await markRead();
      scrollToBottom(false);
    } catch {
      setErrorMsg("Network error loading chat room.");
    } finally {
      setLoading(false);
    }
  }, [markRead, roomId, scrollToBottom]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadRoom();
    }, 0);
    return () => clearTimeout(t);
  }, [loadRoom]);

  const handleLoadOlder = async () => {
    if (!roomId || loadingOlder || !hasMore || messages.length === 0) return;
    setLoadingOlder(true);
    const oldest = messages[0];
    try {
      const res = await fetch(
        `/api/chat/rooms/${roomId}?limit=30&before=${encodeURIComponent(oldest.created_at)}`
      );
      const json = await res.json();
      if (res.ok && json.ok) {
        const older = (json.messages as UiMessage[]) || [];
        setHasMore(Boolean(json.hasMore));
        if (older.length > 0) {
          setMessages((prev) => {
            const seen = new Set(prev.map((m) => m.id));
            return [...older.filter((m) => !seen.has(m.id)), ...prev];
          });
        }
      }
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isNearBottomRef.current = distanceFromBottom < 90;
    if (isNearBottomRef.current) setShowNewMsgPill(false);

    if (el.scrollTop < 40 && hasMore && !loadingOlder) {
      void handleLoadOlder();
    }
  };

  // Realtime subscription scoped to this room only
  useEffect(() => {
    if (!roomId || !isSupabaseConfigured()) return;
    const channel = supabase
      .channel(`room_live_${roomId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `room_id=eq.${roomId}`,
        },
        async (payload) => {
          const inserted = payload.new as Message;
          const { data } = await supabase
            .from("messages")
            .select("*, sender:profiles!messages_sender_id_fkey(*)")
            .eq("id", inserted.id)
            .single();
          if (!data) return;
          const hydrated = data as UiMessage;

          setMessages((prev) => {
            if (prev.some((m) => m.id === hydrated.id)) return prev;
            // Replace matching optimistic message if same sender & body
            const withoutPending = prev.filter(
              (m) =>
                !(
                  m._localStatus === "pending" &&
                  m.sender_id === hydrated.sender_id &&
                  m.body === hydrated.body
                )
            );
            return [...withoutPending, hydrated];
          });

          void markRead();
          if (isNearBottomRef.current || hydrated.sender_id === user?.id) {
            scrollToBottom(true);
          } else {
            setShowNewMsgPill(true);
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "messages",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          const updated = payload.new as Message;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === updated.id
                ? {
                    ...m,
                    is_pinned: updated.is_pinned,
                    deleted_at: updated.deleted_at,
                    body: updated.body,
                    image_url: updated.image_url,
                  }
                : m
            )
          );
          if (updated.is_pinned && !updated.deleted_at) {
            setPinnedMessage((prev) =>
              prev?.id === updated.id ? { ...prev, ...updated } : prev
            );
          } else if (pinnedMessage?.id === updated.id && (!updated.is_pinned || updated.deleted_at)) {
            setPinnedMessage(null);
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "message_reactions",
        },
        (payload) => {
          const newRec = payload.new as MessageReaction | undefined;
          const oldRec = payload.old as MessageReaction | undefined;
          const targetMsgId = newRec?.message_id || oldRec?.message_id;
          if (!targetMsgId) return;

          setMessages((prev) =>
            prev.map((m) => {
              if (m.id !== targetMsgId) return m;
              const current = m.reactions || [];
              if (payload.eventType === "INSERT" && newRec) {
                if (
                  current.some(
                    (r) => r.user_id === newRec.user_id && r.emoji === newRec.emoji
                  )
                ) {
                  return m;
                }
                return { ...m, reactions: [...current, newRec] };
              }
              if (payload.eventType === "DELETE" && oldRec) {
                return {
                  ...m,
                  reactions: current.filter(
                    (r) => !(r.user_id === oldRec.user_id && r.emoji === oldRec.emoji)
                  ),
                };
              }
              return m;
            })
          );
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [markRead, pinnedMessage?.id, roomId, scrollToBottom, supabase, user?.id]);

  const permCtx = useMemo(
    () => ({
      userId: user?.id,
      userTeamId: profile?.team_id,
      isMember,
      memberRole,
      isMuted,
      nowMs: nowMs ?? undefined,
    }),
    [isMember, isMuted, memberRole, nowMs, profile?.team_id, user?.id]
  );

  const canWrite = room ? canWriteInRoom(profile?.role, room, permCtx) : false;
  const isModerator = room ? canModerateRoom(profile?.role, room, permCtx) : false;
  const readOnlyReason = room
    ? getReadOnlyReasonText(profile?.role, room, permCtx)
    : null;
  const canReport = room ? room.type === "match" || room.type === "clan" : false;

  const uploadChatImage = async (file: File): Promise<string | null> => {
    if (file.size > 5 * 1024 * 1024) {
      showToast("Image must be under 5 MB.", "error");
      return null;
    }
    const ext = file.name.split(".").pop() || "jpg";
    const path = `${roomId}/${Date.now()}.${ext}`;

    // Try "chat" bucket first; fall back cleanly to "posts" bucket if chat bucket not yet provisioned
    const { error: chatErr } = await supabase.storage
      .from("chat")
      .upload(path, file, { upsert: false });

    if (!chatErr) {
      const { data } = supabase.storage.from("chat").getPublicUrl(path);
      return data.publicUrl;
    }

    const fallbackPath = `chat/${path}`;
    const { error: postErr } = await supabase.storage
      .from("posts")
      .upload(fallbackPath, file, { upsert: false });

    if (postErr) {
      showToast(postErr.message, "error");
      return null;
    }
    const { data } = supabase.storage.from("posts").getPublicUrl(fallbackPath);
    return data.publicUrl;
  };

  const sendMessagePayload = async (
    msgBody: string,
    uploadedImgUrl: string | null,
    replyToId: string | null,
    tempId: string
  ) => {
    const res = await fetch(`/api/chat/rooms/${roomId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: uploadedImgUrl && !msgBody ? "image" : "text",
        body: msgBody,
        image_url: uploadedImgUrl,
        reply_to: replyToId,
      }),
    });
    const json = await res.json();

    if (!res.ok || !json.ok) {
      if (res.status === 429 && json.retryAfterSeconds) {
        setSlowModeLeft(Number(json.retryAfterSeconds));
      }
      showToast(json.error || "Failed to send message", "error");
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...m, _localStatus: "failed" } : m))
      );
      return;
    }

    const saved = json.message as UiMessage;
    setMessages((prev) => {
      const exists = prev.some((m) => m.id === saved.id);
      if (exists) {
        return prev.filter((m) => m.id !== tempId);
      }
      return prev.map((m) =>
        m.id === tempId
          ? {
              ...saved,
              reply_message: replyTarget
                ? {
                    id: replyTarget.id,
                    sender_id: replyTarget.sender_id,
                    body: replyTarget.body,
                    kind: replyTarget.kind,
                    sender: replyTarget.sender
                      ? { id: replyTarget.sender.id, name: replyTarget.sender.name }
                      : null,
                  }
                : null,
              reactions: [],
            }
          : m
      );
    });
    if (room?.type === "match") {
      setSlowModeLeft(5);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !room || !canWrite || sending) return;
    const cleanText = text.trim();
    if (!cleanText && !imageFile) return;

    setSending(true);
    try {
      let imageUrl: string | null = null;
      if (imageFile) {
        imageUrl = await uploadChatImage(imageFile);
        if (!imageUrl) return;
      }

      const tempId = `temp-${Date.now()}`;
      const optimistic: UiMessage = {
        id: tempId,
        room_id: room.id,
        sender_id: user.id,
        kind: imageUrl && !cleanText ? "image" : "text",
        body: cleanText || null,
        image_url: imageUrl,
        reply_to: replyTarget?.id || null,
        reply_message: replyTarget
          ? {
              id: replyTarget.id,
              sender_id: replyTarget.sender_id,
              body: replyTarget.body,
              kind: replyTarget.kind,
              sender: replyTarget.sender
                ? { id: replyTarget.sender.id, name: replyTarget.sender.name }
                : null,
            }
          : null,
        is_pinned: false,
        created_at: new Date().toISOString(),
        sender: profile,
        reactions: [],
        _localStatus: "pending",
      };

      setMessages((prev) => [...prev, optimistic]);
      const replyIdToSend = replyTarget?.id || null;
      setText("");
      setImageFile(null);
      setReplyTarget(null);
      scrollToBottom(true);

      await sendMessagePayload(cleanText, imageUrl, replyIdToSend, tempId);
    } finally {
      setSending(false);
    }
  };

  const handleRetry = async (failedMsg: UiMessage) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === failedMsg.id ? { ...m, _localStatus: "pending" } : m))
    );
    await sendMessagePayload(
      failedMsg.body || "",
      failedMsg.image_url,
      failedMsg.reply_to || null,
      failedMsg.id
    );
  };

  const handleReact = async (msgId: string, emoji: string) => {
    if (!user) return;
    // Optimistic toggle
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== msgId) return m;
        const current = m.reactions || [];
        const exists = current.some((r) => r.user_id === user.id && r.emoji === emoji);
        return {
          ...m,
          reactions: exists
            ? current.filter((r) => !(r.user_id === user.id && r.emoji === emoji))
            : [...current, { message_id: msgId, user_id: user.id, emoji }],
        };
      })
    );

    const res = await fetch(`/api/chat/messages/${msgId}/react`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ emoji }),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => null);
      showToast(json?.error || "Could not react", "error");
    }
  };

  const handlePinToggle = async (msg: UiMessage) => {
    const res = await fetch(`/api/chat/messages/${msg.id}/pin`, { method: "POST" });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      showToast(json.error || "Could not pin message", "error");
      return;
    }
    const pinned = Boolean(json.is_pinned);
    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, is_pinned: pinned } : m))
    );
    setPinnedMessage(pinned ? { ...msg, is_pinned: true } : null);
    setActionMsg(null);
    showToast(pinned ? "Message pinned" : "Message unpinned", "info");
  };

  const handleSoftDelete = async (msg: UiMessage) => {
    const res = await fetch(`/api/chat/messages/${msg.id}/delete`, { method: "POST" });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      showToast(json.error || "Could not delete message", "error");
      return;
    }
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msg.id
          ? { ...m, deleted_at: new Date().toISOString(), body: null, image_url: null, is_pinned: false }
          : m
      )
    );
    if (pinnedMessage?.id === msg.id) setPinnedMessage(null);
    setActionMsg(null);
    showToast("Message removed", "info");
  };

  const handleReport = async (msg: UiMessage) => {
    const res = await fetch(`/api/chat/messages/${msg.id}/report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Inappropriate content" }),
    });
    const json = await res.json();
    setActionMsg(null);
    if (!res.ok || !json.ok) {
      showToast(json.error || "Could not submit report", "error");
      return;
    }
    showToast("Message reported to moderators.", "success");
  };

  const handleToggleMuteUser = async (targetUserId: string, currentlyMuted: boolean) => {
    if (!roomId) return;
    const res = await fetch(`/api/chat/rooms/${roomId}/mute`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: targetUserId, minutes: currentlyMuted ? 0 : 60 }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      showToast(json.error || "Could not update mute", "error");
      return;
    }
    setMutedIds((prev) => {
      const next = new Set(prev);
      if (currentlyMuted) next.delete(targetUserId);
      else next.add(targetUserId);
      return next;
    });
    showToast(currentlyMuted ? "User unmuted" : "User muted for 1 hour", "info");
  };

  const handleJoinOrLeaveClan = async () => {
    if (!room || room.type !== "clan") return;
    const endpoint = isMember
      ? `/api/chat/rooms/${room.id}/leave`
      : `/api/chat/rooms/${room.id}/join`;
    const res = await fetch(endpoint, { method: "POST" });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      showToast(json.error || "Action failed", "error");
      return;
    }
    if (isMember) {
      showToast("Left clan.", "info");
      router.push("/chats");
    } else {
      showToast("Joined clan!", "success");
      await loadRoom();
    }
  };

  const jumpToMessage = (msgId: string) => {
    const el = document.getElementById(`msg-${msgId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  if (loading) {
    return (
      <AppShell hideHeader noPadding>
        <div className="p-4 space-y-3">
          <Skeleton className="h-14 w-full rounded-2xl" />
          <Skeleton className="h-16 w-2/3 rounded-2xl" />
          <Skeleton className="ml-auto h-16 w-2/3 rounded-2xl" />
          <Skeleton className="h-16 w-1/2 rounded-2xl" />
        </div>
      </AppShell>
    );
  }

  if (errorMsg || !room) {
    return (
      <AppShell>
        <div className="rounded-2xl border border-rose-200 bg-white p-6 text-center space-y-3">
          <AlertCircle className="mx-auto h-8 w-8 text-[#c8102e]" />
          <EmptyState
            title="Cannot open chat room"
            description={errorMsg || "You may not have access to this room."}
          />
          <div className="flex justify-center gap-2">
            <Link
              href="/chats"
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center"
            >
              Back to Chats
            </Link>
            <button
              type="button"
              onClick={() => void loadRoom()}
              className="min-h-[44px] px-4 rounded-xl bg-[#c8102e] text-xs font-bold text-white inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
          </div>
        </div>
      </AppShell>
    );
  }

  const latestPinned =
    pinnedMessage ||
    [...messages].reverse().find((m) => m.is_pinned && !m.deleted_at) ||
    null;

  return (
    <AppShell hideHeader noPadding>
      <div className="flex h-[calc(100dvh-65px)] flex-col bg-[#f5f6f8]">
        {/* Room Header */}
        <div className="flex items-center justify-between gap-2 bg-[#c8102e] px-3 py-2.5 text-white shadow pt-safe shrink-0">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href="/chats"
              aria-label="Back to Chats"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white hover:bg-white/15"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-extrabold text-white">
                {room.name}
              </h1>
              <p className="flex items-center gap-1.5 text-[11px] text-white/85 truncate">
                <Users className="h-3 w-3 shrink-0" />
                <span>{members.length} members</span>
                <span>•</span>
                <span>{readOnlyReason || getRoomTypeLabel(room.type)}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {room.type === "clan" && !isMember && (
              <button
                type="button"
                onClick={() => void handleJoinOrLeaveClan()}
                className="min-h-[38px] rounded-full bg-white px-3.5 text-xs font-extrabold text-[#c8102e]"
              >
                Join
              </button>
            )}
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Room options"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-white hover:bg-white/15"
            >
              <MoreVertical className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Pinned Message Bar */}
        {latestPinned && (
          <button
            type="button"
            onClick={() => jumpToMessage(latestPinned.id)}
            className="flex items-center gap-2 border-b border-red-200 bg-red-50 px-3.5 py-2 text-left text-xs text-slate-800 shrink-0 hover:bg-red-100/60"
          >
            <Pin className="h-3.5 w-3.5 shrink-0 text-[#c8102e]" />
            <p className="truncate flex-1">
              <span className="font-bold text-[#c8102e]">Pinned:</span>{" "}
              {latestPinned.body || "Pinned photo"}
            </p>
          </button>
        )}

        {/* Messages Scroll Area */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="relative flex-1 overflow-y-auto px-3.5 py-3 space-y-1.5"
        >
          {hasMore && (
            <div className="flex justify-center pb-2">
              <button
                type="button"
                disabled={loadingOlder}
                onClick={() => void handleLoadOlder()}
                className="min-h-[36px] rounded-full border border-slate-200 bg-white px-4 text-[11px] font-bold text-slate-600 shadow-2xs"
              >
                {loadingOlder ? "Loading older..." : "Load older messages"}
              </button>
            </div>
          )}

          {messages.length === 0 ? (
            <EmptyState
              title="No messages yet"
              description="Start the conversation or check back for updates!"
            />
          ) : (
            messages.map((msg, idx) => {
              const prev = idx > 0 ? messages[idx - 1] : null;
              const msgDate = formatDateSeparator(msg.created_at);
              const prevDate = prev ? formatDateSeparator(prev.created_at) : null;
              const showDateSep = msgDate !== prevDate;

              const groupedWithPrev = Boolean(
                !showDateSep &&
                  prev &&
                  prev.kind !== "system" &&
                  msg.kind !== "system" &&
                  !prev.deleted_at &&
                  !msg.deleted_at &&
                  prev.sender_id &&
                  prev.sender_id === msg.sender_id
              );

              return (
                <React.Fragment key={msg.id}>
                  {showDateSep && (
                    <div className="flex justify-center py-2">
                      <span className="rounded-full bg-slate-200/75 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                        {msgDate}
                      </span>
                    </div>
                  )}
                  <ChatBubble
                    message={msg}
                    currentUserId={user?.id}
                    isOwn={Boolean(user && msg.sender_id === user.id)}
                    isModerator={isModerator}
                    groupedWithPrev={groupedWithPrev}
                    canReport={canReport}
                    onOpenActions={setActionMsg}
                    onReact={(id, emoji) => void handleReact(id, emoji)}
                    onJumpToMessage={jumpToMessage}
                    onOpenImage={setLightboxUrl}
                    onRetry={(m) => void handleRetry(m)}
                  />
                </React.Fragment>
              );
            })
          )}
          <div ref={listEndRef} />
        </div>

        {showNewMsgPill && (
          <div className="flex justify-center pb-1.5 bg-transparent">
            <button
              type="button"
              onClick={() => scrollToBottom(true)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-slate-900 px-3.5 text-xs font-bold text-white shadow-md"
            >
              <ArrowDown className="h-3.5 w-3.5" />
              New messages
            </button>
          </div>
        )}

        {/* Keyboard-aware Input Bar OR Read-Only / Closed / Muted Banner */}
        <div className="border-t border-slate-200 bg-white px-3 py-2.5 shrink-0 pb-safe">
          {!canWrite ? (
            <div className="flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-slate-100 px-4 text-xs font-bold text-slate-600 text-center">
              <ShieldAlert className="h-4 w-4 text-[#c8102e] shrink-0" />
              <span>{readOnlyReason || "You cannot send messages here"}</span>
            </div>
          ) : (
            <form onSubmit={handleSend} className="space-y-2">
              {replyTarget && (
                <div className="flex items-center justify-between gap-2 rounded-xl border-l-2 border-[#c8102e] bg-slate-50 px-3 py-1.5 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-[#c8102e] truncate">
                      Replying to {replyTarget.sender?.name || "Member"}
                    </p>
                    <p className="truncate text-slate-600">
                      {replyTarget.body || "Photo"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyTarget(null)}
                    aria-label="Cancel reply"
                    className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {imageFile && (
                <div className="flex items-center justify-between rounded-xl bg-slate-100 px-3 py-1.5 text-xs text-slate-700">
                  <span className="truncate">{imageFile.name}</span>
                  <button
                    type="button"
                    onClick={() => setImageFile(null)}
                    aria-label="Remove image"
                    className="ml-2 text-slate-400 hover:text-slate-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2">
                <label
                  aria-label="Attach image"
                  className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900"
                >
                  <ImageIcon className="h-5 w-5" />
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                    className="sr-only"
                  />
                </label>

                <input
                  type="text"
                  maxLength={1000}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={
                    slowModeLeft > 0
                      ? `Slow mode (${slowModeLeft}s)...`
                      : "Message room..."
                  }
                  aria-label="Message input"
                  className="flex-1 min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#c8102e] focus:outline-none"
                />

                <button
                  type="submit"
                  disabled={
                    sending || slowModeLeft > 0 || (!text.trim() && !imageFile)
                  }
                  aria-label="Send message"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#c8102e] text-white hover:bg-[#a50d26] disabled:opacity-40"
                >
                  {slowModeLeft > 0 ? (
                    <span className="text-xs font-extrabold tabular-nums">
                      {slowModeLeft}
                    </span>
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Message Actions BottomSheet */}
      <BottomSheet
        open={Boolean(actionMsg)}
        onClose={() => setActionMsg(null)}
        title="Message Actions"
      >
        {actionMsg && (
          <div className="space-y-3 pb-2">
            {/* Quick Emoji Reaction Picker */}
            <div className="flex items-center justify-around rounded-2xl bg-slate-50 border border-slate-200 p-2">
              {CHAT_REACTION_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    void handleReact(actionMsg.id, emoji);
                    setActionMsg(null);
                  }}
                  className="h-11 w-11 rounded-xl text-xl hover:bg-white transition flex items-center justify-center"
                >
                  {emoji}
                </button>
              ))}
            </div>

            <div className="space-y-1.5 text-sm font-bold">
              {canWrite && (
                <button
                  type="button"
                  onClick={() => {
                    setReplyTarget(actionMsg);
                    setActionMsg(null);
                  }}
                  className="flex min-h-[46px] w-full items-center gap-3 rounded-2xl px-3.5 text-slate-800 hover:bg-slate-100"
                >
                  <Reply className="h-4 w-4 text-[#c8102e]" />
                  <span>Reply</span>
                </button>
              )}

              {actionMsg.body && (
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(actionMsg.body || "");
                    showToast("Copied message", "success");
                    setActionMsg(null);
                  }}
                  className="flex min-h-[46px] w-full items-center gap-3 rounded-2xl px-3.5 text-slate-800 hover:bg-slate-100"
                >
                  <Copy className="h-4 w-4 text-slate-500" />
                  <span>Copy Text</span>
                </button>
              )}

              {isModerator && (
                <button
                  type="button"
                  onClick={() => void handlePinToggle(actionMsg)}
                  className="flex min-h-[46px] w-full items-center gap-3 rounded-2xl px-3.5 text-slate-800 hover:bg-slate-100"
                >
                  <Pin className="h-4 w-4 text-[#c8102e]" />
                  <span>{actionMsg.is_pinned ? "Unpin Message" : "Pin Message"}</span>
                </button>
              )}

              {(actionMsg.sender_id === user?.id || isModerator) && (
                <button
                  type="button"
                  onClick={() => void handleSoftDelete(actionMsg)}
                  className="flex min-h-[46px] w-full items-center gap-3 rounded-2xl px-3.5 text-[#c8102e] hover:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Delete Message</span>
                </button>
              )}

              {canReport && actionMsg.sender_id !== user?.id && (
                <button
                  type="button"
                  onClick={() => void handleReport(actionMsg)}
                  className="flex min-h-[46px] w-full items-center gap-3 rounded-2xl px-3.5 text-amber-700 hover:bg-amber-50"
                >
                  <Flag className="h-4 w-4" />
                  <span>Report Message</span>
                </button>
              )}
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Room Info & Members Sheet ("...") */}
      <BottomSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title={room.name}
      >
        <div className="space-y-4 pb-3">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1">
            <p className="font-extrabold uppercase tracking-wider text-[#c8102e] flex items-center gap-1.5">
              <Info className="h-3.5 w-3.5" />
              {getRoomTypeLabel(room.type)}
            </p>
            <p className="text-slate-700">{room.description || "FanZone room"}</p>
          </div>

          {room.type === "clan" && isMember && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                void handleJoinOrLeaveClan();
              }}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 text-xs font-extrabold text-[#c8102e]"
            >
              <LogOut className="h-4 w-4" />
              Leave Clan
            </button>
          )}

          <section>
            <h4 className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
              Members ({members.length})
            </h4>
            <div className="space-y-2 max-h-[44vh] overflow-y-auto pr-1">
              {members.map((m) => {
                const memberMuted = mutedIds.has(m.user_id);
                const canMuteThis =
                  isModerator && m.user_id !== user?.id && m.member_role !== "admin";
                return (
                  <div
                    key={m.user_id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 p-2.5"
                  >
                    <Link
                      href={`/profile/${m.user_id}`}
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 min-w-0"
                    >
                      <Avatar
                        src={m.user?.avatar_url}
                        name={m.user?.name}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {m.user?.name || "Member"}
                        </p>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          {m.user?.role && <RoleBadge role={m.user.role} />}
                          {m.member_role === "admin" && (
                            <span className="text-[10px] font-bold text-amber-700">
                              • Mod
                            </span>
                          )}
                        </div>
                      </div>
                    </Link>

                    {canMuteThis && (
                      <button
                        type="button"
                        onClick={() => void handleToggleMuteUser(m.user_id, memberMuted)}
                        className={`min-h-[34px] rounded-full px-3 text-[11px] font-bold inline-flex items-center gap-1 ${
                          memberMuted
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-rose-100 text-[#c8102e]"
                        }`}
                      >
                        {memberMuted ? (
                          <>
                            <Check className="h-3 w-3" />
                            Unmute
                          </>
                        ) : (
                          <>
                            <VolumeX className="h-3 w-3" />
                            Mute 1h
                          </>
                        )}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </BottomSheet>

      {/* Inline Image Lightbox */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="Close preview"
            className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white"
          >
            <X className="h-5 w-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxUrl}
            alt="Full attachment"
            className="max-h-[85dvh] max-w-full rounded-2xl object-contain"
          />
        </div>
      )}
    </AppShell>
  );
}

export default function ChatRoomPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-[#f5f6f8] p-4 max-w-[430px] mx-auto">
          <Skeleton className="h-96 w-full rounded-2xl" />
        </div>
      }
    >
      <ChatRoomContent />
    </Suspense>
  );
}
