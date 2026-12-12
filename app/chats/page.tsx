"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Lock,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import { getRoomTypeLabel, isRoomOpen } from "@/lib/chatPermissions";
import { normalizeRole } from "@/lib/permissions";
import type { ChatRoom, Team } from "@/lib/types";
import { formatTimeAgo, isSupabaseConfigured } from "@/lib/utils";

interface EnrichedChatRoom extends ChatRoom {
  joined: boolean;
  memberRole: "admin" | "member" | "read_only" | null;
  memberCount: number;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
}

function getMonogram(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "FZ";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export default function ChatsPage() {
  const router = useRouter();
  const { user, profile } = useApp();
  const { showToast } = useToast();
  const supabase = createClient();

  const [tab, setTab] = useState<"mine" | "discover">("mine");
  const [search, setSearch] = useState("");
  const [rooms, setRooms] = useState<EnrichedChatRoom[]>([]);
  const [discoverClans, setDiscoverClans] = useState<EnrichedChatRoom[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [followsSet, setFollowsSet] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number | null>(null);

  // Create clan sheet
  const [createOpen, setCreateOpen] = useState(false);
  const [clanName, setClanName] = useState("");
  const [clanTopic, setClanTopic] = useState("");
  const [clanDesc, setClanDesc] = useState("");
  const [clanPublic, setClanPublic] = useState(true);
  const [clanTeamId, setClanTeamId] = useState("");
  const [creating, setCreating] = useState(false);

  const role = normalizeRole(profile?.role);

  useEffect(() => {
    const t = setTimeout(() => setNowMs(Date.now()), 0);
    return () => clearTimeout(t);
  }, []);

  const loadRooms = useCallback(async (silent = false) => {
    if (!user || !isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    if (!silent) {
      setLoading(true);
      setErrorMsg(null);
    }
    try {
      const res = await fetch("/api/chat/rooms");
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error || "Could not load chat rooms.");
        return;
      }
      setRooms((json.rooms as EnrichedChatRoom[]) || []);
      setDiscoverClans((json.discoverClans as EnrichedChatRoom[]) || []);
      setTeams((json.teams as Team[]) || []);
      setFollowsSet(new Set((json.followsTeamIds as string[]) || []));
    } catch {
      setErrorMsg("Network error loading chats.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadRooms(false);
    }, 0);
    return () => clearTimeout(t);
  }, [loadRooms]);

  useEffect(() => {
    if (!isSupabaseConfigured() || !user) return;
    const channel = supabase
      .channel("chats_list_live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "messages" },
        () => {
          void loadRooms(true);
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "room_members" },
        () => {
          void loadRooms(true);
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [loadRooms, supabase, user]);

  const handleJoinClan = async (roomId: string) => {
    const res = await fetch(`/api/chat/rooms/${roomId}/join`, { method: "POST" });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      showToast(json.error || "Could not join clan", "error");
      return;
    }
    showToast("Joined clan!", "success");
    await loadRooms(true);
    router.push(`/chats/${roomId}`);
  };

  const handleToggleFollowTeam = async (teamId: string) => {
    const res = await fetch(`/api/chat/teams/${teamId}/follow`, { method: "POST" });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      showToast(json.error || "Could not update team follow", "error");
      return;
    }
    showToast(
      json.following ? "Subscribed to team announcements!" : "Unfollowed team.",
      "info"
    );
    await loadRooms(true);
  };

  const handleCreateClan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clanName.trim() || creating) return;
    setCreating(true);
    try {
      const res = await fetch("/api/chat/clans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: clanName.trim(),
          topic: clanTopic.trim(),
          description: clanDesc.trim(),
          is_public: clanPublic,
          team_id: clanTeamId || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        showToast(json.error || "Could not create clan", "error");
        return;
      }
      showToast(`Created clan "${clanName.trim()}"!`, "success");
      setCreateOpen(false);
      setClanName("");
      setClanTopic("");
      setClanDesc("");
      await loadRooms(true);
      if (json.room?.id) {
        router.push(`/chats/${json.room.id}`);
      }
    } finally {
      setCreating(false);
    }
  };

  const matchesSearch = useCallback(
    (r: EnrichedChatRoom) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        r.name.toLowerCase().includes(q) ||
        (r.description || "").toLowerCase().includes(q) ||
        (r.lastMessage || "").toLowerCase().includes(q)
      );
    },
    [search]
  );

  const groupedSections = useMemo(() => {
    const filtered = rooms
      .filter(matchesSearch)
      .sort(
        (a, b) =>
          new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
      );

    const official = filtered.filter((r) => r.type === "official");
    const myTeam = filtered.filter((r) =>
      role === "fan"
        ? false
        : r.type === "team" ||
          r.type === "dm" ||
          (r.type === "team_announce" && (role === "coach" || role === "player" || role === "organizer"))
    );
    const fanTeamAnnounce = filtered.filter(
      (r) => role === "fan" && r.type === "team_announce"
    );
    const matches = filtered.filter((r) => r.type === "match");
    const clans = filtered.filter((r) => r.type === "clan");
    const coachesDesk = filtered.filter((r) => r.type === "coaches_desk");

    const sections: { key: string; title: string; items: EnrichedChatRoom[] }[] = [];
    if (official.length > 0) {
      sections.push({ key: "official", title: "Pinned • Official Updates", items: official });
    }
    if (myTeam.length > 0) {
      sections.push({
        key: "my_team",
        title: role === "organizer" ? "Club Teams" : "My Team",
        items: myTeam,
      });
    }
    if (fanTeamAnnounce.length > 0) {
      sections.push({
        key: "team_announce",
        title: "Team Announcements",
        items: fanTeamAnnounce,
      });
    }
    if (matches.length > 0) {
      sections.push({ key: "matches", title: "Matches", items: matches });
    }
    if (clans.length > 0) {
      sections.push({ key: "clans", title: "Clans", items: clans });
    }
    if (coachesDesk.length > 0) {
      sections.push({ key: "coaches_desk", title: "Coaches Desk", items: coachesDesk });
    }
    return sections;
  }, [matchesSearch, role, rooms]);

  const filteredDiscoverClans = useMemo(
    () => discoverClans.filter(matchesSearch),
    [discoverClans, matchesSearch]
  );

  const renderRoomCard = (room: EnrichedChatRoom, isDiscover = false) => {
    const windowState =
      room.type === "match" ? isRoomOpen(room, nowMs ?? undefined) : { open: true, reason: null };

    const tintBg =
      room.type === "official" || room.type === "team_announce"
        ? "bg-rose-50 text-[#c8102e]"
        : room.type === "coaches_desk"
        ? "bg-purple-50 text-purple-700"
        : "bg-slate-100 text-slate-800";

    const roleHint =
      room.type === "team_announce" && role !== "coach"
        ? "Read-only"
        : room.type === "official" && role !== "organizer"
        ? "Read-only"
        : room.type === "team" && role === "organizer"
        ? "Observer"
        : room.type === "match"
        ? windowState.open
          ? "Open"
          : windowState.reason === "closed"
          ? "Closed"
          : "Opens 2h pre-kickoff"
        : null;

    return (
      <div
        key={room.id}
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
      >
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            {room.avatar_url ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={room.avatar_url}
                alt={room.name}
                className="h-11 w-11 rounded-xl object-cover bg-slate-100 border border-slate-200 shrink-0"
              />
            ) : (
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xs font-black tracking-tight ${tintBg}`}
              >
                {room.type === "coaches_desk" ? (
                  <Shield className="h-5 w-5" />
                ) : (
                  getMonogram(room.name)
                )}
              </div>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="truncate text-sm font-extrabold text-slate-900">
                  {room.name}
                </h3>
                {!room.is_public && room.type === "clan" && (
                  <Lock className="h-3 w-3 text-slate-400 shrink-0" />
                )}
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                {getRoomTypeLabel(room.type)}
                {room.memberCount > 0 ? ` • ${room.memberCount} members` : ""}
                {roleHint ? ` • ${roleHint}` : ""}
              </p>
            </div>
          </div>

          {isDiscover ? (
            <button
              type="button"
              onClick={() => void handleJoinClan(room.id)}
              className="min-h-[38px] shrink-0 rounded-full bg-[#c8102e] px-4 text-xs font-extrabold text-white hover:bg-[#a50d26] transition"
            >
              Join
            </button>
          ) : (
            <Link
              href={`/chats/${room.id}`}
              className="min-h-[38px] shrink-0 rounded-full bg-[#c8102e] px-3.5 text-xs font-extrabold text-white hover:bg-[#a50d26] inline-flex items-center transition"
            >
              Open chat ›
            </Link>
          )}
        </div>

        <div className="space-y-1 border-t border-slate-100 pt-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#c8102e]">
              {room.type === "official" || room.type === "team_announce"
                ? "Announcements"
                : room.type === "match"
                ? "Match Day Chat"
                : "Latest"}
            </span>
            <span className="text-[10px] text-slate-400 shrink-0">
              {formatTimeAgo(room.lastMessageAt)}
            </span>
          </div>

          <p className="text-xs text-slate-700 line-clamp-1 break-words">
            {room.lastMessage}
          </p>

          {!isDiscover && room.unreadCount > 0 && (
            <p className="text-[11px] font-extrabold text-[#c8102e] pt-0.5 tabular-nums">
              {room.unreadCount} new {room.unreadCount === 1 ? "message" : "messages"}
            </p>
          )}
        </div>
      </div>
    );
  };

  return (
    <AppShell>
      <div className="space-y-4 pb-4">
        {/* Header block matching reference Community design */}
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-2xl font-black tracking-tight text-slate-900">
              Community
            </h1>
            <p className="text-xs text-slate-500">
              Teams, match rooms &amp; supporter conversations
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-full bg-[#c8102e] px-3.5 text-xs font-extrabold text-white hover:bg-[#a50d26] shadow-xs"
          >
            <Plus className="h-4 w-4" />
            New clan
          </button>
        </div>

        {/* Search input */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search teams, matches, clans or members"
            aria-label="Search chat rooms"
            className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#c8102e] focus:outline-none"
          />
        </div>

        {/* Pill Tabs matching screenshot */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("mine")}
            className={`min-h-[40px] rounded-full px-5 text-xs font-extrabold transition ${
              tab === "mine"
                ? "bg-[#c8102e] text-white shadow-xs"
                : "border border-slate-200 bg-white text-slate-700 hover:border-slate-300"
            }`}
          >
            My Rooms
          </button>
          <button
            type="button"
            onClick={() => setTab("discover")}
            className={`min-h-[40px] rounded-full px-5 text-xs font-extrabold transition ${
              tab === "discover"
                ? "bg-[#c8102e] text-white shadow-xs"
                : "border border-slate-200 bg-white text-slate-700 hover:border-slate-300"
            }`}
          >
            Discover
          </button>
        </div>

        {loading ? (
          <CardListSkeleton count={4} />
        ) : errorMsg ? (
          <div className="rounded-2xl border border-rose-200 bg-white p-5 text-center space-y-2">
            <AlertCircle className="mx-auto h-7 w-7 text-[#c8102e]" />
            <p className="text-xs font-semibold text-slate-700">{errorMsg}</p>
            <button
              type="button"
              onClick={() => void loadRooms(false)}
              className="min-h-[40px] px-4 rounded-xl bg-[#c8102e] text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        ) : tab === "mine" ? (
          groupedSections.length === 0 ? (
            <EmptyState
              icon={<MessageCircle className="h-6 w-6" />}
              title="No matching rooms"
              description="Try clearing your search or explore public clans in Discover."
              action={
                <button
                  type="button"
                  onClick={() => setTab("discover")}
                  className="min-h-[42px] rounded-full bg-[#c8102e] px-5 text-xs font-extrabold text-white"
                >
                  Explore Discover
                </button>
              }
            />
          ) : (
            <div className="space-y-5">
              {groupedSections.map((sec) => (
                <section key={sec.key} className="space-y-2.5">
                  <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    {sec.title}
                  </h2>
                  <div className="space-y-3">
                    {sec.items.map((room) => renderRoomCard(room, false))}
                  </div>
                </section>
              ))}
            </div>
          )
        ) : (
          <div className="space-y-5">
            <section className="space-y-2.5">
              <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                Public Clans to Join
              </h2>
              {filteredDiscoverClans.length === 0 ? (
                <EmptyState
                  icon={<Users className="h-6 w-6" />}
                  title="You've joined all public clans"
                  description="Create your own fan clan using the + New clan button above!"
                />
              ) : (
                <div className="space-y-3">
                  {filteredDiscoverClans.map((room) => renderRoomCard(room, true))}
                </div>
              )}
            </section>

            {role === "fan" && teams.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  Follow Teams for Announcements
                </h2>
                <div className="space-y-2">
                  {teams.map((t) => {
                    const isFollowing =
                      followsSet.has(t.id) || profile?.team_id === t.id;
                    return (
                      <div
                        key={t.id}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={t.logo_url || "/images/team-strikers.svg"}
                            alt={t.name}
                            className="h-10 w-10 rounded-xl object-cover bg-slate-100 border border-slate-200 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 truncate">
                              {t.name}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Receive coach announcements
                            </p>
                          </div>
                        </div>
                        {profile?.team_id === t.id ? (
                          <span className="rounded-full bg-slate-100 px-3 py-1.5 text-[11px] font-bold text-slate-600">
                            Favorite
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleToggleFollowTeam(t.id)}
                            className={`min-h-[38px] rounded-full px-4 text-xs font-extrabold transition ${
                              isFollowing
                                ? "border border-slate-200 bg-slate-100 text-slate-800"
                                : "bg-[#c8102e] text-white"
                            }`}
                          >
                            {isFollowing ? "Following" : "Follow"}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      {/* + New Clan BottomSheet */}
      <BottomSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create a Fan Clan"
      >
        <form onSubmit={handleCreateClan} className="space-y-3.5 pb-2">
          <div>
            <label htmlFor="clan-name" className="mb-1 block text-xs font-semibold text-slate-600">
              Clan Name
            </label>
            <input
              id="clan-name"
              type="text"
              required
              maxLength={60}
              placeholder="e.g. Match Day Chants"
              value={clanName}
              onChange={(e) => setClanName(e.target.value)}
              className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="clan-topic" className="mb-1 block text-xs font-semibold text-slate-600">
              Topic (optional)
            </label>
            <input
              id="clan-topic"
              type="text"
              maxLength={60}
              placeholder="e.g. Stadium atmosphere, Fantasy picks..."
              value={clanTopic}
              onChange={(e) => setClanTopic(e.target.value)}
              className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="clan-team" className="mb-1 block text-xs font-semibold text-slate-600">
              Linked Team (optional)
            </label>
            <select
              id="clan-team"
              value={clanTeamId}
              onChange={(e) => setClanTeamId(e.target.value)}
              className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900"
            >
              <option value="">All Teams / Open Community</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="clan-desc" className="mb-1 block text-xs font-semibold text-slate-600">
              Description
            </label>
            <textarea
              id="clan-desc"
              rows={2}
              value={clanDesc}
              onChange={(e) => setClanDesc(e.target.value)}
              placeholder="What is this clan about?"
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900"
            />
          </div>

          <label className="flex min-h-[44px] items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-800">
            <span>Public clan (visible in Discover)</span>
            <input
              type="checkbox"
              checked={clanPublic}
              onChange={(e) => setClanPublic(e.target.checked)}
              className="h-5 w-5 accent-[#c8102e]"
            />
          </label>

          <button
            type="submit"
            disabled={creating}
            className="w-full min-h-[48px] rounded-2xl bg-[#c8102e] text-sm font-extrabold text-white disabled:opacity-50"
          >
            {creating ? "Creating..." : "Create Clan"}
          </button>
        </form>
      </BottomSheet>
    </AppShell>
  );
}
