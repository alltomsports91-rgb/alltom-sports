"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Hash, MessageCircle, Plus, Search, Shield, Users } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import type { ChatRoom, Team } from "@/lib/types";
import { formatTimeAgo, isAdminRole, isSupabaseConfigured } from "@/lib/utils";

interface RoomListItem extends ChatRoom {
  lastMessage?: string;
  lastMessageAt?: string;
  unreadCount: number;
  joined: boolean;
}

export default function ChatsPage() {
  const { user, profile } = useApp();
  const { showToast } = useToast();
  const supabase = createClient();

  const [tab, setTab] = useState<"team" | "clan">("team");
  const [search, setSearch] = useState("");
  const [rooms, setRooms] = useState<RoomListItem[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState<"clan" | "team">("clan");
  const [newTeamId, setNewTeamId] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newPublic, setNewPublic] = useState(true);
  const [creating, setCreating] = useState(false);

  const isAdmin = isAdminRole(profile?.role);

  const loadRooms = useCallback(async () => {
    if (!user || !isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [
        { data: roomRows },
        { data: memberRows },
        { data: msgRows },
        { data: teamRows },
      ] = await Promise.all([
        supabase
          .from("chat_rooms")
          .select("*, team:teams(*)")
          .order("created_at", { ascending: true }),
        supabase
          .from("room_members")
          .select("room_id")
          .eq("user_id", user.id),
        supabase
          .from("messages")
          .select("room_id, body, image_url, created_at")
          .order("created_at", { ascending: false })
          .limit(200),
        supabase.from("teams").select("*").order("name"),
      ]);

      const joinedIds = new Set(
        ((memberRows as { room_id: string }[]) || []).map((m) => m.room_id)
      );
      const msgs = (msgRows as {
        room_id: string;
        body: string | null;
        image_url: string | null;
        created_at: string;
      }[]) || [];

      const built: RoomListItem[] = ((roomRows as ChatRoom[]) || []).map((r) => {
        const roomMsgs = msgs.filter((m) => m.room_id === r.id);
        const latest = roomMsgs[0];
        let lastSeen = 0;
        if (typeof window !== "undefined") {
          const saved = window.localStorage.getItem(`fz-chat-seen-${r.id}`);
          lastSeen = saved ? new Date(saved).getTime() : 0;
        }
        const unreadCount = joinedIds.has(r.id)
          ? roomMsgs.filter(
              (m) => new Date(m.created_at).getTime() > lastSeen
            ).length
          : 0;

        return {
          ...r,
          joined: joinedIds.has(r.id),
          lastMessage: latest
            ? latest.body || (latest.image_url ? "Sent an image" : "")
            : r.description || "No messages yet",
          lastMessageAt: latest?.created_at || r.created_at,
          unreadCount: lastSeen === 0 ? 0 : unreadCount,
        };
      });

      setRooms(built);
      setTeams((teamRows as Team[]) || []);
    } finally {
      setLoading(false);
    }
  }, [supabase, user]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadRooms();
    }, 0);
    return () => clearTimeout(t);
  }, [loadRooms]);

  const handleJoin = async (roomId: string) => {
    if (!user) return;
    const { error } = await supabase
      .from("room_members")
      .insert({ room_id: roomId, user_id: user.id });
    if (error) {
      showToast(error.message, "error");
      return;
    }
    showToast("Joined room!", "success");
    await loadRooms();
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newName.trim()) return;
    const resolvedType = isAdmin ? newType : "clan";
    setCreating(true);
    try {
      const { data: room, error } = await supabase
        .from("chat_rooms")
        .insert({
          name: newName.trim(),
          type: resolvedType,
          team_id: newTeamId || null,
          description: newDesc.trim(),
          is_public: newPublic,
          created_by: user.id,
        })
        .select()
        .single();

      if (error) {
        showToast(error.message, "error");
        return;
      }

      await supabase
        .from("room_members")
        .insert({ room_id: room.id, user_id: user.id });

      showToast(`Created ${resolvedType} room "${newName.trim()}"!`, "success");
      setCreateOpen(false);
      setNewName("");
      setNewDesc("");
      setTab(resolvedType);
      await loadRooms();
    } finally {
      setCreating(false);
    }
  };

  const filtered = useMemo(() => {
    return rooms.filter((r) => {
      const matchesTab = r.type === tab;
      const matchesSearch =
        !search.trim() ||
        r.name.toLowerCase().includes(search.toLowerCase()) ||
        (r.description || "").toLowerCase().includes(search.toLowerCase());
      return matchesTab && matchesSearch;
    });
  }, [rooms, search, tab]);

  const joinedRooms = filtered.filter((r) => r.joined);
  const discoverRooms = filtered.filter((r) => !r.joined);

  return (
    <AppShell>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-white">
              Chats
            </h1>
            <p className="text-xs text-slate-400">
              Team lockers & supporter clans
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl bg-emerald-500 px-3.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
          >
            <Plus className="h-4 w-4" />
            New
          </button>
        </div>

        {/* Tabs: Teams | Clans */}
        <div className="grid grid-cols-2 rounded-2xl border border-slate-800 bg-[#101726] p-1">
          <button
            type="button"
            onClick={() => setTab("team")}
            className={`min-h-[42px] rounded-xl text-xs font-bold transition ${
              tab === "team"
                ? "bg-emerald-500 text-slate-950"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Teams
          </button>
          <button
            type="button"
            onClick={() => setTab("clan")}
            className={`min-h-[42px] rounded-xl text-xs font-bold transition ${
              tab === "clan"
                ? "bg-emerald-500 text-slate-950"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Clans
          </button>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${tab === "team" ? "team rooms" : "clans"}...`}
            aria-label="Search chat rooms"
            className="w-full min-h-[44px] rounded-2xl border border-slate-800 bg-[#101726] pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
          />
        </div>

        {loading ? (
          <CardListSkeleton count={4} />
        ) : (
          <div className="space-y-5">
            {/* Joined Rooms */}
            <section className="space-y-2.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Your Rooms
              </h2>
              {joinedRooms.length === 0 ? (
                <EmptyState
                  icon={<MessageCircle className="h-6 w-6" />}
                  title={`No joined ${tab} rooms`}
                  description="Join a room from Discover below or create a new clan!"
                />
              ) : (
                <div className="space-y-2.5">
                  {joinedRooms.map((room) => (
                    <Link
                      key={room.id}
                      href={`/chats/${room.id}`}
                      className="flex items-center gap-3 rounded-3xl border border-slate-800 bg-[#101726] p-3.5 transition hover:border-emerald-500/40"
                    >
                      {room.team?.logo_url ? (
                        <img
                          src={room.team.logo_url}
                          alt={room.name}
                          className="h-12 w-12 shrink-0 rounded-2xl object-cover bg-slate-900"
                        />
                      ) : (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
                          {room.type === "team" ? (
                            <Shield className="h-5 w-5" />
                          ) : (
                            <Hash className="h-5 w-5" />
                          )}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="truncate text-sm font-bold text-white">
                            {room.name}
                          </h3>
                          <span className="shrink-0 text-[10px] text-slate-500">
                            {room.lastMessageAt
                              ? formatTimeAgo(room.lastMessageAt)
                              : ""}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2">
                          <p className="truncate text-xs text-slate-400">
                            {room.lastMessage}
                          </p>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[9px] font-bold uppercase text-slate-300">
                              {room.type}
                            </span>
                            {room.unreadCount > 0 && (
                              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-500 px-1.5 text-[10px] font-black text-slate-950">
                                {room.unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>

            {/* Discover Section */}
            {discoverRooms.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Discover
                </h2>
                <div className="space-y-2.5">
                  {discoverRooms.map((room) => (
                    <div
                      key={room.id}
                      className="flex items-center justify-between gap-3 rounded-3xl border border-slate-800/80 bg-[#101726]/70 p-3.5"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-800 text-orange-400">
                          <Users className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-bold text-white">
                            {room.name}
                          </h3>
                          <p className="truncate text-xs text-slate-400">
                            {room.description || "Community fan room"}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleJoin(room.id)}
                        className="min-h-[40px] shrink-0 rounded-xl bg-emerald-500 px-4 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
                      >
                        Join
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      {/* Create Clan / Team Room Sheet */}
      <BottomSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Chat Room"
      >
        <form onSubmit={handleCreateRoom} className="space-y-3.5">
          {isAdmin && (
            <div>
              <label className="mb-1 block text-xs text-slate-400">Room Type</label>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as "clan" | "team")}
                className="w-full min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-3 text-sm text-white"
              >
                <option value="clan">Fan Clan</option>
                <option value="team">Official Team Room (Admin)</option>
              </select>
            </div>
          )}

          <div>
            <label htmlFor="room-name" className="mb-1 block text-xs text-slate-400">
              Room Name
            </label>
            <input
              id="room-name"
              type="text"
              required
              placeholder="Matchday Watch Party"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-3.5 text-sm text-white"
            />
          </div>

          <div>
            <label htmlFor="room-team" className="mb-1 block text-xs text-slate-400">
              Linked Team (optional)
            </label>
            <select
              id="room-team"
              value={newTeamId}
              onChange={(e) => setNewTeamId(e.target.value)}
              className="w-full min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-3.5 text-sm text-white"
            >
              <option value="">All Teams / Open</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="room-desc" className="mb-1 block text-xs text-slate-400">
              Topic / Description
            </label>
            <textarea
              id="room-desc"
              rows={2}
              placeholder="Pre-game hype, tactics & watch parties"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              className="w-full rounded-2xl border border-slate-700 bg-[#070b14] p-3 text-sm text-white"
            />
          </div>

          <label className="flex items-center justify-between rounded-2xl border border-slate-800 bg-[#070b14] px-3.5 py-2.5 text-xs text-slate-200">
            <span>Public room (visible in Discover)</span>
            <input
              type="checkbox"
              checked={newPublic}
              onChange={(e) => setNewPublic(e.target.checked)}
              className="h-4 w-4 accent-emerald-400"
            />
          </label>

          <button
            type="submit"
            disabled={creating}
            className="w-full min-h-[48px] rounded-2xl bg-emerald-500 text-sm font-extrabold text-slate-950 disabled:opacity-50"
          >
            {creating ? "Creating..." : "Create Room"}
          </button>
        </form>
      </BottomSheet>
    </AppShell>
  );
}
