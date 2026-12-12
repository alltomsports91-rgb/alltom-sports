import { canAccessRoom } from "@/lib/chatPermissions";
import { normalizeRole } from "@/lib/permissions";
import type { ChatRoom, Message, Profile } from "@/lib/types";

const SAMPLE_SENDERS: Record<string, Profile> = {
  organizer: {
    id: "00000000-0000-0000-0000-000000000101",
    name: "Morgan Blake",
    role: "organizer",
    avatar_url: null,
    bio: null,
    team_id: null,
    points_balance: 400,
    lifetime_points: 610,
    created_at: new Date().toISOString(),
  },
  coach: {
    id: "00000000-0000-0000-0000-000000000102",
    name: "Coach Alex Rivera",
    role: "coach",
    avatar_url: null,
    bio: null,
    team_id: "11111111-1111-1111-1111-111111111101",
    points_balance: 320,
    lifetime_points: 540,
    created_at: new Date().toISOString(),
  },
  player: {
    id: "00000000-0000-0000-0000-000000000103",
    name: "Marcus Silva",
    role: "player",
    avatar_url: null,
    bio: null,
    team_id: "11111111-1111-1111-1111-111111111101",
    position: "FWD",
    shirt_number: 9,
    points_balance: 210,
    lifetime_points: 310,
    created_at: new Date().toISOString(),
  },
  fan: {
    id: "00000000-0000-0000-0000-000000000104",
    name: "Priya Nair",
    role: "fan",
    avatar_url: null,
    bio: null,
    team_id: "11111111-1111-1111-1111-111111111101",
    points_balance: 260,
    lifetime_points: 520,
    created_at: new Date().toISOString(),
  },
};

export function getSampleFallbackRooms(profile: Profile) {
  const now = Date.now();
  const hr = 3_600_000;
  const userTeamId = profile.team_id || "11111111-1111-1111-1111-111111111101";

  const templates: (ChatRoom & {
    joined: boolean;
    memberRole: "admin" | "member" | "read_only";
    memberCount: number;
    lastMessage: string;
    lastMessageAt: string;
    unreadCount: number;
  })[] = [
    {
      id: "sample-official",
      name: "Official Updates",
      type: "official",
      team_id: null,
      match_id: null,
      avatar_url: "/images/team-strikers.svg",
      description: "Event-wide organizer notices and club announcements.",
      is_public: true,
      opens_at: null,
      closes_at: null,
      created_by: null,
      created_at: new Date(now - 6 * hr).toISOString(),
      joined: true,
      memberRole: normalizeRole(profile.role) === "organizer" ? "admin" : "read_only",
      memberCount: 128,
      lastMessage: "Morgan Blake: Gates open 90 mins early — scan North Gate QR for +50 pts!",
      lastMessageAt: new Date(now - 25 * 60_000).toISOString(),
      unreadCount: 2,
    },
    {
      id: "sample-team-announce",
      name: "Apex Strikers Announcements",
      type: "team_announce",
      team_id: userTeamId,
      match_id: null,
      avatar_url: "/images/team-strikers.svg",
      description: "Official announcements from the coaching staff.",
      is_public: false,
      opens_at: null,
      closes_at: null,
      created_by: null,
      created_at: new Date(now - 5 * hr).toISOString(),
      joined: true,
      memberRole: normalizeRole(profile.role) === "coach" ? "admin" : "read_only",
      memberCount: 38,
      lastMessage: "Coach Alex Rivera: Starting XI locks 60 minutes before kickoff.",
      lastMessageAt: new Date(now - 45 * 60_000).toISOString(),
      unreadCount: 1,
    },
    {
      id: "sample-match-open",
      name: "Apex Strikers vs Solar United",
      type: "match",
      team_id: userTeamId,
      match_id: "22222222-2222-2222-2222-222222222204",
      avatar_url: "/images/team-solar.svg",
      description: "Match Day Room • Apex Arena",
      is_public: true,
      opens_at: new Date(now - 2 * hr).toISOString(),
      closes_at: new Date(now + 24 * hr).toISOString(),
      created_by: null,
      created_at: new Date(now - 2 * hr).toISOString(),
      joined: true,
      memberRole: "member",
      memberCount: 64,
      lastMessage: "Priya Nair: North Stand drums are warmed up! 🔥",
      lastMessageAt: new Date(now - 8 * 60_000).toISOString(),
      unreadCount: 4,
    },
    {
      id: "sample-dm",
      name:
        normalizeRole(profile.role) === "coach"
          ? "Tariq Reed • Coach DM"
          : "Coach Alex Rivera • DM",
      type: "dm",
      team_id: userTeamId,
      match_id: null,
      avatar_url: null,
      description: "Private 1:1 thread between Coach and Player.",
      is_public: false,
      opens_at: null,
      closes_at: null,
      created_by: null,
      created_at: new Date(now - 4 * hr).toISOString(),
      joined: true,
      memberRole: "member",
      memberCount: 2,
      lastMessage: "Coach Alex Rivera: Remember to confirm Playing / Not playing on Schedule!",
      lastMessageAt: new Date(now - 55 * 60_000).toISOString(),
      unreadCount: 1,
    },
    {
      id: "sample-coaches-desk",
      name: "Coaches Desk",
      type: "coaches_desk",
      team_id: null,
      match_id: null,
      avatar_url: null,
      description: "Private coordination channel for coaches and organizers.",
      is_public: false,
      opens_at: null,
      closes_at: null,
      created_by: null,
      created_at: new Date(now - 7 * hr).toISOString(),
      joined: true,
      memberRole: "member",
      memberCount: 5,
      lastMessage: "Morgan Blake: Match Day Room opens 2h prior on Pitch 1.",
      lastMessageAt: new Date(now - 90 * 60_000).toISOString(),
      unreadCount: 1,
    },
  ];

  return templates.filter((room) =>
    canAccessRoom(profile.role, room, {
      userId: profile.id,
      userTeamId: profile.team_id || userTeamId,
      isMember: room.joined,
      memberRole: room.memberRole,
      followsTeamIds: new Set([userTeamId]),
    })
  );
}

export function getSampleMessagesForRoom(roomId: string, room?: Partial<ChatRoom>): Message[] {
  const now = Date.now();
  const min = 60_000;
  const type =
    room?.type ||
    (roomId === "sample-official"
      ? "official"
      : roomId === "sample-team-announce"
      ? "team_announce"
      : roomId === "sample-match-open"
      ? "match"
      : roomId === "sample-dm"
      ? "dm"
      : roomId === "sample-coaches-desk"
      ? "coaches_desk"
      : "clan");

  const mk = (
    idx: number,
    senderKey: keyof typeof SAMPLE_SENDERS | null,
    body: string,
    minsAgo: number,
    opts?: { pinned?: boolean; kind?: Message["kind"] }
  ): Message => ({
    id: `${roomId}-sample-${idx}`,
    room_id: roomId,
    sender_id: senderKey ? SAMPLE_SENDERS[senderKey].id : null,
    kind: opts?.kind ?? (senderKey ? "text" : "system"),
    body,
    image_url: null,
    reply_to: null,
    is_pinned: Boolean(opts?.pinned),
    created_at: new Date(now - minsAgo * min).toISOString(),
    deleted_at: null,
    sender: senderKey ? SAMPLE_SENDERS[senderKey] : null,
    reactions:
      idx === 1
        ? [{ message_id: `${roomId}-sample-1`, user_id: SAMPLE_SENDERS.fan.id, emoji: "🔥" }]
        : [],
  });

  switch (type) {
    case "official":
      return [
        mk(1, "organizer", "Welcome to Matchday Week! Gates open 90 mins early with +50 pt QR check-ins at North & East gates.", 180, { pinned: true }),
        mk(2, "organizer", "Club Store update: redeem your QR points for up to 20% off jerseys & scarves before kickoff!", 25),
      ];
    case "team_announce":
      return [
        mk(1, "coach", "Squad Meeting: Video review Friday at 5:00 PM in Team Room B before kickoff.", 240, { pinned: true }),
        mk(2, "coach", "Open pitch warmup begins 45 minutes prior to kickoff—thank you to every fan coming early!", 110),
        mk(3, "coach", "Starting XI locks 60 minutes before kickoff. Check Schedule for matchday info.", 45),
      ];
    case "match":
      return [
        mk(1, "organizer", "Match Day Room is LIVE! Scan FANZONE50 at the gate for +50 points.", 120, { pinned: true }),
        mk(2, "fan", "Who else is already outside Apex Arena?! Atmosphere is electric tonight!", 75),
        mk(3, "player", "Just arrived at the stadium! Thank you all for turning out early!", 40),
        mk(4, "fan", "North Stand drums are warmed up! Let's get all 3 points! 🔥", 8),
      ];
    case "dm":
      return [
        mk(1, "coach", "Great pair of assists in our last win—loved your movement between the lines.", 180),
        mk(2, "player", "Thanks Coach! Felt sharp finding space behind their midfield.", 135),
        mk(3, "coach", "Remember to confirm Playing / Not playing on Schedule before 6 PM!", 55),
      ];
    case "coaches_desk":
      return [
        mk(1, "organizer", "Coaches — kickoff for Strikers vs Solar is confirmed at 6:00 PM on Pitch 1.", 190, { pinned: true }),
        mk(2, "coach", "Copy that. Squad availability checks are live and our 4:45 PM warmup slot is set.", 90),
      ];
    case "team":
      return [
        mk(1, "coach", "Tactical focus this week: compact 4-3-3 press on Solar's deep pivot.", 220, { pinned: true }),
        mk(2, null, "Henrik Lind can't make it to Apex Strikers vs Solar United. Reason: Injury", 140, { kind: "system" }),
        mk(3, "player", "Feeling locked in! Training tempo looked crisp today.", 60),
        mk(4, "coach", "Everyone confirm availability on Schedule before tonight!", 20),
      ];
    default:
      return [
        mk(1, "fan", `Welcome to ${room?.name || "this FanZone clan"}! Introduce yourself and drop your match prediction.`, 150, { pinned: true }),
        mk(2, "player", "Love seeing supporters and players connecting here!", 85),
        mk(3, "fan", "Let's bring massive energy for Saturday's kickoff! 👏", 22),
      ];
  }
}
