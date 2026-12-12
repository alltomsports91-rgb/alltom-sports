"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownUp, Award, Edit3, Star } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import type { LineupPlayer, Match, PlayerStat } from "@/lib/types";

type SortColumn = "rating" | "goals" | "assists";

interface PlayersTabProps {
  match: Match;
  playerStats: PlayerStat[];
  lineups: LineupPlayer[];
  isAdmin: boolean;
  onRefresh: () => Promise<void>;
}

export function PlayersTab({
  match,
  playerStats,
  lineups,
  isAdmin,
  onRefresh,
}: PlayersTabProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const supabase = createClient();

  const [selectedSide, setSelectedSide] = useState<"home" | "away">("home");
  const [sortBy, setSortBy] = useState<SortColumn>("rating");
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState<PlayerStat | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [draftRows, setDraftRows] = useState<PlayerStat[]>([]);
  const [saving, setSaving] = useState(false);

  const activeTeamId =
    selectedSide === "home" ? match.home_team_id : match.away_team_id;

  const teamPlayers = useMemo(() => {
    const filtered = playerStats.filter((p) => p.team_id === activeTeamId);
    return [...filtered].sort((a, b) => {
      const av = Number(a[sortBy] ?? 0);
      const bv = Number(b[sortBy] ?? 0);
      if (av === bv) return Number(b.rating ?? 0) - Number(a.rating ?? 0);
      return sortAsc ? av - bv : bv - av;
    });
  }, [activeTeamId, playerStats, sortAsc, sortBy]);

  const topRatingOverall = useMemo(() => {
    if (playerStats.length === 0) return -1;
    return Math.max(...playerStats.map((p) => Number(p.rating ?? 0)));
  }, [playerStats]);

  const teamLineups = useMemo(
    () => lineups.filter((l) => l.team_id === activeTeamId),
    [activeTeamId, lineups]
  );

  const starters = teamLineups.filter((l) => l.is_starter);
  const subs = teamLineups.filter((l) => !l.is_starter);

  const handleSortTap = (col: SortColumn) => {
    if (sortBy === col) {
      setSortAsc((prev) => !prev);
    } else {
      setSortBy(col);
      setSortAsc(false);
    }
  };

  const openEditModal = () => {
    setDraftRows(teamPlayers.map((p) => ({ ...p })));
    setEditOpen(true);
  };

  const handleSavePlayers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    try {
      for (const row of draftRows) {
        const { error } = await supabase
          .from("player_stats")
          .update({
            goals: Math.max(0, Number(row.goals) || 0),
            assists: Math.max(0, Number(row.assists) || 0),
            rating: Math.max(1, Math.min(10, Number(row.rating) || 6)),
            minutes: Math.max(0, Math.min(130, Number(row.minutes) || 0)),
          })
          .eq("id", row.id);
        if (error) {
          showToast(error.message, "error");
          return;
        }
      }
      showToast("Player stats saved!", "success");
      setEditOpen(false);
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-white border border-slate-200 flex-1">
          <button
            type="button"
            onClick={() => setSelectedSide("home")}
            className={`min-h-[42px] px-3 rounded-xl text-xs font-bold truncate transition ${
              selectedSide === "home"
                ? "bg-[#b72a32] text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {match.home_team?.name ?? "Home"}
          </button>
          <button
            type="button"
            onClick={() => setSelectedSide("away")}
            className={`min-h-[42px] px-3 rounded-xl text-xs font-bold truncate transition ${
              selectedSide === "away"
                ? "bg-[#b72a32] text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {match.away_team?.name ?? "Away"}
          </button>
        </div>

        {isAdmin && teamPlayers.length > 0 && (
          <button
            type="button"
            onClick={openEditModal}
            className="min-h-[44px] px-3.5 rounded-2xl bg-white border border-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 shrink-0 hover:border-[#b72a32]"
          >
            <Edit3 className="w-3.5 h-3.5 text-[#b72a32]" />
            Edit
          </button>
        )}
      </div>

      {teamPlayers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-100 p-6">
          <EmptyState
            title="No player stats recorded"
            description="Individual player ratings and minutes will appear after full time."
          />
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="py-3 pl-4 pr-2">Player</th>
                  <th className="py-3 px-2 text-center">Pos</th>
                  <th className="py-3 px-2 text-center">Min</th>
                  <th className="py-3 px-2 text-center">
                    <button
                      type="button"
                      onClick={() => handleSortTap("goals")}
                      className={`inline-flex items-center gap-0.5 min-h-[32px] ${
                        sortBy === "goals" ? "text-[#b72a32]" : ""
                      }`}
                    >
                      G <ArrowDownUp className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-2 text-center">
                    <button
                      type="button"
                      onClick={() => handleSortTap("assists")}
                      className={`inline-flex items-center gap-0.5 min-h-[32px] ${
                        sortBy === "assists" ? "text-[#b72a32]" : ""
                      }`}
                    >
                      A <ArrowDownUp className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 pl-2 pr-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleSortTap("rating")}
                      className={`inline-flex items-center gap-0.5 min-h-[32px] ${
                        sortBy === "rating" ? "text-[#b72a32]" : ""
                      }`}
                    >
                      Rating <ArrowDownUp className="w-3 h-3" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {teamPlayers.map((p) => {
                  const isPom =
                    Boolean(match.player_of_match_id && p.player_id === match.player_of_match_id) ||
                    Boolean(
                      match.player_of_match?.name &&
                        p.player_name.toLowerCase() ===
                          match.player_of_match.name.toLowerCase()
                    );
                  const isTopRated = Number(p.rating ?? 0) === topRatingOverall && topRatingOverall > 0;

                  return (
                    <tr
                      key={p.id}
                      onClick={() => {
                        if (p.player_id) {
                          router.push(`/profile/${p.player_id}`);
                        } else {
                          setSelectedPlayer(p);
                        }
                      }}
                      className={`cursor-pointer transition hover:bg-slate-50 ${
                        isPom ? "bg-amber-50/50" : ""
                      }`}
                    >
                      <td className="py-3 pl-4 pr-2 max-w-[165px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-bold text-slate-900 truncate">
                            {p.player_name}
                          </span>
                          {isPom && (
                            <span
                              title="Player of the Match"
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[9px] font-extrabold shrink-0"
                            >
                              <Award className="w-2.5 h-2.5" />
                              POTM
                            </span>
                          )}
                          {!isPom && isTopRated && (
                            <span
                              title="Top Rated"
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-rose-100 text-[#b72a32] text-[9px] font-extrabold shrink-0"
                            >
                              <Star className="w-2.5 h-2.5" />
                              Top
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-2 text-center font-semibold text-slate-500">
                        {p.position || "MID"}
                      </td>
                      <td className="py-3 px-2 text-center text-slate-600 tabular-nums">
                        {p.minutes ?? 90}&apos;
                      </td>
                      <td className="py-3 px-2 text-center font-bold text-slate-900 tabular-nums">
                        {p.goals}
                      </td>
                      <td className="py-3 px-2 text-center font-bold text-slate-900 tabular-nums">
                        {p.assists}
                      </td>
                      <td className="py-3 pl-2 pr-4 text-right">
                        <span
                          className={`inline-block min-w-[38px] text-center px-2 py-0.5 rounded-full font-extrabold tabular-nums ${
                            Number(p.rating) >= 8.0
                              ? "bg-emerald-100 text-emerald-800"
                              : Number(p.rating) >= 7.0
                              ? "bg-amber-100 text-amber-800"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {Number(p.rating).toFixed(1)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Optional Lineups Section (renders only when lineup rows exist) */}
      {teamLineups.length > 0 && (
        <section className="bg-white rounded-2xl border border-slate-100 p-4 shadow-sm">
          <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-3">
            Lineups
          </h3>
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <p className="text-[11px] font-bold uppercase text-slate-600 mb-2">
                Starting XI
              </p>
              <div className="space-y-1.5">
                {starters.map((l) => (
                  <div key={l.id} className="flex items-center justify-between gap-1.5">
                    <span className="truncate font-semibold text-slate-800">
                      {l.shirt_number ? (
                        <span className="text-slate-400 tabular-nums mr-1">
                          #{l.shirt_number}
                        </span>
                      ) : null}
                      {l.player_name}
                    </span>
                    <span className="text-[10px] font-bold text-slate-400 shrink-0">
                      {l.position}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <p className="text-[11px] font-bold uppercase text-slate-600 mb-2">
                Substitutes
              </p>
              {subs.length === 0 ? (
                <p className="text-slate-400">None listed</p>
              ) : (
                <div className="space-y-1.5">
                  {subs.map((l) => (
                    <div key={l.id} className="flex items-center justify-between gap-1.5">
                      <span className="truncate font-medium text-slate-700">
                        {l.shirt_number ? (
                          <span className="text-slate-400 tabular-nums mr-1">
                            #{l.shirt_number}
                          </span>
                        ) : null}
                        {l.player_name}
                      </span>
                      <span className="text-[10px] font-bold text-slate-400 shrink-0">
                        {l.position}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Stat-line BottomSheet for non-registered players */}
      <BottomSheet
        open={Boolean(selectedPlayer)}
        onClose={() => setSelectedPlayer(null)}
        title={selectedPlayer?.player_name ?? "Player Stat Line"}
      >
        {selectedPlayer && (
          <div className="space-y-3 pb-3">
            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="p-3 rounded-xl bg-slate-50">
                <p className="text-lg font-extrabold text-slate-900 tabular-nums">
                  {selectedPlayer.minutes ?? 90}&apos;
                </p>
                <p className="text-[10px] font-bold uppercase text-slate-500">Mins</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50">
                <p className="text-lg font-extrabold text-slate-900 tabular-nums">
                  {selectedPlayer.goals}
                </p>
                <p className="text-[10px] font-bold uppercase text-slate-500">Goals</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50">
                <p className="text-lg font-extrabold text-slate-900 tabular-nums">
                  {selectedPlayer.assists}
                </p>
                <p className="text-[10px] font-bold uppercase text-slate-500">Assists</p>
              </div>
              <div className="p-3 rounded-xl bg-rose-50">
                <p className="text-lg font-extrabold text-[#b72a32] tabular-nums">
                  {Number(selectedPlayer.rating).toFixed(1)}
                </p>
                <p className="text-[10px] font-bold uppercase text-[#b72a32]">Rating</p>
              </div>
            </div>
            <p className="text-xs text-slate-500 text-center">
              Position: <span className="font-bold text-slate-700">{selectedPlayer.position || "MID"}</span>
            </p>
          </div>
        )}
      </BottomSheet>

      {/* Admin Edit Player Stats */}
      <BottomSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={`Edit ${
          selectedSide === "home"
            ? match.home_team?.name ?? "Home"
            : match.away_team?.name ?? "Away"
        } Stats`}
      >
        <form onSubmit={handleSavePlayers} className="space-y-3 pb-2">
          <div className="grid grid-cols-[1fr_48px_48px_48px_56px] gap-1.5 text-[10px] font-bold uppercase text-slate-500 pb-1 border-b border-slate-100">
            <span>Player</span>
            <span className="text-center">Min</span>
            <span className="text-center">G</span>
            <span className="text-center">A</span>
            <span className="text-center">Rat</span>
          </div>

          <div className="space-y-2 max-h-[50vh] overflow-y-auto pr-1">
            {draftRows.map((row, idx) => (
              <div
                key={row.id}
                className="grid grid-cols-[1fr_48px_48px_48px_56px] gap-1.5 items-center"
              >
                <span className="text-xs font-semibold text-slate-800 truncate">
                  {row.player_name}
                </span>
                <input
                  type="number"
                  min={0}
                  max={130}
                  value={row.minutes ?? 90}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setDraftRows((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, minutes: v } : item))
                    );
                  }}
                  className="min-h-[38px] rounded-lg bg-slate-50 border border-slate-200 text-center text-xs font-bold tabular-nums"
                />
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={row.goals}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setDraftRows((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, goals: v } : item))
                    );
                  }}
                  className="min-h-[38px] rounded-lg bg-slate-50 border border-slate-200 text-center text-xs font-bold tabular-nums"
                />
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={row.assists}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setDraftRows((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, assists: v } : item))
                    );
                  }}
                  className="min-h-[38px] rounded-lg bg-slate-50 border border-slate-200 text-center text-xs font-bold tabular-nums"
                />
                <input
                  type="number"
                  step="0.1"
                  min={1}
                  max={10}
                  value={row.rating}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setDraftRows((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, rating: v } : item))
                    );
                  }}
                  className="min-h-[38px] rounded-lg bg-slate-50 border border-slate-200 text-center text-xs font-bold tabular-nums"
                />
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[48px] rounded-2xl bg-[#b72a32] text-white text-sm font-extrabold disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Player Stats"}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
