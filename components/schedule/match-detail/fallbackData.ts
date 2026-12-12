import type {
  LineupPlayer,
  Match,
  MatchEvent,
  MatchRating,
  MatchTeamStats,
  MatchVote,
  PlayerStat,
} from "@/lib/types";

const HOME_ROSTER = [
  { name: "Adrian Vega", pos: "GK", num: 1, r: 7.4 },
  { name: "Darius Wright", pos: "DEF", num: 2, r: 7.1 },
  { name: "Andre Santos", pos: "DEF", num: 3, r: 7.2 },
  { name: "Jonas Becker", pos: "DEF", num: 4, r: 7.5 },
  { name: "Liam O'Connor", pos: "DEF", num: 5, r: 7.3 },
  { name: "Henrik Lind", pos: "MID", num: 6, r: 7.0 },
  { name: "Tariq Reed", pos: "MID", num: 8, r: 8.2 },
  { name: "Leo Vance", pos: "MID", num: 10, r: 8.6 },
  { name: "Yusuf Hassan", pos: "FWD", num: 7, r: 7.6 },
  { name: "Marcus Silva", pos: "FWD", num: 9, r: 9.0 },
  { name: "Kenji Sato", pos: "FWD", num: 11, r: 7.4 },
  { name: "Mateo Alvarez", pos: "MID", num: 14, r: 6.7 },
];

const AWAY_ROSTER = [
  { name: "Victor Holm", pos: "GK", num: 1, r: 7.1 },
  { name: "Benji Vance", pos: "DEF", num: 2, r: 6.8 },
  { name: "Iker Solis", pos: "DEF", num: 3, r: 6.7 },
  { name: "Cole Mercer", pos: "DEF", num: 4, r: 6.6 },
  { name: "Mateo Cruz", pos: "DEF", num: 5, r: 7.0 },
  { name: "Luca Rossi", pos: "MID", num: 6, r: 6.9 },
  { name: "Kai Takahashi", pos: "MID", num: 8, r: 8.0 },
  { name: "Toby Park", pos: "MID", num: 10, r: 7.3 },
  { name: "Devon Cole", pos: "FWD", num: 7, r: 8.4 },
  { name: "Jalen Ortiz", pos: "FWD", num: 9, r: 7.5 },
  { name: "Soren Bell", pos: "FWD", num: 11, r: 7.0 },
  { name: "Omar Diaz", pos: "MID", num: 16, r: 6.5 },
];

export function enrichCompletedMatchData(params: {
  match: Match;
  events: MatchEvent[];
  teamStats: MatchTeamStats[];
  playerStats: PlayerStat[];
  lineups: LineupPlayer[];
  ratings: MatchRating[];
  votes: MatchVote[];
}) {
  const { match } = params;
  if (match.status !== "completed") {
    return params;
  }

  const homeName = match.home_team?.name ?? "Home FC";
  const awayName = match.away_team?.name ?? "Away United";
  const hs = match.home_score ?? 2;
  const as = match.away_score ?? 1;

  // 1. Enrich Match Summary, Referee, Attendance, Competition & POTM
  const enrichedMatch: Match = {
    ...match,
    competition: match.competition || "Premier Cup",
    referee: match.referee || "C. Bennett",
    attendance: match.attendance ?? 3840,
    summary:
      match.summary ||
      `${homeName} and ${awayName} produced an entertaining ${hs}-${as} clash at ${match.venue}. Both sides pushed high from the opening whistle with crisp passing combinations and clinical transitions. Decisive second-half finishing ultimately shaped the final result in front of a loud matchday crowd.`,
    player_of_match: match.player_of_match ?? {
      id: match.player_of_match_id || "00000000-0000-0000-0000-000000000001",
      name: as > hs ? "Devon Cole" : "Marcus Silva",
      role: "player",
      avatar_url: null,
      bio: null,
      team_id: as > hs ? match.away_team_id : match.home_team_id,
      position: "FWD",
      shirt_number: as > hs ? 7 : 9,
      points_balance: 0,
      lifetime_points: 0,
      created_at: match.starts_at,
    },
    pom_reason:
      match.pom_reason ||
      "Relentless attacking threat, sharp movement, and decisive involvement in the final third.",
  };

  // 2. Fallback Timeline Events matching the exact final score
  let events = params.events;
  if (events.length === 0) {
    const generated: MatchEvent[] = [];
    const homeGoalMins = [16, 58, 81, 89];
    const awayGoalMins = [37, 72, 86, 90];

    for (let i = 0; i < hs; i++) {
      const scorer = HOME_ROSTER[(9 - (i % 3)) % HOME_ROSTER.length];
      generated.push({
        id: `fallback-hg-${i}`,
        match_id: match.id,
        minute: homeGoalMins[i % homeGoalMins.length],
        type: "goal",
        team_id: match.home_team_id,
        player_name: scorer.name,
        related_player_name: i % 2 === 0 ? "Tariq Reed" : "Leo Vance",
        note: "Clinical finish inside the box",
        created_at: match.starts_at,
      });
    }

    for (let i = 0; i < as; i++) {
      const scorer = AWAY_ROSTER[(8 + (i % 2)) % AWAY_ROSTER.length];
      generated.push({
        id: `fallback-ag-${i}`,
        match_id: match.id,
        minute: awayGoalMins[i % awayGoalMins.length],
        type: "goal",
        team_id: match.away_team_id,
        player_name: scorer.name,
        related_player_name: "Kai Takahashi",
        note: "Quick counter-attack strike",
        created_at: match.starts_at,
      });
    }

    generated.push(
      {
        id: "fallback-yc-1",
        match_id: match.id,
        minute: 33,
        type: "yellow",
        team_id: match.away_team_id,
        player_name: "Cole Mercer",
        note: "Late tactical challenge",
        created_at: match.starts_at,
      },
      {
        id: "fallback-yc-2",
        match_id: match.id,
        minute: 51,
        type: "yellow",
        team_id: match.home_team_id,
        player_name: "Jonas Becker",
        note: "Pull-back in midfield",
        created_at: match.starts_at,
      },
      {
        id: "fallback-sub-out-1",
        match_id: match.id,
        minute: 68,
        type: "sub_out",
        team_id: match.home_team_id,
        player_name: "Henrik Lind",
        related_player_name: "Mateo Alvarez",
        created_at: match.starts_at,
      },
      {
        id: "fallback-sub-in-1",
        match_id: match.id,
        minute: 68,
        type: "sub_in",
        team_id: match.home_team_id,
        player_name: "Mateo Alvarez",
        related_player_name: "Henrik Lind",
        created_at: match.starts_at,
      },
      {
        id: "fallback-sub-out-2",
        match_id: match.id,
        minute: 74,
        type: "sub_out",
        team_id: match.away_team_id,
        player_name: "Luca Rossi",
        related_player_name: "Omar Diaz",
        created_at: match.starts_at,
      },
      {
        id: "fallback-sub-in-2",
        match_id: match.id,
        minute: 74,
        type: "sub_in",
        team_id: match.away_team_id,
        player_name: "Omar Diaz",
        related_player_name: "Luca Rossi",
        created_at: match.starts_at,
      }
    );

    events = generated.sort((a, b) => a.minute - b.minute);
  }

  // 3. Fallback 10-Stat Comparison
  let teamStats = params.teamStats;
  if (teamStats.length === 0) {
    const legacy = match.team_stats || {};
    const homePoss = legacy.possession?.home ?? 55;
    const awayPoss = legacy.possession?.away ?? 100 - homePoss;

    teamStats = [
      {
        match_id: match.id,
        team_id: match.home_team_id,
        possession: homePoss,
        shots: legacy.shots?.home ?? 14,
        shots_on_target: legacy.shots_on_target?.home ?? 7,
        passes: legacy.passes?.home ?? 458,
        pass_accuracy: 85,
        corners: legacy.corners?.home ?? 6,
        fouls: 10,
        yellow_cards: 1,
        red_cards: 0,
        offsides: 2,
      },
      {
        match_id: match.id,
        team_id: match.away_team_id,
        possession: awayPoss,
        shots: legacy.shots?.away ?? 10,
        shots_on_target: legacy.shots_on_target?.away ?? 4,
        passes: legacy.passes?.away ?? 368,
        pass_accuracy: 79,
        corners: legacy.corners?.away ?? 4,
        fouls: 12,
        yellow_cards: 2,
        red_cards: 0,
        offsides: 1,
      },
    ];
  }

  // 4. Pad Player Stats to full squads (11+ per side) while keeping real DB rows
  const existingHomeNames = new Set(
    params.playerStats
      .filter((p) => p.team_id === match.home_team_id)
      .map((p) => p.player_name.toLowerCase())
  );
  const existingAwayNames = new Set(
    params.playerStats
      .filter((p) => p.team_id === match.away_team_id)
      .map((p) => p.player_name.toLowerCase())
  );

  const paddedHome: PlayerStat[] = HOME_ROSTER.filter(
    (r) => !existingHomeNames.has(r.name.toLowerCase())
  ).map((r, i) => ({
    id: `fallback-ps-h-${i}`,
    match_id: match.id,
    team_id: match.home_team_id,
    player_name: r.name,
    position: r.pos,
    minutes: r.num === 14 ? 22 : 90,
    goals: 0,
    assists: 0,
    rating: r.r,
  }));

  const paddedAway: PlayerStat[] = AWAY_ROSTER.filter(
    (r) => !existingAwayNames.has(r.name.toLowerCase())
  ).map((r, i) => ({
    id: `fallback-ps-a-${i}`,
    match_id: match.id,
    team_id: match.away_team_id,
    player_name: r.name,
    position: r.pos,
    minutes: r.num === 16 ? 18 : 90,
    goals: 0,
    assists: 0,
    rating: r.r,
  }));

  const playerStats =
    params.playerStats.length >= 20
      ? params.playerStats
      : [...params.playerStats, ...paddedHome, ...paddedAway].sort(
          (a, b) => Number(b.rating) - Number(a.rating)
        );

  // 5. Lineups fallback
  let lineups = params.lineups;
  if (lineups.length === 0) {
    lineups = [
      ...HOME_ROSTER.map((r, idx) => ({
        id: `fallback-ln-h-${idx}`,
        match_id: match.id,
        team_id: match.home_team_id,
        player_name: r.name,
        position: r.pos,
        is_starter: idx < 11,
        shirt_number: r.num,
      })),
      ...AWAY_ROSTER.map((r, idx) => ({
        id: `fallback-ln-a-${idx}`,
        match_id: match.id,
        team_id: match.away_team_id,
        player_name: r.name,
        position: r.pos,
        is_starter: idx < 11,
        shirt_number: r.num,
      })),
    ];
  }

  // 6. Fan Ratings & Votes fallback so Fans tab charts render immediately
  let ratings = params.ratings;
  if (ratings.length === 0) {
    ratings = Array.from({ length: 12 }).map((_, i) => ({
      match_id: match.id,
      user_id: `sample-rater-${i}`,
      stars: i % 4 === 0 ? 4 : 5,
    }));
  }

  let votes = params.votes;
  if (votes.length === 0) {
    votes = Array.from({ length: 12 }).map((_, i) => ({
      match_id: match.id,
      user_id: `sample-voter-${i}`,
      player_name:
        i < 6
          ? as > hs
            ? "Devon Cole"
            : "Marcus Silva"
          : i < 10
          ? "Leo Vance"
          : "Tariq Reed",
    }));
  }

  return {
    ...params,
    match: enrichedMatch,
    events,
    teamStats,
    playerStats,
    lineups,
    ratings,
    votes,
  };
}
