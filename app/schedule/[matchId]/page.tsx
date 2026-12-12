"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Award, Edit, Share2, Trophy } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import type { Match, PlayerStat } from "@/lib/types";
import { isAdminRole, isSupabaseConfigured } from "@/lib/utils";

const STAT_LABELS: Record<string, string> = {
  possession: "Possession %",
  shots: "Total Shots",
  shots_on_target: "Shots on Target",
  passes: "Passes",
  corners: "Corners",
};

function MatchDetailContent() {
  const params = useParams<{ matchId: string }>();
  const router = useRouter();
  const { user, profile } = useApp();
  const { showToast } = useToast();
  const supabase = createClient();

  const matchId = params?.matchId;
  const isAdmin = isAdminRole(profile?.role);

  const [match, setMatch] = useState<Match | null>(null);
  const [playerStats, setPlayerStats] = useState<PlayerStat[]>([]);
  const [loading, setLoading] = useState(true);
  const [sharing, setSharing] = useState(false);

  // Admin Result Form
  const [resultOpen, setResultOpen] = useState(false);
  const [homeScore, setHomeScore] = useState("0");
  const [awayScore, setAwayScore] = useState("0");
  const [summaryText, setSummaryText] = useState("");
  const [newPlayerName, setNewPlayerName] = useState("");
  const [newPlayerTeamId, setNewPlayerTeamId] = useState("");
  const [newPlayerGoals, setNewPlayerGoals] = useState("1");
  const [newPlayerAssists, setNewPlayerAssists] = useState("0");
  const [newPlayerRating, setNewPlayerRating] = useState("8.5");
  const [postAnnouncement, setPostAnnouncement] = useState(true);
  const [savingResult, setSavingResult] = useState(false);

  const loadMatch = useCallback(async () => {
    if (!matchId || !isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [{ data: matchRow }, { data: statsRows }] = await Promise.all([
        supabase
          .from("matches")
          .select(
            "*, home_team:teams!matches_home_team_id_fkey(*), away_team:teams!matches_away_team_id_fkey(*)"
          )
          .eq("id", matchId)
          .single(),
        supabase
          .from("player_stats")
          .select("*, team:teams(*)")
          .eq("match_id", matchId)
          .order("rating", { ascending: false }),
      ]);

      if (matchRow) {
        const m = matchRow as Match;
        setMatch(m);
        setHomeScore(String(m.home_score ?? 0));
        setAwayScore(String(m.away_score ?? 0));
        setSummaryText(m.summary || "");
        setNewPlayerTeamId(m.home_team_id);
      }
      setPlayerStats((statsRows as PlayerStat[]) || []);
    } finally {
      setLoading(false);
    }
  }, [matchId, supabase]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadMatch();
    }, 0);
    return () => clearTimeout(t);
  }, [loadMatch]);

  const topPerformer = useMemo(() => {
    if (!playerStats.length) return null;
    return [...playerStats].sort((a, b) => Number(b.rating) - Number(a.rating))[0];
  }, [playerStats]);

  const handleShareToWall = async () => {
    if (!user || !match) return;
    setSharing(true);
    try {
      const title =
        match.status === "completed"
          ? `Full Time: ${match.home_team?.name} ${match.home_score} - ${match.away_score} ${match.away_team?.name}!`
          : `Upcoming Match: ${match.home_team?.name} vs ${match.away_team?.name} at ${match.venue}!`;
      const body = match.summary ? `${title}\n\n${match.summary}` : title;

      const { error } = await supabase.from("posts").insert({
        author_id: user.id,
        body,
        media_type: "text",
        is_reel: false,
        is_announcement: false,
        is_pinned: false,
      });
      if (error) {
        showToast(error.message, "error");
        return;
      }
      showToast("Match shared to Wall!", "success");
      router.push("/wall");
    } finally {
      setSharing(false);
    }
  };

  const handleSaveResult = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!match || !isAdmin || !user) return;
    setSavingResult(true);
    try {
      const hScore = parseInt(homeScore, 10) || 0;
      const aScore = parseInt(awayScore, 10) || 0;

      const { error: upErr } = await supabase
        .from("matches")
        .update({
          status: "completed",
          home_score: hScore,
          away_score: aScore,
          summary: summaryText.trim(),
          team_stats:
            Object.keys(match.team_stats || {}).length > 0
              ? match.team_stats
              : {
                  possession: { home: 52, away: 48 },
                  shots: { home: 12, away: 10 },
                  shots_on_target: { home: 6, away: 4 },
                },
        })
        .eq("id", match.id);

      if (upErr) {
        showToast(upErr.message, "error");
        return;
      }

      if (newPlayerName.trim() && newPlayerTeamId) {
        await supabase.from("player_stats").insert({
          match_id: match.id,
          player_name: newPlayerName.trim(),
          team_id: newPlayerTeamId,
          goals: parseInt(newPlayerGoals, 10) || 0,
          assists: parseInt(newPlayerAssists, 10) || 0,
          rating: parseFloat(newPlayerRating) || 7.5,
        });
      }

      const headline = `Result: ${match.home_team?.name} ${hScore} - ${aScore} ${match.away_team?.name}`;
      if (postAnnouncement) {
        await supabase.from("posts").insert({
          author_id: user.id,
          body: `${headline}\n\n${summaryText.trim()}`,
          media_type: "text",
          is_announcement: true,
          is_pinned: false,
          is_reel: false,
        });
      }

      await fetch("/api/admin/notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: headline,
          link: `/schedule/${match.id}`,
        }),
      });

      showToast("Match result saved!", "success");
      setNewPlayerName("");
      setResultOpen(false);
      await loadMatch();
    } finally {
      setSavingResult(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <Link
            href="/schedule"
            aria-label="Back to Schedule"
            className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-800 bg-[#101726] text-slate-200"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>

          <div className="flex items-center gap-2">
            {isAdmin && match && (
              <button
                type="button"
                onClick={() => setResultOpen(true)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl bg-orange-500 px-3.5 text-xs font-extrabold text-slate-950"
              >
                <Edit className="h-3.5 w-3.5" />
                Add Result
              </button>
            )}
            {match && (
              <button
                type="button"
                disabled={sharing}
                onClick={handleShareToWall}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl bg-emerald-500 px-3.5 text-xs font-extrabold text-slate-950"
              >
                <Share2 className="h-3.5 w-3.5" />
                Share to Wall
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-40 w-full rounded-3xl" />
            <Skeleton className="h-52 w-full rounded-3xl" />
          </div>
        ) : !match ? (
          <EmptyState
            icon={<Trophy className="h-6 w-6" />}
            title="Match not found"
            description="Could not load details for this fixture."
          />
        ) : (
          <div className="space-y-4">
            {/* Scoreboard */}
            <div className="rounded-3xl border border-slate-800 bg-gradient-to-b from-[#131d31] to-[#101726] p-5 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {new Date(match.starts_at).toLocaleString()} • {match.venue}
              </p>

              <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                <div className="flex flex-col items-center">
                  <img
                    src={match.home_team?.logo_url || "https://picsum.photos/seed/h/100/100"}
                    alt={match.home_team?.name || "Home"}
                    className="h-14 w-14 rounded-full border border-slate-700 object-cover"
                  />
                  <span className="mt-2 text-xs font-extrabold text-white">
                    {match.home_team?.name}
                  </span>
                </div>

                <div className="rounded-2xl border border-slate-700 bg-[#070b14] px-4 py-2 font-mono text-2xl font-black text-emerald-400">
                  {match.status === "completed"
                    ? `${match.home_score ?? 0} : ${match.away_score ?? 0}`
                    : "VS"}
                </div>

                <div className="flex flex-col items-center">
                  <img
                    src={match.away_team?.logo_url || "https://picsum.photos/seed/a/100/100"}
                    alt={match.away_team?.name || "Away"}
                    className="h-14 w-14 rounded-full border border-slate-700 object-cover"
                  />
                  <span className="mt-2 text-xs font-extrabold text-white">
                    {match.away_team?.name}
                  </span>
                </div>
              </div>
            </div>

            {/* Summary */}
            {match.summary && (
              <div className="rounded-3xl border border-slate-800 bg-[#101726] p-4">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Match Summary
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-200">
                  {match.summary}
                </p>
              </div>
            )}

            {/* Top Performer */}
            {topPerformer && (
              <div className="flex items-center justify-between rounded-3xl border border-amber-400/30 bg-gradient-to-r from-amber-950/40 to-[#101726] p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300">
                    <Award className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      Top Performer
                    </p>
                    <p className="text-sm font-extrabold text-white">
                      {topPerformer.player_name}
                    </p>
                    <p className="text-xs text-slate-400">
                      {topPerformer.goals}G • {topPerformer.assists}A
                    </p>
                  </div>
                </div>
                <div className="rounded-2xl bg-amber-400/20 px-3 py-1.5 font-mono text-base font-black text-amber-300">
                  {Number(topPerformer.rating).toFixed(1)}
                </div>
              </div>
            )}

            {/* Team Stats */}
            {match.team_stats && Object.keys(match.team_stats).length > 0 && (
              <div className="rounded-3xl border border-slate-800 bg-[#101726] p-4 space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Team Stats
                </h2>
                {Object.entries(match.team_stats).map(([key, val]) => {
                  const total = Math.max(1, (val.home || 0) + (val.away || 0));
                  const homePct = Math.round(((val.home || 0) / total) * 100);
                  return (
                    <div key={key} className="space-y-1">
                      <div className="flex justify-between text-xs font-bold text-slate-200">
                        <span>{val.home}</span>
                        <span className="text-[11px] font-medium text-slate-400">
                          {STAT_LABELS[key] || key}
                        </span>
                        <span>{val.away}</span>
                      </div>
                      <div className="flex h-2 overflow-hidden rounded-full bg-slate-800">
                        <div
                          style={{ width: `${homePct}%` }}
                          className="bg-emerald-400"
                        />
                        <div className="flex-1 bg-orange-400" />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Player Stats Table */}
            <div className="rounded-3xl border border-slate-800 bg-[#101726] p-4">
              <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
                Player Stats
              </h2>
              {playerStats.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500">
                  Player stats available after full-time.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                      <tr>
                        <th className="py-2 pr-2">Player</th>
                        <th className="py-2 px-2 text-center">G</th>
                        <th className="py-2 px-2 text-center">A</th>
                        <th className="py-2 pl-2 text-right">Rating</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {playerStats.map((ps) => (
                        <tr key={ps.id}>
                          <td className="py-2.5 pr-2">
                            <p className="font-bold text-white">{ps.player_name}</p>
                            <p className="text-[10px] text-slate-500">
                              {ps.team?.name}
                            </p>
                          </td>
                          <td className="py-2.5 px-2 text-center font-semibold text-slate-200">
                            {ps.goals}
                          </td>
                          <td className="py-2.5 px-2 text-center font-semibold text-slate-200">
                            {ps.assists}
                          </td>
                          <td className="py-2.5 pl-2 text-right font-mono font-bold text-emerald-400">
                            {Number(ps.rating).toFixed(1)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Admin Add Result Sheet */}
      <BottomSheet
        open={resultOpen}
        onClose={() => setResultOpen(false)}
        title="Add Match Result & Player Stat"
      >
        {match && (
          <form onSubmit={handleSaveResult} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  {match.home_team?.name} Score
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={homeScore}
                  onChange={(e) => setHomeScore(e.target.value)}
                  className="w-full min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-3 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  {match.away_team?.name} Score
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={awayScore}
                  onChange={(e) => setAwayScore(e.target.value)}
                  className="w-full min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-3 text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-400">
                Game Summary
              </label>
              <textarea
                rows={3}
                required
                value={summaryText}
                onChange={(e) => setSummaryText(e.target.value)}
                placeholder="Key moments from the match..."
                className="w-full rounded-2xl border border-slate-700 bg-[#070b14] p-3 text-xs text-white"
              />
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#070b14] p-3 space-y-2.5">
              <p className="text-xs font-bold text-slate-300">
                Add Player Stat (optional)
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Player name"
                  value={newPlayerName}
                  onChange={(e) => setNewPlayerName(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-slate-700 bg-[#101726] px-2.5 text-xs text-white"
                />
                <select
                  value={newPlayerTeamId}
                  onChange={(e) => setNewPlayerTeamId(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-slate-700 bg-[#101726] px-2 text-xs text-white"
                >
                  <option value={match.home_team_id}>{match.home_team?.name}</option>
                  <option value={match.away_team_id}>{match.away_team?.name}</option>
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  min={0}
                  placeholder="Goals"
                  value={newPlayerGoals}
                  onChange={(e) => setNewPlayerGoals(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-slate-700 bg-[#101726] px-2.5 text-xs text-white"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Assists"
                  value={newPlayerAssists}
                  onChange={(e) => setNewPlayerAssists(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-slate-700 bg-[#101726] px-2.5 text-xs text-white"
                />
                <input
                  type="number"
                  step="0.1"
                  min={1}
                  max={10}
                  placeholder="Rating"
                  value={newPlayerRating}
                  onChange={(e) => setNewPlayerRating(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-slate-700 bg-[#101726] px-2.5 text-xs text-white"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={postAnnouncement}
                onChange={(e) => setPostAnnouncement(e.target.checked)}
                className="h-4 w-4 accent-orange-400"
              />
              Also post result as Official Wall Announcement
            </label>

            <button
              type="submit"
              disabled={savingResult}
              className="w-full min-h-[48px] rounded-2xl bg-emerald-500 text-xs font-extrabold text-slate-950 disabled:opacity-50"
            >
              {savingResult ? "Saving..." : "Save Match Result"}
            </button>
          </form>
        )}
      </BottomSheet>
    </AppShell>
  );
}

export default function MatchDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-[#070b14] p-4 max-w-[430px] mx-auto">
          <Skeleton className="h-44 w-full rounded-3xl" />
        </div>
      }
    >
      <MatchDetailContent />
    </Suspense>
  );
}
