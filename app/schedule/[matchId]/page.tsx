"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AlertCircle, Calendar, Clock, MapPin, MessageCircle, RefreshCw, ShieldAlert, Trophy } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { ScoreboardHeader } from "@/components/schedule/match-detail/ScoreboardHeader";
import { SummaryTab } from "@/components/schedule/match-detail/SummaryTab";
import { TimelineTab } from "@/components/schedule/match-detail/TimelineTab";
import { StatsTab } from "@/components/schedule/match-detail/StatsTab";
import { PlayersTab } from "@/components/schedule/match-detail/PlayersTab";
import { FansTab } from "@/components/schedule/match-detail/FansTab";
import { enrichCompletedMatchData } from "@/components/schedule/match-detail/fallbackData";
import {
  AvailabilityBar,
  buildTeamAvailabilityGroups,
  NotPlayingReasonSheet,
  SquadAvailabilitySheet,
} from "@/components/schedule/AvailabilityControls";
import { CardListSkeleton, Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import {
  canEditTeamData,
  canModerateChat,
  canSeeAvailability,
  canSetAvailability,
} from "@/lib/permissions";
import { isRoomOpen } from "@/lib/chatPermissions";
import type {
  ChatRoom,
  LineupPlayer,
  Match,
  MatchAvailability,
  MatchComment,
  MatchEvent,
  MatchRating,
  MatchTeamStats,
  MatchVote,
  PlayerStat,
  Post,
  Profile,
} from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/utils";

type MatchTabKey = "summary" | "timeline" | "stats" | "players" | "fans";

const TABS: { key: MatchTabKey; label: string }[] = [
  { key: "summary", label: "Summary" },
  { key: "timeline", label: "Timeline" },
  { key: "stats", label: "Stats" },
  { key: "players", label: "Players" },
  { key: "fans", label: "Fans" },
];

function isValidTab(val: string): val is MatchTabKey {
  return TABS.some((t) => t.key === val);
}

function MatchDetailSkeleton() {
  return (
    <div className="space-y-4">
      <div className="bg-[#b72a32]/90 px-4 py-6 space-y-4">
        <div className="flex justify-between">
          <Skeleton className="h-6 w-20 bg-white/25" />
          <Skeleton className="h-6 w-24 bg-white/25" />
        </div>
        <div className="flex items-center justify-between gap-4">
          <Skeleton className="h-14 w-14 rounded-full bg-white/25" />
          <Skeleton className="h-10 w-24 rounded-xl bg-white/25" />
          <Skeleton className="h-14 w-14 rounded-full bg-white/25" />
        </div>
      </div>
      <div className="px-3.5 space-y-4">
        <Skeleton className="h-12 w-full rounded-2xl" />
        <CardListSkeleton count={3} />
      </div>
    </div>
  );
}

function MatchDetailContent() {
  const params = useParams<{ matchId: string }>();
  const router = useRouter();
  const matchId = params.matchId;

  const { user, profile, loading: authLoading } = useApp();
  const { showToast } = useToast();
  const supabase = createClient();

  const [activeTab, setActiveTab] = useState<MatchTabKey>("summary");
  const [match, setMatch] = useState<Match | null>(null);
  const [events, setEvents] = useState<MatchEvent[]>([]);
  const [teamStats, setTeamStats] = useState<MatchTeamStats[]>([]);
  const [playerStats, setPlayerStats] = useState<PlayerStat[]>([]);
  const [lineups, setLineups] = useState<LineupPlayer[]>([]);
  const [ratings, setRatings] = useState<MatchRating[]>([]);
  const [votes, setVotes] = useState<MatchVote[]>([]);
  const [moments, setMoments] = useState<Post[]>([]);
  const [comments, setComments] = useState<MatchComment[]>([]);
  const [availabilityRows, setAvailabilityRows] = useState<MatchAvailability[]>([]);
  const [players, setPlayers] = useState<Profile[]>([]);
  const [matchRoom, setMatchRoom] = useState<ChatRoom | null>(null);
  const [resultSheetOpen, setResultSheetOpen] = useState(false);
  const [resultHomeScore, setResultHomeScore] = useState("2");
  const [resultAwayScore, setResultAwayScore] = useState("1");
  const [resultSummary, setResultSummary] = useState("");
  const [savingResult, setSavingResult] = useState(false);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [availabilitySaving, setAvailabilitySaving] = useState(false);
  const [reasonSheetOpen, setReasonSheetOpen] = useState(false);
  const [rosterSheetTeamId, setRosterSheetTeamId] = useState<string | undefined>(undefined);
  const [rosterSheetOpen, setRosterSheetOpen] = useState(false);
  const [nowMs, setNowMs] = useState<number | null>(null);

  const allowEditTeamData = canEditTeamData(profile?.role);
  const allowModerateComments = canModerateChat(profile?.role);

  useEffect(() => {
    const t = setTimeout(() => setNowMs(Date.now()), 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login");
    }
  }, [authLoading, router, user]);

  useEffect(() => {
    const syncFromHash = () => {
      const h = window.location.hash.replace("#", "").toLowerCase();
      if (isValidTab(h)) {
        setActiveTab(h);
      }
    };
    const t = setTimeout(syncFromHash, 0);
    window.addEventListener("hashchange", syncFromHash);
    return () => {
      clearTimeout(t);
      window.removeEventListener("hashchange", syncFromHash);
    };
  }, []);

  const handleSelectTab = (tab: MatchTabKey) => {
    setActiveTab(tab);
    window.history.replaceState(null, "", `#${tab}`);
  };

  const loadMatchDetail = useCallback(
    async (silent = false) => {
      if (!isSupabaseConfigured() || !matchId) {
        setLoading(false);
        return;
      }
      if (!silent) {
        setLoading(true);
        setErrorMsg(null);
      }

      try {
        let matchRowData: Match | null = null;
        const { data: extMatchRow, error: extMatchErr } = await supabase
          .from("matches")
          .select(
            "*, home_team:teams!matches_home_team_id_fkey(*), away_team:teams!matches_away_team_id_fkey(*), player_of_match:profiles!matches_player_of_match_id_fkey(*)"
          )
          .eq("id", matchId)
          .single();

        if (extMatchRow) {
          matchRowData = extMatchRow as Match;
        } else {
          // Graceful fallback if match_stats columns are not migrated yet
          const { data: basicMatchRow, error: basicMatchErr } = await supabase
            .from("matches")
            .select(
              "*, home_team:teams!matches_home_team_id_fkey(*), away_team:teams!matches_away_team_id_fkey(*)"
            )
            .eq("id", matchId)
            .single();
          if (basicMatchErr || !basicMatchRow) {
            setErrorMsg(extMatchErr?.message || basicMatchErr?.message || "Match could not be loaded.");
            setMatch(null);
            return;
          }
          matchRowData = basicMatchRow as Match;
        }

        const allowAvailRead =
          canSeeAvailability(profile?.role) || canSetAvailability(profile?.role);

        const [
          { data: eventRows },
          { data: teamStatRows },
          { data: playerStatRows },
          { data: lineupRows },
          { data: ratingRows },
          { data: voteRows },
          { data: commentRows },
          { data: momentRows },
          { data: availRows },
          { data: playerProfiles },
          { data: roomRow },
        ] = await Promise.all([
          supabase
            .from("match_events")
            .select("*")
            .eq("match_id", matchId)
            .order("minute", { ascending: true }),
          supabase.from("match_team_stats").select("*").eq("match_id", matchId),
          supabase
            .from("player_stats")
            .select("*")
            .eq("match_id", matchId)
            .order("rating", { ascending: false }),
          supabase
            .from("lineups")
            .select("*")
            .eq("match_id", matchId)
            .order("is_starter", { ascending: false })
            .order("shirt_number", { ascending: true }),
          supabase.from("match_ratings").select("*").eq("match_id", matchId),
          supabase.from("match_votes").select("*").eq("match_id", matchId),
          supabase
            .from("match_comments")
            .select("*, author:profiles!match_comments_user_id_fkey(*)")
            .eq("match_id", matchId)
            .order("created_at", { ascending: false }),
          supabase
            .from("posts")
            .select("*, author:profiles!posts_author_id_fkey(*)")
            .eq("match_id", matchId)
            .order("created_at", { ascending: false })
            .limit(12),
          allowAvailRead
            ? supabase
                .from("match_availability")
                .select("*, player:profiles!match_availability_player_id_fkey(*)")
                .eq("match_id", matchId)
            : Promise.resolve({ data: [] }),
          supabase.from("profiles").select("*").eq("role", "player").order("name"),
          supabase
            .from("chat_rooms")
            .select("*")
            .eq("type", "match")
            .eq("match_id", matchId)
            .maybeSingle(),
        ]);

        const enriched = enrichCompletedMatchData({
          match: matchRowData,
          events: (eventRows as MatchEvent[]) || [],
          teamStats: (teamStatRows as MatchTeamStats[]) || [],
          playerStats: (playerStatRows as PlayerStat[]) || [],
          lineups: (lineupRows as LineupPlayer[]) || [],
          ratings: (ratingRows as MatchRating[]) || [],
          votes: (voteRows as MatchVote[]) || [],
        });

        setMatch(enriched.match);
        setEvents(enriched.events);
        setTeamStats(enriched.teamStats);
        setPlayerStats(enriched.playerStats);
        setLineups(enriched.lineups);
        setRatings(enriched.ratings);
        setVotes(enriched.votes);
        setComments((commentRows as MatchComment[]) || []);
        setMoments((momentRows as Post[]) || []);
        setAvailabilityRows((availRows as MatchAvailability[]) || []);
        setPlayers((playerProfiles as Profile[]) || []);
        setMatchRoom((roomRow as ChatRoom | null) ?? null);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Failed to load match details.");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [matchId, profile, supabase]
  );

  useEffect(() => {
    const t = setTimeout(() => {
      void loadMatchDetail(false);
    }, 0);
    return () => clearTimeout(t);
  }, [loadMatchDetail]);

  useEffect(() => {
    if (!isSupabaseConfigured() || !matchId) return;

    const channel = supabase
      .channel(`match_detail_${matchId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "match_votes",
          filter: `match_id=eq.${matchId}`,
        },
        () => {
          void loadMatchDetail(true);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "match_ratings",
          filter: `match_id=eq.${matchId}`,
        },
        () => {
          void loadMatchDetail(true);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "match_comments",
          filter: `match_id=eq.${matchId}`,
        },
        () => {
          void loadMatchDetail(true);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "match_availability",
          filter: `match_id=eq.${matchId}`,
        },
        () => {
          void loadMatchDetail(true);
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [loadMatchDetail, matchId, supabase]);

  const availabilityGroups = useMemo(
    () =>
      match ? buildTeamAvailabilityGroups(match, availabilityRows, players, profile) : [],
    [availabilityRows, match, players, profile]
  );

  const myAvailability = useMemo(
    () => availabilityRows.find((r) => r.player_id === user?.id) ?? null,
    [availabilityRows, user?.id]
  );

  const handleSetAvailability = async (
    targetMatch: Match,
    status: "playing" | "not_playing",
    reason?: string
  ) => {
    if (!user) return;
    const prevSnapshot = availabilityRows;
    const optimisticRow: MatchAvailability = {
      match_id: targetMatch.id,
      player_id: user.id,
      status,
      reason: status === "not_playing" ? reason || null : null,
      responded_at: new Date().toISOString(),
    };
    setAvailabilityRows((prev) => [
      ...prev.filter((r) => !(r.match_id === targetMatch.id && r.player_id === user.id)),
      optimisticRow,
    ]);
    setAvailabilitySaving(true);
    try {
      const res = await fetch(`/api/matches/${targetMatch.id}/availability`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, reason }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setAvailabilityRows(prevSnapshot);
        showToast(json.error || "Could not save response", "error");
        return;
      }

      setReasonSheetOpen(false);
      showToast("Response saved", "success");
      await loadMatchDetail(true);
    } catch {
      setAvailabilityRows(prevSnapshot);
      showToast("Network error saving response", "error");
    } finally {
      setAvailabilitySaving(false);
    }
  };

  if (loading || authLoading) {
    return <MatchDetailSkeleton />;
  }

  if (errorMsg || !match) {
    return (
      <div className="p-4">
        <div className="bg-white rounded-2xl border border-slate-100 p-6 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-[#b72a32] mx-auto" />
          <EmptyState
            title="Unable to load match"
            description={errorMsg || "This match may have been removed."}
          />
          <button
            type="button"
            onClick={() => void loadMatchDetail(false)}
            className="min-h-[44px] px-5 rounded-xl bg-[#b72a32] text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-4 h-4" />
            Retry
          </button>
        </div>
      </div>
    );
  }

  const isCompleted = match.status === "completed";

  const roomWindow = matchRoom
    ? isRoomOpen(matchRoom, nowMs ?? undefined)
    : { open: false, reason: "not_open_yet" as const };

  const handleSaveMatchResult = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allowEditTeamData) return;
    setSavingResult(true);
    try {
      const res = await fetch("/api/chat/match-result", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          match_id: match.id,
          home_score: Number(resultHomeScore) || 0,
          away_score: Number(resultAwayScore) || 0,
          summary: resultSummary.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        showToast(json.error || "Could not save result", "error");
        return;
      }
      showToast("Full-time result saved & posted to Match Chat!", "success");
      setResultSheetOpen(false);
      await loadMatchDetail(false);
    } finally {
      setSavingResult(false);
    }
  };

  const renderJoinMatchChat = () => {
    if (!matchRoom) return null;
    if (!roomWindow.open) {
      const hint =
        roomWindow.reason === "closed"
          ? "Chat closed"
          : "Opens 2 hours before kickoff";
      return (
        <button
          type="button"
          disabled
          title={hint}
          className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-100 px-4 text-xs font-bold text-slate-500 flex items-center justify-center gap-2 cursor-not-allowed"
        >
          <MessageCircle className="w-4 h-4" />
          <span>Join match chat • {hint}</span>
        </button>
      );
    }
    return (
      <Link
        href={`/chats/${matchRoom.id}`}
        className="w-full min-h-[44px] rounded-2xl bg-slate-900 text-white px-4 text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm hover:bg-slate-800 transition"
      >
        <MessageCircle className="w-4 h-4" />
        <span>Join match chat →</span>
      </Link>
    );
  };

  // Lightweight view for upcoming matches
  if (!isCompleted) {
    const dt = new Date(match.starts_at);
    return (
      <div className="pb-8">
        <ScoreboardHeader match={match} events={[]} />

        <div className="px-3.5 py-4 space-y-4">
          {renderJoinMatchChat()}

          {allowEditTeamData && (
            <button
              type="button"
              onClick={() => {
                setResultHomeScore("0");
                setResultAwayScore("0");
                setResultSummary(match.summary || "");
                setResultSheetOpen(true);
              }}
              className="w-full min-h-[44px] rounded-2xl bg-[#b72a32] text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm"
            >
              <Trophy className="w-4 h-4" />
              Record Full-Time Result
            </button>
          )}
          <section className="bg-white rounded-2xl border border-slate-100 p-4 shadow-sm space-y-3">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Upcoming Match Info
            </h2>

            <div className="divide-y divide-slate-100 text-xs">
              <div className="py-2.5 flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-500">
                  <Calendar className="w-4 h-4 text-[#b72a32]" />
                  Date
                </span>
                <span className="font-bold text-slate-900">
                  {dt.toLocaleDateString("en-US", {
                    weekday: "long",
                    month: "short",
                    day: "numeric",
                  })}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-500">
                  <Clock className="w-4 h-4 text-[#b72a32]" />
                  Kickoff
                </span>
                <span className="font-bold text-slate-900">
                  {dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-500">
                  <MapPin className="w-4 h-4 text-[#b72a32]" />
                  Venue
                </span>
                <span className="font-bold text-slate-900 text-right">{match.venue}</span>
              </div>
            </div>

            <AvailabilityBar
              match={match}
              profile={profile}
              myRow={myAvailability}
              groups={availabilityGroups}
              isFutureKickoff={
                nowMs !== null ? new Date(match.starts_at).getTime() > nowMs : true
              }
              saving={availabilitySaving}
              onSetStatus={handleSetAvailability}
              onOpenReasonSheet={() => setReasonSheetOpen(true)}
              onOpenRosterSheet={(_m, teamId) => {
                setRosterSheetTeamId(teamId);
                setRosterSheetOpen(true);
              }}
            />
          </section>

          <section className="rounded-2xl bg-white border border-slate-100 p-5 text-center space-y-1.5 shadow-sm">
            <ShieldAlert className="w-6 h-6 text-[#b72a32] mx-auto" />
            <p className="text-sm font-extrabold text-slate-900">
              Stats will appear after full time
            </p>
            <p className="text-xs text-slate-500">
              Timeline events, player ratings, and Fan Player of the Match voting unlock once
              this match finishes.
            </p>
          </section>
        </div>

        <NotPlayingReasonSheet
          match={match}
          open={reasonSheetOpen}
          saving={availabilitySaving}
          onClose={() => setReasonSheetOpen(false)}
          onConfirm={(reason) =>
            void handleSetAvailability(match, "not_playing", reason)
          }
        />

        <SquadAvailabilitySheet
          match={match}
          initialTeamId={rosterSheetTeamId}
          viewerRole={profile?.role}
          open={rosterSheetOpen}
          onClose={() => setRosterSheetOpen(false)}
          onNudgeSent={(msg) => showToast(msg, "success")}
          onNudgeError={(msg) => showToast(msg, "error")}
        />

        <BottomSheet
          open={resultSheetOpen}
          onClose={() => setResultSheetOpen(false)}
          title="Record Full-Time Result"
        >
          <form onSubmit={handleSaveMatchResult} className="space-y-3.5 pb-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1 truncate">
                  {match.home_team?.name ?? "Home"} Score
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={resultHomeScore}
                  onChange={(e) => setResultHomeScore(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-slate-50 border border-slate-200 px-3 text-center text-base font-extrabold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1 truncate">
                  {match.away_team?.name ?? "Away"} Score
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={resultAwayScore}
                  onChange={(e) => setResultAwayScore(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-slate-50 border border-slate-200 px-3 text-center text-base font-extrabold"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                Match Summary (optional)
              </label>
              <textarea
                rows={3}
                value={resultSummary}
                onChange={(e) => setResultSummary(e.target.value)}
                placeholder="Write full-time recap..."
                className="w-full rounded-xl bg-slate-50 border border-slate-200 p-3 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={savingResult}
              className="w-full min-h-[48px] rounded-2xl bg-[#b72a32] text-white text-sm font-extrabold disabled:opacity-50"
            >
              {savingResult ? "Saving..." : "Save Result & Notify Match Chat"}
            </button>
          </form>
        </BottomSheet>
      </div>
    );
  }

  return (
    <div className="pb-8">
      <ScoreboardHeader match={match} events={events} />

      {matchRoom && (
        <div className="bg-white border-b border-slate-100 px-3.5 py-2.5">
          {renderJoinMatchChat()}
        </div>
      )}

      {/* Sticky 5-tab bar positioned cleanly below AppShell's sticky top Header */}
      <div className="sticky top-[calc(env(safe-area-inset-top,0px)+60px)] z-20 bg-white/95 backdrop-blur-md border-b border-slate-200 px-2">
        <div className="grid grid-cols-5">
          {TABS.map((t) => {
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => handleSelectTab(t.key)}
                className={`min-h-[44px] text-xs font-extrabold border-b-2 transition ${
                  active
                    ? "border-[#b72a32] text-[#b72a32]"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="px-3.5 py-4">
        {activeTab === "summary" && (
          <SummaryTab
            match={match}
            playerStats={playerStats}
            candidates={players}
            isAdmin={allowEditTeamData}
            onRefresh={() => loadMatchDetail(true)}
          />
        )}
        {activeTab === "timeline" && (
          <TimelineTab
            match={match}
            events={events}
            isAdmin={allowEditTeamData}
            onRefresh={() => loadMatchDetail(true)}
          />
        )}
        {activeTab === "stats" && (
          <StatsTab
            match={match}
            teamStats={teamStats}
            isAdmin={allowEditTeamData}
            onRefresh={() => loadMatchDetail(true)}
          />
        )}
        {activeTab === "players" && (
          <PlayersTab
            match={match}
            playerStats={playerStats}
            lineups={lineups}
            isAdmin={allowEditTeamData}
            onRefresh={() => loadMatchDetail(true)}
          />
        )}
        {activeTab === "fans" && (
          <FansTab
            match={match}
            playerStats={playerStats}
            ratings={ratings}
            votes={votes}
            moments={moments}
            comments={comments}
            isAdmin={allowModerateComments}
            onRefresh={() => loadMatchDetail(true)}
          />
        )}
      </div>
    </div>
  );
}

export default function MatchDetailPage() {
  return (
    <AppShell noPadding>
      <Suspense fallback={<MatchDetailSkeleton />}>
        <MatchDetailContent />
      </Suspense>
    </AppShell>
  );
}
