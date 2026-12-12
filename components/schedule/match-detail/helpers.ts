import type { Match, MatchEvent } from "@/lib/types";

export function formatShortScorerName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return fullName;
  return `${parts[0][0]}. ${parts.slice(1).join(" ")}`;
}

export function computeScoreFromEvents(match: Match, events: MatchEvent[]) {
  let home = 0;
  let away = 0;
  for (const ev of events) {
    if (ev.type === "goal" || ev.type === "penalty") {
      if (ev.team_id === match.home_team_id) home += 1;
      else if (ev.team_id === match.away_team_id) away += 1;
    } else if (ev.type === "own_goal") {
      // An own goal by team A counts as a goal for team B.
      if (ev.team_id === match.home_team_id) away += 1;
      else if (ev.team_id === match.away_team_id) home += 1;
    }
  }
  return { home, away };
}

export interface ScorerEntry {
  playerName: string;
  minutes: string[];
}

export function deriveTeamScorers(
  match: Match,
  events: MatchEvent[],
  side: "home" | "away"
): ScorerEntry[] {
  const targetTeamId = side === "home" ? match.home_team_id : match.away_team_id;
  const oppTeamId = side === "home" ? match.away_team_id : match.home_team_id;

  const grouped = new Map<string, string[]>();

  const sorted = [...events].sort((a, b) => a.minute - b.minute);
  for (const ev of sorted) {
    let countsForThisSide = false;
    let suffix = "";
    if ((ev.type === "goal" || ev.type === "penalty") && ev.team_id === targetTeamId) {
      countsForThisSide = true;
      if (ev.type === "penalty") suffix = " (P)";
    } else if (ev.type === "own_goal" && ev.team_id === oppTeamId) {
      countsForThisSide = true;
      suffix = " (OG)";
    }
    if (!countsForThisSide) continue;

    const shortName = formatShortScorerName(ev.player_name);
    const list = grouped.get(shortName) ?? [];
    list.push(`${ev.minute}'${suffix}`);
    grouped.set(shortName, list);
  }

  return Array.from(grouped.entries()).map(([playerName, minutes]) => ({
    playerName,
    minutes,
  }));
}
