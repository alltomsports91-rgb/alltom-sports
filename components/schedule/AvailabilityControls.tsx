"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  BellRing,
  CheckCircle2,
  Clock,
  MessageSquare,
  RefreshCw,
  Users,
  XCircle,
} from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  canSeeAvailability,
  canSendNudge,
  canSetAvailability,
  normalizeRole,
} from "@/lib/permissions";
import { formatTimeAgo } from "@/lib/utils";
import type { Match, MatchAvailability, Profile } from "@/lib/types";

export interface TeamAvailabilityGroup {
  teamId: string;
  teamName: string;
  not_playing: { player: Profile; availability: MatchAvailability }[];
  no_reply: { player: Profile }[];
  playing: { player: Profile; availability: MatchAvailability }[];
}

export function buildTeamAvailabilityGroups(
  match: Match,
  rows: MatchAvailability[],
  players: Profile[],
  viewer: Profile | null
): TeamAvailabilityGroup[] {
  if (!viewer || !canSeeAvailability(viewer.role)) return [];

  const role = normalizeRole(viewer.role);
  const teamEntries: { id: string; name: string }[] = [];

  if (role === "organizer") {
    teamEntries.push(
      { id: match.home_team_id, name: match.home_team?.name ?? "Home" },
      { id: match.away_team_id, name: match.away_team?.name ?? "Away" }
    );
  } else if (role === "coach" && viewer.team_id) {
    if (viewer.team_id === match.home_team_id) {
      teamEntries.push({
        id: match.home_team_id,
        name: match.home_team?.name ?? "Your Team",
      });
    } else if (viewer.team_id === match.away_team_id) {
      teamEntries.push({
        id: match.away_team_id,
        name: match.away_team?.name ?? "Your Team",
      });
    }
  }

  const byPlayer = new Map<string, MatchAvailability>();
  for (const r of rows) {
    if (r.match_id === match.id) byPlayer.set(r.player_id, r);
  }

  return teamEntries.map(({ id: tid, name }) => {
    const squad = players.filter((p) => p.team_id === tid && normalizeRole(p.role) === "player");
    const not_playing: { player: Profile; availability: MatchAvailability }[] = [];
    const no_reply: { player: Profile }[] = [];
    const playing: { player: Profile; availability: MatchAvailability }[] = [];

    for (const p of squad) {
      const r = byPlayer.get(p.id);
      if (!r) no_reply.push({ player: p });
      else if (r.status === "not_playing") not_playing.push({ player: p, availability: r });
      else playing.push({ player: p, availability: r });
    }

    return { teamId: tid, teamName: name, not_playing, no_reply, playing };
  });
}

interface AvailabilityBarProps {
  match: Match;
  profile: Profile | null;
  myRow: MatchAvailability | null;
  groups: TeamAvailabilityGroup[];
  isFutureKickoff: boolean;
  saving: boolean;
  onSetStatus: (
    match: Match,
    status: "playing" | "not_playing",
    reason?: string
  ) => void;
  onOpenReasonSheet: (match: Match) => void;
  onOpenRosterSheet: (match: Match, teamId?: string) => void;
}

export function AvailabilityBar({
  match,
  profile,
  myRow,
  groups,
  isFutureKickoff,
  saving,
  onSetStatus,
  onOpenReasonSheet,
  onOpenRosterSheet,
}: AvailabilityBarProps) {
  if (!profile) return null;

  const isPlayer = canSetAvailability(profile.role);
  const canViewSummary = canSeeAvailability(profile.role);

  // Fans see NO availability controls and NO availability data
  if (!isPlayer && !canViewSummary) return null;

  if (isPlayer) {
    const isMyTeam =
      Boolean(profile.team_id) &&
      (profile.team_id === match.home_team_id || profile.team_id === match.away_team_id);
    if (!isMyTeam) return null;

    // After kickoff or completed: read-only final status
    if (match.status !== "upcoming" || !isFutureKickoff) {
      return (
        <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Final Availability
          </span>
          {myRow?.status === "playing" ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Playing
            </span>
          ) : myRow?.status === "not_playing" ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2.5 py-1 text-[11px] font-bold text-[#c8102e]">
              <XCircle className="w-3.5 h-3.5" />
              Not playing{myRow.reason ? ` (${myRow.reason})` : ""}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-500">
              No response
            </span>
          )}
        </div>
      );
    }

    const myStatus = myRow?.status ?? null;

    return (
      <div className="mt-3 pt-3 border-t border-slate-100 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold text-slate-800">
            Are you playing?
          </span>
          {!myStatus ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-700">
              <Clock className="w-3 h-3" />
              Response needed
            </span>
          ) : myStatus === "not_playing" && myRow?.reason ? (
            <span className="text-[11px] font-semibold text-[#c8102e] truncate max-w-[170px]">
              Reason: {myRow.reason}
            </span>
          ) : (
            <span className="text-[11px] font-bold text-emerald-700">
              Confirmed
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => onSetStatus(match, "playing")}
            className={`min-h-[44px] rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition active:scale-[0.98] ${
              myStatus === "playing"
                ? "bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-200"
                : "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            Playing
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => onOpenReasonSheet(match)}
            className={`min-h-[44px] rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition active:scale-[0.98] ${
              myStatus === "not_playing"
                ? "bg-[#c8102e] text-white shadow-sm ring-2 ring-rose-200"
                : "bg-rose-50 text-[#c8102e] border border-rose-200 hover:bg-rose-100"
            }`}
          >
            <XCircle className="w-4 h-4" />
            Not playing
          </button>
        </div>
      </div>
    );
  }

  // Coach / Organizer summary pills on upcoming matches
  if (match.status !== "upcoming" || groups.length === 0) return null;

  return (
    <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
      {groups.map((g) => (
        <button
          key={g.teamId}
          type="button"
          onClick={() => onOpenRosterSheet(match, g.teamId)}
          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 hover:border-[#c8102e]/40 hover:bg-rose-50/30 text-left flex items-center justify-between gap-2 transition"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Users className="w-4 h-4 text-[#c8102e] shrink-0" />
            <div className="min-w-0">
              {groups.length > 1 && (
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 truncate">
                  {g.teamName}
                </p>
              )}
              <p className="text-xs font-bold text-slate-800 tabular-nums truncate">
                <span className="text-emerald-700">{g.playing.length} playing</span>
                {" · "}
                <span className="text-[#c8102e]">{g.not_playing.length} out</span>
                {" · "}
                <span className="text-amber-700">{g.no_reply.length} no reply</span>
              </p>
            </div>
          </div>
          <span className="text-[11px] font-extrabold text-[#c8102e] shrink-0">
            Availability →
          </span>
        </button>
      ))}
    </div>
  );
}

const PRESET_REASONS = ["Injury", "Travel", "Personal", "Illness", "Other"];

export function NotPlayingReasonSheet({
  match,
  open,
  saving,
  onClose,
  onConfirm,
}: {
  match: Match | null;
  open: boolean;
  saving: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [selectedPreset, setSelectedPreset] = useState("Injury");
  const [customReason, setCustomReason] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalReason =
      selectedPreset === "Other"
        ? customReason.trim() || "Other"
        : customReason.trim() || selectedPreset;
    onConfirm(finalReason.slice(0, 140));
    setCustomReason("");
  };

  return (
    <BottomSheet open={open} onClose={onClose} title="Not playing this match">
      <form onSubmit={handleSubmit} className="space-y-4 pb-2">
        <p className="text-xs text-slate-600">
          Let your coach and organizer know why you&apos;re unavailable for{" "}
          <span className="font-bold text-slate-900">
            {match?.home_team?.name ?? "Home"} vs {match?.away_team?.name ?? "Away"}
          </span>
          .
        </p>

        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
            Reason (optional)
          </label>
          <div className="flex gap-2 flex-wrap">
            {PRESET_REASONS.map((reason) => (
              <button
                key={reason}
                type="button"
                onClick={() => {
                  setSelectedPreset(reason);
                  if (reason !== "Other") setCustomReason("");
                }}
                className={`min-h-[40px] px-3.5 rounded-full text-xs font-bold transition ${
                  selectedPreset === reason && (!customReason.trim() || reason === "Other")
                    ? "bg-[#c8102e] text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {reason}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
            Additional details (up to 140 chars)
          </label>
          <input
            type="text"
            value={customReason}
            onChange={(e) => setCustomReason(e.target.value)}
            maxLength={140}
            placeholder="e.g. Ankle sprain, returning next week..."
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#c8102e]"
          />
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[44px] rounded-xl bg-slate-100 text-slate-700 font-bold text-sm"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 min-h-[44px] rounded-xl bg-[#c8102e] text-white font-bold text-sm disabled:opacity-50"
          >
            {saving ? "Saving..." : "Confirm Not Playing"}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}

export function SquadAvailabilitySheet({
  match,
  initialTeamId,
  viewerRole,
  open,
  onClose,
  onNudgeSent,
  onNudgeError,
}: {
  match: Match | null;
  initialTeamId?: string;
  viewerRole?: string | null;
  open: boolean;
  onClose: () => void;
  onNudgeSent?: (msg: string) => void;
  onNudgeError?: (msg: string) => void;
}) {
  const router = useRouter();
  const [groups, setGroups] = useState<TeamAvailabilityGroup[]>([]);
  const [activeTeamId, setActiveTeamId] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [nudgingId, setNudgingId] = useState<string | null>(null);
  const [openingDmId, setOpeningDmId] = useState<string | null>(null);

  const isCoach = canSendNudge(viewerRole);

  const handleMessagePlayer = async (playerId: string) => {
    if (!isCoach) return;
    setOpeningDmId(playerId);
    try {
      const res = await fetch("/api/chat/dm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ player_id: playerId }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        onNudgeError?.(json.error || "Could not open DM.");
        return;
      }
      onClose();
      router.push(`/chats/${json.room_id}`);
    } catch {
      onNudgeError?.("Network error opening DM.");
    } finally {
      setOpeningDmId(null);
    }
  };

  const fetchGroups = useCallback(async () => {
    if (!match || !open) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/matches/${match.id}/availability`);
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error || "Could not load availability.");
        return;
      }
      const fetched = (json.groups as TeamAvailabilityGroup[]) || [];
      setGroups(fetched);
      if (fetched.length > 0) {
        const preferred =
          initialTeamId && fetched.some((g) => g.teamId === initialTeamId)
            ? initialTeamId
            : fetched[0].teamId;
        setActiveTeamId(preferred);
      }
    } catch {
      setErrorMsg("Network error loading squad availability.");
    } finally {
      setLoading(false);
    }
  }, [initialTeamId, match, open]);

  useEffect(() => {
    if (!open || !match) return;
    const t = setTimeout(() => {
      void fetchGroups();
    }, 0);
    return () => clearTimeout(t);
  }, [fetchGroups, match, open]);

  const handleNudge = async (playerId: string, playerName: string) => {
    if (!match || !isCoach) return;
    setNudgingId(playerId);
    try {
      const res = await fetch(`/api/matches/${match.id}/nudge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ player_id: playerId }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        onNudgeError?.(json.error || "Could not send nudge.");
        return;
      }
      onNudgeSent?.(
        json.deduped
          ? `Already nudged ${playerName} moments ago.`
          : `Nudge sent to ${playerName}!`
      );
    } catch {
      onNudgeError?.("Network error sending nudge.");
    } finally {
      setNudgingId(null);
    }
  };

  const activeGroup =
    groups.find((g) => g.teamId === activeTeamId) ?? groups[0] ?? null;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={
        match
          ? `Availability • ${match.home_team?.name ?? "Home"} vs ${
              match.away_team?.name ?? "Away"
            }`
          : "Availability"
      }
    >
      <div className="space-y-4 pb-3">
        {loading ? (
          <div className="space-y-2.5">
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-14 w-full rounded-xl" />
            <Skeleton className="h-14 w-full rounded-xl" />
          </div>
        ) : errorMsg ? (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-center space-y-2">
            <AlertCircle className="w-6 h-6 text-[#c8102e] mx-auto" />
            <p className="text-xs font-semibold text-slate-700">{errorMsg}</p>
            <button
              type="button"
              onClick={() => void fetchGroups()}
              className="min-h-[40px] px-4 rounded-xl bg-[#c8102e] text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
          </div>
        ) : !activeGroup ? (
          <EmptyState
            title="No squad players found"
            description="Players assigned to participating teams will appear here."
          />
        ) : (
          <>
            {groups.length > 1 && (
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-100">
                {groups.map((g) => (
                  <button
                    key={g.teamId}
                    type="button"
                    onClick={() => setActiveTeamId(g.teamId)}
                    className={`min-h-[40px] px-2.5 rounded-xl text-xs font-bold truncate transition ${
                      activeGroup.teamId === g.teamId
                        ? "bg-white text-[#c8102e] shadow-xs"
                        : "text-slate-600"
                    }`}
                  >
                    {g.teamName}
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-100">
                <p className="text-lg font-extrabold text-[#c8102e] tabular-nums">
                  {activeGroup.not_playing.length}
                </p>
                <p className="text-[10px] font-bold text-[#c8102e] uppercase">Not playing</p>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-100">
                <p className="text-lg font-extrabold text-amber-700 tabular-nums">
                  {activeGroup.no_reply.length}
                </p>
                <p className="text-[10px] font-bold text-amber-700 uppercase">No reply</p>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-100">
                <p className="text-lg font-extrabold text-emerald-700 tabular-nums">
                  {activeGroup.playing.length}
                </p>
                <p className="text-[10px] font-bold text-emerald-700 uppercase">Playing</p>
              </div>
            </div>

            {isCoach && (
              <Link
                href="/chats"
                onClick={onClose}
                className="w-full min-h-[44px] rounded-xl bg-slate-900 text-white text-xs font-extrabold flex items-center justify-center gap-2 hover:bg-slate-800 transition"
              >
                <MessageSquare className="w-4 h-4" />
                Post to team chat
              </Link>
            )}

            {/* 1. Not playing */}
            <section>
              <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-[#c8102e] mb-2">
                Not playing ({activeGroup.not_playing.length})
              </h4>
              {activeGroup.not_playing.length === 0 ? (
                <p className="text-xs text-slate-400">No absences reported.</p>
              ) : (
                <div className="space-y-2">
                  {activeGroup.not_playing.map(({ player, availability }) => (
                    <div
                      key={player.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-rose-50/70 border border-rose-100"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar src={player.avatar_url} name={player.name} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {player.name}
                            </p>
                            {player.shirt_number !== null &&
                              player.shirt_number !== undefined && (
                                <span className="text-[10px] font-bold text-slate-500 tabular-nums">
                                  #{player.shirt_number}
                                </span>
                              )}
                            {player.position && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white text-slate-600">
                                {player.position}
                              </span>
                            )}
                          </div>
                          {availability.reason && (
                            <p className="text-[11px] font-semibold text-[#c8102e] truncate">
                              {availability.reason}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] font-semibold text-slate-400">
                          {formatTimeAgo(availability.responded_at)}
                        </span>
                        {isCoach && (
                          <button
                            type="button"
                            disabled={openingDmId === player.id}
                            onClick={() => void handleMessagePlayer(player.id)}
                            aria-label={`Message ${player.name}`}
                            className="min-h-[34px] px-2.5 rounded-full bg-white border border-rose-200 text-[10px] font-extrabold text-[#c8102e] hover:bg-rose-50 inline-flex items-center gap-1"
                          >
                            <MessageSquare className="w-3 h-3" />
                            Message
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* 2. No reply yet */}
            <section>
              <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700 mb-2">
                No reply yet ({activeGroup.no_reply.length})
              </h4>
              {activeGroup.no_reply.length === 0 ? (
                <p className="text-xs text-slate-400">Everyone on the squad responded.</p>
              ) : (
                <div className="space-y-2">
                  {activeGroup.no_reply.map(({ player }) => (
                    <div
                      key={player.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-amber-50/50 border border-amber-100"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar src={player.avatar_url} name={player.name} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {player.name}
                            </p>
                            {player.shirt_number !== null &&
                              player.shirt_number !== undefined && (
                                <span className="text-[10px] font-bold text-slate-500 tabular-nums">
                                  #{player.shirt_number}
                                </span>
                              )}
                            {player.position && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white text-slate-600">
                                {player.position}
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-amber-700 font-semibold">
                            Response needed
                          </p>
                        </div>
                      </div>

                      {isCoach && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={nudgingId === player.id}
                            onClick={() => void handleNudge(player.id, player.name)}
                            className="min-h-[36px] px-3 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-extrabold inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <BellRing className="w-3 h-3" />
                            {nudgingId === player.id ? "..." : "Nudge"}
                          </button>
                          <button
                            type="button"
                            disabled={openingDmId === player.id}
                            onClick={() => void handleMessagePlayer(player.id)}
                            aria-label={`Message ${player.name}`}
                            className="min-h-[36px] px-2.5 rounded-full bg-white border border-slate-200 text-slate-700 hover:border-[#c8102e] text-[11px] font-extrabold inline-flex items-center gap-1"
                          >
                            <MessageSquare className="w-3 h-3" />
                            Message
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* 3. Playing */}
            <section>
              <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 mb-2">
                Playing ({activeGroup.playing.length})
              </h4>
              {activeGroup.playing.length === 0 ? (
                <p className="text-xs text-slate-400">No players confirmed yet.</p>
              ) : (
                <div className="space-y-2">
                  {activeGroup.playing.map(({ player, availability }) => (
                    <div
                      key={player.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-100"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar src={player.avatar_url} name={player.name} size="sm" />
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {player.name}
                          </p>
                          {player.shirt_number !== null &&
                            player.shirt_number !== undefined && (
                              <span className="text-[10px] font-bold text-slate-500 tabular-nums">
                                #{player.shirt_number}
                              </span>
                            )}
                          {player.position && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white text-slate-600">
                              {player.position}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] font-semibold text-emerald-700">
                          {formatTimeAgo(availability.responded_at)}
                        </span>
                        {isCoach && (
                          <button
                            type="button"
                            disabled={openingDmId === player.id}
                            onClick={() => void handleMessagePlayer(player.id)}
                            aria-label={`Message ${player.name}`}
                            className="min-h-[34px] px-2.5 rounded-full bg-white border border-emerald-200 text-[10px] font-extrabold text-emerald-800 hover:bg-emerald-50 inline-flex items-center gap-1"
                          >
                            <MessageSquare className="w-3 h-3" />
                            Message
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </BottomSheet>
  );
}
