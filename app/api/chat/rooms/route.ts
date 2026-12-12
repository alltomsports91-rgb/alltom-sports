import { NextResponse } from "next/server";
import { canAccessRoom } from "@/lib/chatPermissions";
import { getSampleFallbackRooms } from "@/lib/chatFallback";
import { getAuthedChatUser } from "@/lib/chatServer";
import { normalizeRole } from "@/lib/permissions";
import type { ChatRoom, Message, RoomMember, RoomRead, Team } from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/utils";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Supabase not configured" }, { status: 500 });
  }

  const auth = await getAuthedChatUser();
  if (!auth) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { profile, admin } = auth;

  try {
    const [
      roomsRes,
      myMembersRes,
      allMembersRes,
      readsRes,
      followsRes,
      teamsRes,
      msgsExtRes,
      userFollowingRes,
      userFollowersRes,
      blocksOutRes,
      blocksInRes,
    ] = await Promise.all([
      admin
        .from("chat_rooms")
        .select("*, team:teams(*)")
        .order("created_at", { ascending: true }),
      admin
        .from("room_members")
        .select("room_id, member_role")
        .eq("user_id", profile.id),
      admin.from("room_members").select("room_id, user_id"),
      admin
        .from("room_reads")
        .select("room_id, last_read_at")
        .eq("user_id", profile.id),
      admin
        .from("team_follows")
        .select("team_id")
        .eq("user_id", profile.id),
      admin.from("teams").select("*").order("name"),
      admin
        .from("messages")
        .select(
          "id, room_id, sender_id, kind, body, image_url, created_at, deleted_at, sender:profiles!messages_sender_id_fkey(id, name, role, avatar_url)"
        )
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(400),
      admin.from("follows").select("following_id").eq("follower_id", profile.id),
      admin.from("follows").select("follower_id").eq("following_id", profile.id),
      admin.from("blocks").select("blocked_id").eq("blocker_id", profile.id),
      admin.from("blocks").select("blocker_id").eq("blocked_id", profile.id),
    ]);

    if (roomsRes.error) {
      return NextResponse.json({ ok: false, error: roomsRes.error.message }, { status: 400 });
    }

    // Fallback cleanly if pre-migration room_members lacks member_role or messages lacks deleted_at/kind
    let myMembersRows = myMembersRes.data as
      | { room_id: string; member_role?: RoomMember["member_role"] }[]
      | null;
    if (myMembersRes.error) {
      const fb = await admin
        .from("room_members")
        .select("room_id")
        .eq("user_id", profile.id);
      myMembersRows = (fb.data as { room_id: string }[]) || [];
    }

    let recentMsgs = msgsExtRes.data as unknown as Message[] | null;
    if (msgsExtRes.error) {
      const fb = await admin
        .from("messages")
        .select(
          "id, room_id, sender_id, body, image_url, created_at, sender:profiles!messages_sender_id_fkey(id, name, role, avatar_url)"
        )
        .order("created_at", { ascending: false })
        .limit(400);
      recentMsgs = (fb.data as unknown as Message[]) || [];
    }

    const myMemberMap = new Map<string, RoomMember["member_role"]>();
    for (const m of myMembersRows || []) {
      myMemberMap.set(m.room_id, m.member_role || "member");
    }

    const memberCountMap = new Map<string, number>();
    const dmOtherUserId = new Map<string, string>();
    for (const m of (allMembersRes.data as { room_id: string; user_id: string }[]) || []) {
      memberCountMap.set(m.room_id, (memberCountMap.get(m.room_id) ?? 0) + 1);
      if (m.user_id !== profile.id) {
        dmOtherUserId.set(m.room_id, m.user_id);
      }
    }

    const readMap = new Map<string, string>();
    if (!readsRes.error && readsRes.data) {
      for (const r of readsRes.data as RoomRead[]) {
        readMap.set(r.room_id, r.last_read_at);
      }
    }

    const followsTeamIds = new Set<string>(
      !followsRes.error && followsRes.data
        ? (followsRes.data as { team_id: string }[]).map((f) => f.team_id)
        : []
    );

    const userFollowingSet = new Set<string>(
      !userFollowingRes.error && userFollowingRes.data
        ? (userFollowingRes.data as { following_id: string }[]).map((f) => f.following_id)
        : []
    );
    const userFollowersSet = new Set<string>(
      !userFollowersRes.error && userFollowersRes.data
        ? (userFollowersRes.data as { follower_id: string }[]).map((f) => f.follower_id)
        : []
    );
    const blockedByMeSet = new Set<string>(
      !blocksOutRes.error && blocksOutRes.data
        ? (blocksOutRes.data as { blocked_id: string }[]).map((b) => b.blocked_id)
        : []
    );
    const blockedByPeerSet = new Set<string>(
      !blocksInRes.error && blocksInRes.data
        ? (blocksInRes.data as { blocker_id: string }[]).map((b) => b.blocker_id)
        : []
    );
    const viewerIsFan = normalizeRole(profile.role) === "fan";

    const peerIds = Array.from(new Set(dmOtherUserId.values()));
    const peerMap = new Map<
      string,
      { id: string; name: string; role: string; avatar_url: string | null }
    >();
    if (peerIds.length > 0) {
      const { data: peers } = await admin
        .from("profiles")
        .select("id, name, role, avatar_url")
        .in("id", peerIds);
      for (const p of peers || []) {
        peerMap.set(p.id, p);
      }
    }

    const latestMsgByRoom = new Map<string, Message>();
    const msgsByRoom = new Map<string, Message[]>();
    for (const msg of recentMsgs || []) {
      if (!latestMsgByRoom.has(msg.room_id)) {
        latestMsgByRoom.set(msg.room_id, msg);
      }
      const arr = msgsByRoom.get(msg.room_id) || [];
      arr.push(msg);
      msgsByRoom.set(msg.room_id, arr);
    }

    const accessibleRooms = [];
    const discoverClans = [];

    for (const rawRoom of (roomsRes.data as ChatRoom[]) || []) {
      const isMember = myMemberMap.has(rawRoom.id);
      const memberRole = myMemberMap.get(rawRoom.id) ?? null;

      const peerId =
        rawRoom.type === "dm" || rawRoom.type === "friend_dm"
          ? dmOtherUserId.get(rawRoom.id)
          : undefined;
      const peer = peerId ? peerMap.get(peerId) : undefined;
      const isBlockedByViewer = Boolean(peerId && blockedByMeSet.has(peerId));
      const isBlockedByPeer = Boolean(peerId && blockedByPeerSet.has(peerId));
      const isFriends =
        rawRoom.type === "friend_dm" &&
        viewerIsFan &&
        Boolean(peer && normalizeRole(peer.role) === "fan") &&
        Boolean(peerId && userFollowingSet.has(peerId) && userFollowersSet.has(peerId)) &&
        !isBlockedByViewer &&
        !isBlockedByPeer;

      if (
        !canAccessRoom(profile.role, rawRoom, {
          userId: profile.id,
          userTeamId: profile.team_id,
          isMember,
          memberRole,
          followsTeamIds,
          isFriends,
          isBlockedByViewer,
          isBlockedByPeer,
        })
      ) {
        continue;
      }

      const lastMsg = latestMsgByRoom.get(rawRoom.id);
      const lastRead = readMap.get(rawRoom.id);
      const roomMsgs = msgsByRoom.get(rawRoom.id) || [];
      const unreadCount = lastRead
        ? roomMsgs.filter(
            (m) => m.sender_id !== profile.id && m.created_at > lastRead
          ).length
        : roomMsgs.filter((m) => m.sender_id !== profile.id).length;

      let displayName = rawRoom.name;
      let displayAvatar = rawRoom.avatar_url || rawRoom.team?.logo_url || null;
      if ((rawRoom.type === "dm" || rawRoom.type === "friend_dm") && peer) {
        displayName = peer.name;
        displayAvatar = peer.avatar_url;
      }

      let previewText =
        rawRoom.type === "friend_dm"
          ? isFriends
            ? "Say hello!"
            : "You can no longer message this person"
          : rawRoom.description || "Tap to open chat";
      if (lastMsg) {
        if (lastMsg.kind === "system") {
          previewText = `Update: ${lastMsg.body || "System update"}`;
        } else if (lastMsg.kind === "image" || (!lastMsg.body && lastMsg.image_url)) {
          previewText =
            rawRoom.type === "friend_dm"
              ? "Photo"
              : `${lastMsg.sender?.name || "Member"}: Photo`;
        } else if (rawRoom.type === "friend_dm") {
          previewText = lastMsg.body || "";
        } else {
          previewText = lastMsg.sender?.name
            ? `${lastMsg.sender.name}: ${lastMsg.body || ""}`
            : lastMsg.body || "";
        }
      }

      const enriched = {
        ...rawRoom,
        name: displayName || "Chat",
        avatar_url: displayAvatar,
        joined: isMember,
        memberRole,
        memberCount: memberCountMap.get(rawRoom.id) ?? 0,
        lastMessage: previewText,
        lastMessageAt: lastMsg?.created_at || rawRoom.created_at,
        unreadCount,
        peerId: peer?.id ?? null,
        peerRole: peer?.role ?? null,
        isReadOnly: rawRoom.type === "friend_dm" ? !isFriends : undefined,
      };

      if (rawRoom.type === "clan" && !isMember) {
        discoverClans.push(enriched);
      } else {
        accessibleRooms.push(enriched);
      }
    }

    // Add role-appropriate sample rooms for any new room types not yet migrated/seeded in Postgres
    const existingTypes = new Set(accessibleRooms.map((r) => r.type));
    for (const sample of getSampleFallbackRooms(profile)) {
      if (!existingTypes.has(sample.type)) {
        accessibleRooms.push(sample);
      }
    }

    return NextResponse.json({
      ok: true,
      rooms: accessibleRooms,
      discoverClans,
      teams: (teamsRes.data as Team[]) || [],
      followsTeamIds: Array.from(followsTeamIds),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
