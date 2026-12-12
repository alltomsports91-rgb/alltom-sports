"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Image as ImageIcon, Pin, Send, Users, X } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ChatBubble } from "@/components/chat/ChatBubble";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import type { ChatRoom, Message } from "@/lib/types";
import { isAdminRole, isSupabaseConfigured } from "@/lib/utils";

function ChatRoomContent() {
  const params = useParams<{ roomId: string }>();
  const roomId = params?.roomId;

  const { user, profile } = useApp();
  const { showToast } = useToast();
  const supabase = createClient();

  const [room, setRoom] = useState<ChatRoom | null>(null);
  const [memberCount, setMemberCount] = useState(0);
  const [isMember, setIsMember] = useState(true);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);

  const [text, setText] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);

  const listEndRef = useRef<HTMLDivElement>(null);
  const isAdmin = isAdminRole(profile?.role);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      listEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 60);
  }, []);

  const loadRoom = useCallback(async () => {
    if (!roomId || !isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [{ data: roomRow }, { count: members }, { data: msgRows }] =
        await Promise.all([
          supabase.from("chat_rooms").select("*").eq("id", roomId).single(),
          supabase
            .from("room_members")
            .select("*", { count: "exact", head: true })
            .eq("room_id", roomId),
          supabase
            .from("messages")
            .select("*, sender:profiles(*)")
            .eq("room_id", roomId)
            .order("created_at", { ascending: true })
            .limit(100),
        ]);

      setRoom(roomRow as ChatRoom | null);
      setMemberCount(members ?? 0);
      setMessages((msgRows as Message[]) || []);

      if (user) {
        const { data: memRow } = await supabase
          .from("room_members")
          .select("room_id")
          .eq("room_id", roomId)
          .eq("user_id", user.id)
          .maybeSingle();
        setIsMember(Boolean(memRow));
      }

      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          `fz-chat-seen-${roomId}`,
          new Date().toISOString()
        );
      }
      scrollToBottom();
    } finally {
      setLoading(false);
    }
  }, [roomId, scrollToBottom, supabase, user]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadRoom();
    }, 0);
    return () => clearTimeout(t);
  }, [loadRoom]);

  // Realtime messages subscription filtered by room_id
  useEffect(() => {
    if (!roomId || !isSupabaseConfigured()) return;
    const channel = supabase
      .channel(`room-messages-${roomId}`)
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
            .select("*, sender:profiles(*)")
            .eq("id", inserted.id)
            .single();
          if (!data) return;
          setMessages((prev) => {
            if (prev.some((m) => m.id === data.id)) return prev;
            return [...prev, data as Message];
          });
          if (typeof window !== "undefined") {
            window.localStorage.setItem(
              `fz-chat-seen-${roomId}`,
              new Date().toISOString()
            );
          }
          scrollToBottom();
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
              m.id === updated.id ? { ...m, is_pinned: updated.is_pinned } : m
            )
          );
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "messages",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          const deletedId = (payload.old as { id?: string })?.id;
          if (deletedId) {
            setMessages((prev) => prev.filter((m) => m.id !== deletedId));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomId, scrollToBottom, supabase]);

  const pinnedMessage = useMemo(() => {
    const pinned = messages.filter((m) => m.is_pinned);
    return pinned[pinned.length - 1] || null;
  }, [messages]);

  const handleJoin = async () => {
    if (!user || !roomId) return;
    const { error } = await supabase
      .from("room_members")
      .insert({ room_id: roomId, user_id: user.id });
    if (error) {
      showToast(error.message, "error");
      return;
    }
    setIsMember(true);
    setMemberCount((c) => c + 1);
    showToast("Joined room!", "success");
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !roomId) return;
    if (!text.trim() && !imageFile) return;

    setSending(true);
    try {
      if (!isMember) {
        await supabase
          .from("room_members")
          .upsert({ room_id: roomId, user_id: user.id });
        setIsMember(true);
      }

      let imageUrl: string | null = null;
      if (imageFile) {
        if (imageFile.size > 5 * 1024 * 1024) {
          showToast("Image must be under 5 MB.", "error");
          return;
        }
        const ext = imageFile.name.split(".").pop() || "jpg";
        const path = `chat/${roomId}/${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("posts")
          .upload(path, imageFile, { upsert: false });
        if (upErr) {
          showToast(upErr.message, "error");
          return;
        }
        const { data: pub } = supabase.storage.from("posts").getPublicUrl(path);
        imageUrl = pub.publicUrl;
      }

      const { data: inserted, error } = await supabase
        .from("messages")
        .insert({
          room_id: roomId,
          sender_id: user.id,
          body: text.trim() || null,
          image_url: imageUrl,
        })
        .select("*, sender:profiles(*)")
        .single();

      if (error) {
        showToast(error.message, "error");
        return;
      }

      setMessages((prev) =>
        prev.some((m) => m.id === inserted.id) ? prev : [...prev, inserted as Message]
      );
      setText("");
      setImageFile(null);
      scrollToBottom();
    } finally {
      setSending(false);
    }
  };

  const handlePinToggle = async (msg: Message) => {
    if (!isAdmin) return;
    const nextPinned = !msg.is_pinned;
    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, is_pinned: nextPinned } : m))
    );
    const { error } = await supabase
      .from("messages")
      .update({ is_pinned: nextPinned })
      .eq("id", msg.id);
    if (error) {
      showToast(error.message, "error");
    } else {
      showToast(nextPinned ? "Message pinned" : "Message unpinned", "info");
    }
  };

  const handleDelete = async (msgId: string) => {
    setMessages((prev) => prev.filter((m) => m.id !== msgId));
    const { error } = await supabase.from("messages").delete().eq("id", msgId);
    if (error) {
      showToast(error.message, "error");
      loadRoom();
    }
  };

  return (
    <AppShell hideHeader noPadding>
      <div className="flex h-[calc(100dvh-65px)] flex-col">
        {/* Room Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 bg-[#0b1120] px-3.5 py-2.5 pt-safe">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href="/chats"
              aria-label="Back to Chats"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-slate-800"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-extrabold text-white">
                {room?.name || "Chat Room"}
              </h1>
              <p className="flex items-center gap-1 text-[11px] text-slate-400">
                <Users className="h-3 w-3" />
                {memberCount} members
              </p>
            </div>
          </div>

          {!isMember && (
            <button
              type="button"
              onClick={handleJoin}
              className="min-h-[36px] rounded-xl bg-emerald-500 px-3 text-xs font-extrabold text-slate-950"
            >
              Join
            </button>
          )}
        </div>

        {/* Pinned Message Banner */}
        {pinnedMessage && (
          <div className="flex items-center gap-2 border-b border-orange-500/30 bg-orange-950/30 px-3.5 py-2 text-xs text-orange-200">
            <Pin className="h-3.5 w-3.5 shrink-0 text-orange-400" />
            <p className="truncate flex-1">
              <span className="font-bold">Pinned:</span>{" "}
              {pinnedMessage.body || "Pinned image"}
            </p>
          </div>
        )}

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-3">
          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-12 w-2/3" />
              <Skeleton className="ml-auto h-12 w-2/3" />
              <Skeleton className="h-12 w-1/2" />
            </div>
          ) : messages.length === 0 ? (
            <EmptyState
              title="Say hello!"
              description="No messages in this room yet. Kick off the discussion."
            />
          ) : (
            messages.map((msg) => (
              <ChatBubble
                key={msg.id}
                message={msg}
                isOwn={Boolean(user && msg.sender_id === user.id)}
                isAdmin={isAdmin}
                onPinToggle={handlePinToggle}
                onDelete={handleDelete}
              />
            ))
          )}
          <div ref={listEndRef} />
        </div>

        {/* Input Bar */}
        <form
          onSubmit={handleSend}
          className="border-t border-slate-800 bg-[#0b1120] px-3 py-2.5 space-y-2"
        >
          {imageFile && (
            <div className="flex items-center justify-between rounded-xl bg-slate-800 px-3 py-1.5 text-xs text-slate-200">
              <span className="truncate">{imageFile.name}</span>
              <button
                type="button"
                onClick={() => setImageFile(null)}
                aria-label="Remove image"
                className="ml-2 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="flex items-center gap-2">
            <label
              aria-label="Attach image"
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-2xl border border-slate-700 bg-[#101726] text-slate-300 hover:text-white"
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
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Message room..."
              aria-label="Message input"
              className="flex-1 min-h-[44px] rounded-2xl border border-slate-700 bg-[#101726] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
            />

            <button
              type="submit"
              disabled={sending || (!text.trim() && !imageFile)}
              aria-label="Send message"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}

export default function ChatRoomPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-[#070b14] p-4 max-w-[430px] mx-auto">
          <Skeleton className="h-96 w-full rounded-3xl" />
        </div>
      }
    >
      <ChatRoomContent />
    </Suspense>
  );
}
