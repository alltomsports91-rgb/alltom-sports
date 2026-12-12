export type SportKey =
  | "football"
  | "cricket"
  | "badminton"
  | "basketball"
  | "kabaddi"
  | "volleyball"
  | "hockey";

export interface SportConfig {
  key: SportKey;
  label: string;
  positions: string[];
  staffRoles: string[];
  filterChips: string[];
  badgeClass: string;
}

export const SPORTS_CONFIG: Record<SportKey, SportConfig> = {
  football: {
    key: "football",
    label: "Football",
    positions: ["GK", "Defender", "Midfielder", "Forward"],
    staffRoles: ["Head coach", "Assistant coach", "Physio", "Manager"],
    filterChips: ["All", "GK", "Defender", "Midfielder", "Forward", "Staff"],
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  cricket: {
    key: "cricket",
    label: "Cricket",
    positions: ["Batter", "Bowler", "All-rounder", "Wicketkeeper"],
    staffRoles: ["Head coach", "Assistant coach", "Manager"],
    filterChips: ["All", "Batter", "Bowler", "All-rounder", "Wicketkeeper", "Staff"],
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
  },
  badminton: {
    key: "badminton",
    label: "Badminton",
    positions: ["Singles", "Doubles"],
    staffRoles: ["Coach", "Manager"],
    filterChips: ["All", "Singles", "Doubles", "Staff"],
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  basketball: {
    key: "basketball",
    label: "Basketball",
    positions: ["Guard", "Forward", "Center"],
    staffRoles: ["Head coach", "Assistant coach", "Manager"],
    filterChips: ["All", "Guard", "Forward", "Center", "Staff"],
    badgeClass: "bg-orange-50 text-orange-700 border-orange-200",
  },
  kabaddi: {
    key: "kabaddi",
    label: "Kabaddi",
    positions: ["Raider", "Defender", "All-rounder"],
    staffRoles: ["Coach", "Manager"],
    filterChips: ["All", "Raider", "Defender", "All-rounder", "Staff"],
    badgeClass: "bg-purple-50 text-purple-700 border-purple-200",
  },
  volleyball: {
    key: "volleyball",
    label: "Volleyball",
    positions: ["Setter", "Spiker", "Libero"],
    staffRoles: ["Coach", "Manager"],
    filterChips: ["All", "Setter", "Spiker", "Libero", "Staff"],
    badgeClass: "bg-cyan-50 text-cyan-700 border-cyan-200",
  },
  hockey: {
    key: "hockey",
    label: "Hockey",
    positions: ["Goalkeeper", "Defender", "Midfielder", "Forward"],
    staffRoles: ["Head coach", "Assistant coach", "Manager"],
    filterChips: ["All", "Goalkeeper", "Defender", "Midfielder", "Forward", "Staff"],
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
};

export const ALL_SPORTS = Object.values(SPORTS_CONFIG);

export const TEAM_DESIGNATIONS = [
  { value: "", label: "None" },
  { value: "captain", label: "Captain" },
  { value: "vice_captain", label: "Vice-captain" },
] as const;

export function normalizeSportKey(sport?: string | null): SportKey {
  const clean = (sport || "football").trim().toLowerCase();
  if (clean in SPORTS_CONFIG) {
    return clean as SportKey;
  }
  return "football";
}

export function getSportConfig(sport?: string | null): SportConfig {
  return SPORTS_CONFIG[normalizeSportKey(sport)];
}

export function getSportPositions(sport?: string | null): string[] {
  return getSportConfig(sport).positions;
}

export function getSportStaffRoles(sport?: string | null): string[] {
  return getSportConfig(sport).staffRoles;
}

export function getSportFilterChips(sport?: string | null): string[] {
  return getSportConfig(sport).filterChips;
}

export function formatDesignationLabel(designation?: string | null): string | null {
  if (designation === "captain") return "Captain";
  if (designation === "vice_captain") return "Vice-captain";
  return null;
}

/** Format user position abbreviation for team cards / chips */
export function normalizePositionForSport(
  sport?: string | null,
  pos?: string | null
): string {
  const clean = (pos || "").trim();
  if (!clean) return getSportPositions(sport)[0] || "Player";
  const upper = clean.toUpperCase();
  if (normalizeSportKey(sport) === "football") {
    if (upper === "DEF") return "Defender";
    if (upper === "MID") return "Midfielder";
    if (upper === "FWD") return "Forward";
    if (upper === "GK") return "GK";
  }
  return clean;
}
