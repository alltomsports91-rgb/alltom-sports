import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { normalizeRole } from "@/lib/permissions";
import type { ChatPermissionContext } from "@/lib/chatPermissions";
import type { ChatRoom, Profile, RoomMember } from "@/lib/types";

export async function getAuthedChatUser() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (!profile) return null;
  return { user, profile: profile as Profile, admin };
}

export async function buildRoomContext(
  admin: ReturnType<typeof createAdminClient>,
  profile: Profile,
  room: ChatRoom
): Promise<ChatPermissionContext> {
  const [memRes, muteRes, followRes] = await Promise.all([
    admin
      .from("room_members")
      .select("member_role")
      .eq("room_id", room.id)
      .eq("user_id", profile.id)
      .maybeSingle(),
    admin
      .from("room_mutes")
      .select("muted_until")
      .eq("room_id", room.id)
      .eq("user_id", profile.id)
      .gt("muted_until", new Date().toISOString())
      .maybeSingle(),
    admin
      .from("team_follows")
      .select("team_id")
      .eq("user_id", profile.id),
  ]);

  let isMember = Boolean(!memRes.error && memRes.data);
  let memberRole: RoomMember["member_role"] | null =
    !memRes.error && memRes.data
      ? ((memRes.data as Pick<RoomMember, "member_role">).member_role ?? "member")
      : null;

  if (memRes.error) {
    const fb = await admin
      .from("room_members")
      .select("room_id")
      .eq("room_id", room.id)
      .eq("user_id", profile.id)
      .maybeSingle();
    isMember = Boolean(fb.data);
    memberRole = fb.data ? "member" : null;
  }

  const followsTeamIds = new Set<string>(
    !followRes.error && followRes.data
      ? (followRes.data as { team_id: string }[]).map((f) => f.team_id)
      : []
  );

  let isFriends = false;
  let isBlockedByViewer = false;
  let isBlockedByPeer = false;

  if (room.type === "friend_dm" && isMember) {
    const { data: roomMembers } = await admin
      .from("room_members")
      .select("user_id")
      .eq("room_id", room.id);

    const peerId = (roomMembers || []).find((m) => m.user_id !== profile.id)?.user_id;
    if (peerId) {
      const [peerRes, fOutRes, fInRes, bOutRes, bInRes] = await Promise.all([
        admin.from("profiles").select("role").eq("id", peerId).maybeSingle(),
        admin
          .from("follows")
          .select("follower_id")
          .eq("follower_id", profile.id)
          .eq("following_id", peerId)
          .maybeSingle(),
        admin
          .from("follows")
          .select("follower_id")
          .eq("follower_id", peerId)
          .eq("following_id", profile.id)
          .maybeSingle(),
        admin
          .from("blocks")
          .select("blocker_id")
          .eq("blocker_id", profile.id)
          .eq("blocked_id", peerId)
          .maybeSingle(),
        admin
          .from("blocks")
          .select("blocker_id")
          .eq("blocker_id", peerId)
          .eq("blocked_id", profile.id)
          .maybeSingle(),
      ]);

      isBlockedByViewer = Boolean(!bOutRes.error && bOutRes.data);
      isBlockedByPeer = Boolean(!bInRes.error && bInRes.data);

      const viewerIsFan = normalizeRole(profile.role) === "fan";
      const peerIsFan = Boolean(peerRes.data && normalizeRole(peerRes.data.role) === "fan");
      const mutualFollow = Boolean(fOutRes.data && fInRes.data);
      isFriends = viewerIsFan && peerIsFan && mutualFollow && !isBlockedByViewer && !isBlockedByPeer;
    }
  }

  return {
    userId: profile.id,
    userTeamId: profile.team_id,
    isMember,
    memberRole,
    followsTeamIds,
    isMuted: Boolean(!muteRes.error && muteRes.data),
    isFriends,
    isBlockedByViewer,
    isBlockedByPeer,
  };
}

/**
 * Sends batched/debounced chat notifications (at most 1 per room per user per 2 minutes)
 * for team, team_announce, dm, friend_dm, and official rooms. Never notifies the sender or anyone
 * who read the room within the last 20 seconds (actively viewing).
 */
export async function dispatchRoomMessageNotifications(params: {
  admin: ReturnType<typeof createAdminClient>;
  room: ChatRoom;
  senderId: string | null;
  senderName: string;
  previewText: string;
}) {
  const { admin, room, senderId, senderName, previewText } = params;
  if (
    room.type !== "team" &&
    room.type !== "team_announce" &&
    room.type !== "dm" &&
    room.type !== "friend_dm" &&
    room.type !== "official"
  ) {
    return;
  }

  let recipientIds: string[] = [];
  if (room.type === "official") {
    const { data: allProfiles } = await admin.from("profiles").select("id");
    recipientIds = (allProfiles || []).map((p) => p.id);
  } else {
    const { data: members } = await admin
      .from("room_members")
      .select("user_id")
      .eq("room_id", room.id);
    recipientIds = (members || []).map((m) => m.user_id);
  }

  if (senderId) {
    recipientIds = recipientIds.filter((id) => id !== senderId);
  }
  if (recipientIds.length === 0) return;

  const link = `/chats/${room.id}`;
  const twoMinAgo = new Date(Date.now() - 120_000).toISOString();
  const twentySecAgo = new Date(Date.now() - 20_000).toISOString();

  const [{ data: recentReads }, { data: recentNotifs }] = await Promise.all([
    admin
      .from("room_reads")
      .select("user_id")
      .eq("room_id", room.id)
      .gte("last_read_at", twentySecAgo),
    admin
      .from("notifications")
      .select("user_id")
      .eq("type", "chat_message")
      .eq("link", link)
      .gte("created_at", twoMinAgo),
  ]);

  const viewingNow = new Set((recentReads || []).map((r) => r.user_id));
  const recentlyNotified = new Set((recentNotifs || []).map((n) => n.user_id));

  const targets = recipientIds.filter(
    (uid) => !viewingNow.has(uid) && !recentlyNotified.has(uid)
  );
  if (targets.length === 0) return;

  const cleanPreview =
    previewText.length > 70 ? previewText.slice(0, 67) + "..." : previewText;
  const text =
    room.type === "friend_dm"
      ? `${senderName} sent you a message`
      : room.type === "dm"
        ? `${senderName}: ${cleanPreview}`
        : `${room.name ?? "Chat"} • ${senderName}: ${cleanPreview}`;

  await admin.from("notifications").insert(
    targets.map((uid) => ({
      user_id: uid,
      type: "chat_message",
      text,
      link,
    }))
  );
}
