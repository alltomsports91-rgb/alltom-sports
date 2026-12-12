"use client";

import { useEffect, useState } from "react";
import { Edit3 } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import type { Match, MatchTeamStats } from "@/lib/types";

type StatKey =
  | "possession"
  | "shots"
  | "shots_on_target"
  | "passes"
  | "pass_accuracy"
  | "corners"
  | "fouls"
  | "yellow_cards"
  | "red_cards"
  | "offsides";

interface StatDefinition {
  key: StatKey;
  label: string;
  suffix?: string;
  mode: "percent_split" | "percent_pair" | "count";
}

// Configurable stat definitions so additional sports can swap this config.
const FOOTBALL_STAT_CONFIG: StatDefinition[] = [
  { key: "possession", label: "Possession %", suffix: "%", mode: "percent_split" },
  { key: "shots", label: "Shots", mode: "count" },
  { key: "shots_on_target", label: "Shots on target", mode: "count" },
  { key: "passes", label: "Passes", mode: "count" },
  { key: "pass_accuracy", label: "Pass accuracy %", suffix: "%", mode: "percent_pair" },
  { key: "corners", label: "Corners", mode: "count" },
  { key: "fouls", label: "Fouls", mode: "count" },
  { key: "yellow_cards", label: "Yellow cards", mode: "count" },
  { key: "red_cards", label: "Red cards", mode: "count" },
  { key: "offsides", label: "Offsides", mode: "count" },
];

function emptyStats(matchId: string, teamId: string): MatchTeamStats {
  return {
    match_id: matchId,
    team_id: teamId,
    possession: 50,
    shots: 0,
    shots_on_target: 0,
    passes: 0,
    pass_accuracy: 80,
    corners: 0,
    fouls: 0,
    yellow_cards: 0,
    red_cards: 0,
    offsides: 0,
  };
}

interface StatsTabProps {
  match: Match;
  teamStats: MatchTeamStats[];
  isAdmin: boolean;
  onRefresh: () => Promise<void>;
}

export function StatsTab({ match, teamStats, isAdmin, onRefresh }: StatsTabProps) {
  const { showToast } = useToast();
  const supabase = createClient();

  const legacyStats = match.team_stats || {};
  const hasLegacyStats = Object.keys(legacyStats).length > 0;

  const homeStat =
    teamStats.find((s) => s.team_id === match.home_team_id) ??
    {
      ...emptyStats(match.id, match.home_team_id),
      possession: legacyStats.possession?.home ?? 50,
      shots: legacyStats.shots?.home ?? 0,
      shots_on_target: legacyStats.shots_on_target?.home ?? 0,
      passes: legacyStats.passes?.home ?? 0,
      corners: legacyStats.corners?.home ?? 0,
    };
  const awayStat =
    teamStats.find((s) => s.team_id === match.away_team_id) ??
    {
      ...emptyStats(match.id, match.away_team_id),
      possession: legacyStats.possession?.away ?? 50,
      shots: legacyStats.shots?.away ?? 0,
      shots_on_target: legacyStats.shots_on_target?.away ?? 0,
      passes: legacyStats.passes?.away ?? 0,
      corners: legacyStats.corners?.away ?? 0,
    };

  const hasData = teamStats.length > 0 || hasLegacyStats;

  const [animated, setAnimated] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [homeDraft, setHomeDraft] = useState<MatchTeamStats>(homeStat);
  const [awayDraft, setAwayDraft] = useState<MatchTeamStats>(awayStat);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setAnimated(true), 40);
    return () => clearTimeout(t);
  }, []);

  const openEdit = () => {
    setHomeDraft({ ...homeStat });
    setAwayDraft({ ...awayStat });
    setEditOpen(true);
  };

  const handleSaveStats = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    try {
      const rows = [
        {
          match_id: match.id,
          team_id: match.home_team_id,
          possession: Number(homeDraft.possession) || 0,
          shots: Number(homeDraft.shots) || 0,
          shots_on_target: Number(homeDraft.shots_on_target) || 0,
          passes: Number(homeDraft.passes) || 0,
          pass_accuracy: Number(homeDraft.pass_accuracy) || 0,
          corners: Number(homeDraft.corners) || 0,
          fouls: Number(homeDraft.fouls) || 0,
          yellow_cards: Number(homeDraft.yellow_cards) || 0,
          red_cards: Number(homeDraft.red_cards) || 0,
          offsides: Number(homeDraft.offsides) || 0,
        },
        {
          match_id: match.id,
          team_id: match.away_team_id,
          possession: Number(awayDraft.possession) || 0,
          shots: Number(awayDraft.shots) || 0,
          shots_on_target: Number(awayDraft.shots_on_target) || 0,
          passes: Number(awayDraft.passes) || 0,
          pass_accuracy: Number(awayDraft.pass_accuracy) || 0,
          corners: Number(awayDraft.corners) || 0,
          fouls: Number(awayDraft.fouls) || 0,
          yellow_cards: Number(awayDraft.yellow_cards) || 0,
          red_cards: Number(awayDraft.red_cards) || 0,
          offsides: Number(awayDraft.offsides) || 0,
        },
      ];

      const { error } = await supabase
        .from("match_team_stats")
        .upsert(rows, { onConflict: "match_id,team_id" });

      if (error) {
        showToast(error.message, "error");
        return;
      }
      showToast("Team stats updated!", "success");
      setEditOpen(false);
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {isAdmin && (
        <button
          type="button"
          onClick={openEdit}
          className="w-full min-h-[44px] rounded-2xl bg-white border border-slate-200 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 hover:border-[#b72a32] transition"
        >
          <Edit3 className="w-4 h-4 text-[#b72a32]" />
          Edit stats
        </button>
      )}

      {!hasData ? (
        <div className="bg-white rounded-2xl border border-slate-100 p-6">
          <EmptyState
            title="No team stats yet"
            description="Detailed match comparison metrics will appear once recorded."
          />
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-100 p-4 shadow-sm space-y-4">
          <div className="flex items-center justify-between text-xs font-extrabold text-slate-800 pb-2 border-b border-slate-100">
            <span className="truncate max-w-[42%] text-[#b72a32]">
              {match.home_team?.name ?? "Home"}
            </span>
            <span className="text-[10px] uppercase tracking-wider text-slate-400">
              Team Stats
            </span>
            <span className="truncate max-w-[42%] text-right text-slate-800">
              {match.away_team?.name ?? "Away"}
            </span>
          </div>

          <div className="space-y-4">
            {FOOTBALL_STAT_CONFIG.map((stat) => {
              const hv = Number(homeStat[stat.key] ?? 0);
              const av = Number(awayStat[stat.key] ?? 0);
              const homeLeads = hv > av;
              const awayLeads = av > hv;

              let homePct = 50;
              let awayPct = 50;
              if (stat.mode === "percent_split") {
                const total = hv + av;
                if (total > 0) {
                  homePct = (hv / total) * 100;
                  awayPct = (av / total) * 100;
                }
              } else if (stat.mode === "percent_pair") {
                homePct = Math.max(0, Math.min(100, hv));
                awayPct = Math.max(0, Math.min(100, av));
              } else {
                const total = hv + av;
                if (total === 0) {
                  homePct = 0;
                  awayPct = 0;
                } else {
                  homePct = (hv / total) * 100;
                  awayPct = (av / total) * 100;
                }
              }

              return (
                <div key={stat.key} className="space-y-1.5">
                  <div className="grid grid-cols-[64px_1fr_64px] items-center text-xs">
                    <span
                      className={`font-extrabold tabular-nums ${
                        homeLeads ? "text-[#b72a32]" : "text-slate-700"
                      }`}
                    >
                      {hv}
                      {stat.suffix ?? ""}
                    </span>
                    <span className="text-center font-semibold text-slate-500 text-[11px] uppercase tracking-wider">
                      {stat.label}
                    </span>
                    <span
                      className={`text-right font-extrabold tabular-nums ${
                        awayLeads ? "text-[#b72a32]" : "text-slate-700"
                      }`}
                    >
                      {av}
                      {stat.suffix ?? ""}
                    </span>
                  </div>

                  {stat.mode === "percent_pair" ? (
                    <div className="grid grid-cols-2 gap-1.5">
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden flex justify-end">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ease-out ${
                            homeLeads ? "bg-[#b72a32]" : "bg-slate-400"
                          }`}
                          style={{ width: animated ? `${homePct}%` : "0%" }}
                        />
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ease-out ${
                            awayLeads ? "bg-[#b72a32]" : "bg-slate-400"
                          }`}
                          style={{ width: animated ? `${awayPct}%` : "0%" }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden flex gap-0.5">
                      <div
                        className={`h-full transition-all duration-500 ease-out ${
                          homeLeads
                            ? "bg-[#b72a32]"
                            : hv === av && hv > 0
                            ? "bg-slate-600"
                            : "bg-slate-300"
                        }`}
                        style={{ width: animated ? `${homePct}%` : "0%" }}
                      />
                      <div
                        className={`h-full transition-all duration-500 ease-out ${
                          awayLeads
                            ? "bg-[#b72a32]"
                            : hv === av && av > 0
                            ? "bg-slate-600"
                            : "bg-slate-300"
                        }`}
                        style={{ width: animated ? `${awayPct}%` : "0%" }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <BottomSheet open={editOpen} onClose={() => setEditOpen(false)} title="Edit Team Stats">
        <form onSubmit={handleSaveStats} className="space-y-3 pb-2">
          <div className="grid grid-cols-[1fr_76px_76px] gap-2 text-[11px] font-bold uppercase text-slate-500 pb-1 border-b border-slate-100">
            <span>Stat</span>
            <span className="text-center truncate">{match.home_team?.name ?? "Home"}</span>
            <span className="text-center truncate">{match.away_team?.name ?? "Away"}</span>
          </div>

          {FOOTBALL_STAT_CONFIG.map((stat) => (
            <div
              key={stat.key}
              className="grid grid-cols-[1fr_76px_76px] gap-2 items-center"
            >
              <label className="text-xs font-semibold text-slate-700">
                {stat.label}
              </label>
              <input
                type="number"
                min={0}
                max={stat.mode.startsWith("percent") ? 100 : 2000}
                value={homeDraft[stat.key]}
                onChange={(e) =>
                  setHomeDraft((prev) => ({
                    ...prev,
                    [stat.key]: Number(e.target.value),
                  }))
                }
                className="min-h-[40px] rounded-xl bg-slate-50 border border-slate-200 px-2 text-center text-sm font-bold text-slate-900 tabular-nums"
              />
              <input
                type="number"
                min={0}
                max={stat.mode.startsWith("percent") ? 100 : 2000}
                value={awayDraft[stat.key]}
                onChange={(e) =>
                  setAwayDraft((prev) => ({
                    ...prev,
                    [stat.key]: Number(e.target.value),
                  }))
                }
                className="min-h-[40px] rounded-xl bg-slate-50 border border-slate-200 px-2 text-center text-sm font-bold text-slate-900 tabular-nums"
              />
            </div>
          ))}

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[48px] rounded-2xl bg-[#b72a32] text-white text-sm font-extrabold disabled:opacity-50 mt-2"
          >
            {saving ? "Saving..." : "Save Team Stats"}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
