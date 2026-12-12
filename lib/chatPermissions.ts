import { normalizeRole } from "@/lib/permissions";
import type { ChatRoom, ChatRoomType, RoomMember, UserRole } from "@/lib/types";

export interface ChatPermissionContext {
  userId?: string | null;
  userTeamId?: string | null;
  isMember?: boolean;
  memberRole?: RoomMember["member_role"] | null;
  followsTeamIds?: Set<string>;
  isMuted?: boolean;
  isFriends?: boolean;
  isBlockedByViewer?: boolean;
  isBlockedByPeer?: boolean;
  nowMs?: number;
}

export const CHAT_REACTION_EMOJIS = ["👍", "🔥", "👏", "❤️", "😂"] as const;

export const CONFIGURABLE_PROFANITY_LIST = [
  "fuck",
  "shit",
  "bitch",
  "asshole",
  "bastard",
  "dickhead",
  "cunt",
  "slut",
  "whore",
];

export function filterProfanity(
  text: string,
  roomType: ChatRoomType
): { cleanText: string; hadProfanity: boolean } {
  if (roomType !== "match" && roomType !== "clan" && roomType !== "friend_dm") {
    return { cleanText: text, hadProfanity: false };
  }
  let hadProfanity = false;
  let cleanText = text;
  for (const word of CONFIGURABLE_PROFANITY_LIST) {
    const regex = new RegExp(`\\b${word}\\b`, "gi");
    if (regex.test(cleanText)) {
      hadProfanity = true;
      cleanText = cleanText.replace(regex, "*".repeat(word.length));
    }
  }
  return { cleanText, hadProfanity };
}

export function isRoomOpen(
  room: Pick<ChatRoom, "opens_at" | "closes_at">,
  nowMs?: number
): {
  open: boolean;
  reason: "not_open_yet" | "closed" | null;
} {
  const current = nowMs ?? Date.now();
  if (room.opens_at && current < new Date(room.opens_at).getTime()) {
    return { open: false, reason: "not_open_yet" };
  }
  if (room.closes_at && current > new Date(room.closes_at).getTime()) {
    return { open: false, reason: "closed" };
  }
  return { open: true, reason: null };
}

/**
 * Single source of truth for whether a user can SEE / READ a chat room.
 */
export function canAccessRoom(
  roleInput: UserRole | string | null | undefined,
  room: ChatRoom,
  ctx: ChatPermissionContext = {}
): boolean {
  const role = normalizeRole(roleInput);
  const { userTeamId, isMember = false, followsTeamIds } = ctx;

  switch (room.type) {
    case "official":
      return true;
    case "coaches_desk":
      return role === "coach" || role === "organizer";
    case "match":
      return true;
    case "clan":
      return room.is_public || isMember || role === "organizer";
    case "team":
      if (role === "organizer") return true;
      if (role === "player" || role === "coach") {
        return Boolean(userTeamId && room.team_id === userTeamId);
      }
      return false;
    case "team_announce":
      if (role === "organizer") return true;
      if (role === "player" || role === "coach") {
        return Boolean(userTeamId && room.team_id === userTeamId);
      }
      return Boolean(
        room.team_id &&
          (room.team_id === userTeamId || followsTeamIds?.has(room.team_id))
      );
    case "dm":
      if (role === "fan" || role === "organizer") return false;
      return isMember;
    case "friend_dm":
      if (role !== "fan") return false;
      if (!isMember) return false;
      // Hidden from the chat list of the person who blocked
      if (ctx.isBlockedByViewer) return false;
      return true;
    default:
      return false;
  }
}

/**
 * Single source of truth for whether a user can WRITE messages in a chat room.
 */
export function canWriteInRoom(
  roleInput: UserRole | string | null | undefined,
  room: ChatRoom,
  ctx: ChatPermissionContext = {}
): boolean {
  const role = normalizeRole(roleInput);
  if (!canAccessRoom(role, room, ctx)) return false;
  if (ctx.isMuted) return false;
  if (ctx.memberRole === "read_only") return false;

  const windowState = isRoomOpen(room, ctx.nowMs);
  if (!windowState.open) return false;

  switch (room.type) {
    case "team":
      return (
        (role === "player" || role === "coach") &&
        Boolean(ctx.userTeamId && room.team_id === ctx.userTeamId)
      );
    case "team_announce":
      return (
        role === "coach" &&
        Boolean(ctx.userTeamId && room.team_id === ctx.userTeamId)
      );
    case "dm":
      return (role === "player" || role === "coach") && Boolean(ctx.isMember);
    case "friend_dm":
      return (
        role === "fan" &&
        Boolean(ctx.isMember) &&
        Boolean(ctx.isFriends) &&
        !ctx.isBlockedByViewer &&
        !ctx.isBlockedByPeer
      );
    case "match":
      return true;
    case "clan":
      return Boolean(ctx.isMember);
    case "official":
      return role === "organizer";
    case "coaches_desk":
      return role === "coach" || role === "organizer";
    default:
      return false;
  }
}

/**
 * Single source of truth for whether a user can MODERATE a room (pin/unpin, soft-delete any message, mute).
 */
export function canModerateRoom(
  roleInput: UserRole | string | null | undefined,
  room: ChatRoom,
  ctx: ChatPermissionContext = {}
): boolean {
  const role = normalizeRole(roleInput);

  switch (room.type) {
    case "team":
    case "team_announce":
      return (
        role === "coach" &&
        Boolean(ctx.userTeamId && room.team_id === ctx.userTeamId)
      );
    case "match":
      return role === "coach" || role === "organizer";
    case "official":
    case "coaches_desk":
      return role === "organizer";
    case "clan":
      return (
        role === "organizer" ||
        (Boolean(ctx.userId) && room.created_by === ctx.userId) ||
        ctx.memberRole === "admin"
      );
    case "dm":
    case "friend_dm":
      return false;
    default:
      return false;
  }
}

export function canCreateRoomType(
  roleInput: UserRole | string | null | undefined,
  type: ChatRoomType
): boolean {
  const role = normalizeRole(roleInput);
  if (type === "clan") return true;
  if (type === "friend_dm") return role === "fan";
  if (type === "team" || type === "team_announce" || type === "dm") {
    return role === "coach";
  }
  if (type === "official" || type === "match") {
    return role === "organizer";
  }
  return false;
}

export function getReadOnlyReasonText(
  roleInput: UserRole | string | null | undefined,
  room: ChatRoom,
  ctx: ChatPermissionContext = {}
): string | null {
  if (room.type === "friend_dm") {
    if (ctx.isBlockedByViewer) return "You blocked this person";
    if (canWriteInRoom(roleInput, room, ctx)) return null;
    return "You can no longer message this person";
  }

  if (canWriteInRoom(roleInput, room, ctx)) return null;

  if (ctx.isMuted) {
    return "You are muted in this room";
  }

  const windowState = isRoomOpen(room, ctx.nowMs);
  if (!windowState.open) {
    return windowState.reason === "not_open_yet"
      ? "Chat opens 2 hours before kickoff"
      : "This chat is closed";
  }

  const role = normalizeRole(roleInput);
  if (room.type === "team_announce") {
    return "Only the coach can post here";
  }
  if (room.type === "official") {
    return "Only the organizer can post here";
  }
  if (room.type === "team" && role === "organizer") {
    return "Organizers have read-only access here";
  }
  if (room.type === "clan" && !ctx.isMember) {
    return "Join this clan to send messages";
  }
  return "Read-only access";
}

export function getRoomTypeLabel(type: ChatRoomType): string {
  switch (type) {
    case "official":
      return "Official";
    case "team":
      return "Team Chat";
    case "team_announce":
      return "Team News";
    case "dm":
      return "Coach DM";
    case "friend_dm":
      return "Friend";
    case "match":
      return "Match Room";
    case "clan":
      return "Fan Clan";
    case "coaches_desk":
      return "Coaches Desk";
  }
}
