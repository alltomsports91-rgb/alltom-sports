import type { UserRole } from "./types";

export const ALL_ROLES: readonly UserRole[] = [
  "fan",
  "player",
  "coach",
  "organizer",
] as const;

export function normalizeRole(role?: UserRole | string | null): UserRole {
  if (role === "player" || role === "coach" || role === "organizer" || role === "fan") {
    return role;
  }
  if (role === "org") {
    return "organizer";
  }
  return "fan";
}

/** Fan, Player, Coach, Organizer can post, watch reels, like, comment, follow, chat, buy. */
export function canEngageSocially(role?: UserRole | string | null): boolean {
  const r = normalizeRole(role);
  return r === "fan" || r === "player" || r === "coach" || r === "organizer";
}

/** Only Fan and Player can scan QR codes for points. */
export function canScanQR(role?: UserRole | string | null): boolean {
  const r = normalizeRole(role);
  return r === "fan" || r === "player";
}

/** Only Player can answer Playing / Not playing. */
export function canSetAvailability(role?: UserRole | string | null): boolean {
  return normalizeRole(role) === "player";
}

/** Coach and Organizer can view availability lists and summaries. */
export function canSeeAvailability(role?: UserRole | string | null): boolean {
  const r = normalizeRole(role);
  return r === "coach" || r === "organizer";
}

/** Only Coach can edit team items (trainings, lineups, match stats, events, player stats, POTM, summary). */
export function canEditTeamData(role?: UserRole | string | null): boolean {
  return normalizeRole(role) === "coach";
}

/** Only Coach can send availability nudges and post availability alerts to team chat. */
export function canSendNudge(role?: UserRole | string | null): boolean {
  return normalizeRole(role) === "coach";
}

/** Only Organizer can create/edit/delete matches (fixtures, venue, time, competition). */
export function canCreateMatch(role?: UserRole | string | null): boolean {
  return normalizeRole(role) === "organizer";
}

/** Only Organizer can generate event QR codes. */
export function canGenerateQR(role?: UserRole | string | null): boolean {
  return normalizeRole(role) === "organizer";
}

/** Coach and Organizer can create official announcements (pinned, "Official" badge). */
export function canAnnounce(role?: UserRole | string | null): boolean {
  const r = normalizeRole(role);
  return r === "coach" || r === "organizer";
}

/** Coach and Organizer can pin/delete any chat message. */
export function canModerateChat(role?: UserRole | string | null): boolean {
  const r = normalizeRole(role);
  return r === "coach" || r === "organizer";
}

/** Coach and Organizer can delete any post or comment. */
export function canDeleteAnyPost(role?: UserRole | string | null): boolean {
  const r = normalizeRole(role);
  return r === "coach" || r === "organizer";
}

/** Only Organizer can manage store products and view all orders. */
export function canManageStore(role?: UserRole | string | null): boolean {
  return normalizeRole(role) === "organizer";
}

/** Only Coach can create official team chat rooms. */
export function canCreateTeamRoom(role?: UserRole | string | null): boolean {
  return normalizeRole(role) === "coach";
}

/** Coaches and Organizers can create teams and add/assign players to teams. */
export function canCreateTeam(role?: UserRole | string | null): boolean {
  const r = normalizeRole(role);
  return r === "coach" || r === "organizer";
}

export function canManageTeam(
  role?: UserRole | string | null,
  isTeamCoach = false
): boolean {
  const r = normalizeRole(role);
  if (r === "organizer") return true;
  if (r === "coach") return Boolean(isTeamCoach);
  return false;
}

export function canDeleteTeam(role?: UserRole | string | null): boolean {
  return normalizeRole(role) === "organizer";
}

export function canManageTeams(role?: UserRole | string | null): boolean {
  return canCreateTeam(role);
}

/** Only Organizer can moderate/approve/reject/feature ads. */
export function canModerateAds(role?: UserRole | string | null): boolean {
  return normalizeRole(role) === "organizer";
}

/** Ad poster or Organizer can manage/edit/view registrants for an ad. */
export function canManageAd(
  role?: UserRole | string | null,
  viewerId?: string | null,
  posterId?: string | null
): boolean {
  if (normalizeRole(role) === "organizer") return true;
  return Boolean(viewerId && posterId && viewerId === posterId);
}

/** Poster or Organizer can scan & check in tickets for an ad. */
export function canCheckInTicket(
  role?: UserRole | string | null,
  viewerId?: string | null,
  posterId?: string | null
): boolean {
  return canManageAd(role, viewerId, posterId);
}
