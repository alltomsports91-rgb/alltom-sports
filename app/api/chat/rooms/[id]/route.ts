import { NextRequest, NextResponse } from "next/server";
import { canAccessRoom } from "@/lib/chatPermissions";
import { getSampleFallbackRooms, getSampleMessagesForRoom } from "@/lib/chatFallback";
import { buildRoomContext, getAuthedChatUser } from "@/lib/chatServer";
import type { ChatRoom, Message, MessageReaction } from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/utils";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Supabase not configured" }, { status: 500 });
  }
  const auth = await getAuthedChatUser();
  if (!auth) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { id: roomId } = await context.params;
  const { profile, admin } = auth;
  const before = request.nextUrl.searchParams.get("before");
  const limit = Math.min(50, Math.max(10, Number(request.nextUrl.searchParams.get("limit") || 30)));

  if (roomId.startsWith("sample-")) {
    const sampleRoom = getSampleFallbackRooms(profile).find((r) => r.id === roomId);
    if (!sampleRoom) {
      return NextResponse.json(
        { ok: false, error: "Forbidden: you do not have access to this chat room." },
        { status: 403 }
      );
    }
    const sampleMsgs = getSampleMessagesForRoom(roomId, sampleRoom);
    const pinned = sampleMsgs.find((m) => m.is_pinned) || null;
    return NextResponse.json({
      ok: true,
      room: sampleRoom,
      messages: before ? [] : sampleMsgs,
      hasMore: false,
      members: [],
      pinnedMessage: pinned,
      isMember: true,
      memberRole: sampleRoom.memberRole,
      isMuted: false,
      mutedUserIds: [],
    });
  }

  const { data: roomRow } = await admin
    .from("chat_rooms")
    .select("*, team:teams(*)")
    .eq("id", roomId)
    .single();

  if (!roomRow) {
    return NextResponse.json({ ok: false, error: "Chat room not found." }, { status: 404 });
  }

  const room = roomRow as ChatRoom;
  const ctx = await buildRoomContext(admin, profile, room);

  if (!canAccessRoom(profile.role, room, ctx)) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: you do not have access to this chat room." },
      { status: 403 }
    );
  }

  let msgQuery = admin
    .from("messages")
    .select("*, sender:profiles!messages_sender_id_fkey(*)")
    .eq("room_id", roomId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (before) {
    msgQuery = msgQuery.lt("created_at", before);
  }

  const [msgsRes, membersRes, pinnedRes, mutesRes] = await Promise.all([
    msgQuery,
    admin
      .from("room_members")
      .select("*, user:profiles!room_members_user_id_fkey(*)")
      .eq("room_id", roomId)
      .order("joined_at", { ascending: true }),
    admin
      .from("messages")
      .select("*, sender:profiles!messages_sender_id_fkey(*)")
      .eq("room_id", roomId)
      .eq("is_pinned", true)
      .order("created_at", { ascending: false })
      .limit(1),
    admin
      .from("room_mutes")
      .select("user_id, muted_until")
      .eq("room_id", roomId)
      .gt("muted_until", new Date().toISOString()),
  ]);

  const rawMsgs = ((msgsRes.data as Message[]) || []).reverse();
  const msgIds = rawMsgs.map((m) => m.id);
  const replyIds = Array.from(
    new Set(rawMsgs.map((m) => m.reply_to).filter(Boolean) as string[])
  );

  const [reactionsRes, repliesRes] = await Promise.all([
    msgIds.length > 0
      ? admin.from("message_reactions").select("*").in("message_id", msgIds)
      : Promise.resolve({ data: [], error: null }),
    replyIds.length > 0
      ? admin
          .from("messages")
          .select("id, sender_id, body, kind, deleted_at, sender:profiles!messages_sender_id_fkey(id, name)")
          .in("id", replyIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const reactionByMsg = new Map<string, MessageReaction[]>();
  if (!reactionsRes.error && reactionsRes.data) {
    for (const r of reactionsRes.data as MessageReaction[]) {
      const arr = reactionByMsg.get(r.message_id) || [];
      arr.push(r);
      reactionByMsg.set(r.message_id, arr);
    }
  }

  const replyMap = new Map<string, Message["reply_message"]>();
  if (!repliesRes.error && repliesRes.data) {
    for (const rp of repliesRes.data as unknown as NonNullable<Message["reply_message"]>[]) {
      replyMap.set(rp.id, rp);
    }
  }

  const hydratedMessages: Message[] =
    rawMsgs.length > 0
      ? rawMsgs.map((m) => ({
          ...m,
          reactions: reactionByMsg.get(m.id) || [],
          reply_message: m.reply_to ? replyMap.get(m.reply_to) || null : null,
        }))
      : !before && room.type !== "friend_dm"
      ? getSampleMessagesForRoom(room.id, room)
      : [];

  let displayRoom = { ...room };
  let peerProfile: {
    id: string;
    name: string;
    avatar_url: string | null;
    role: string;
  } | null = null;
  let peerLastReadAt: string | null = null;

  if ((room.type === "dm" || room.type === "friend_dm") && membersRes.data) {
    const peer = (
      membersRes.data as {
        user_id: string;
        user?: { id?: string; name?: string; avatar_url?: string | null; role?: string };
      }[]
    ).find((m) => m.user_id !== profile.id);
    if (peer?.user?.name) {
      displayRoom = {
        ...room,
        name: peer.user.name,
        avatar_url: peer.user.avatar_url ?? room.avatar_url,
      };
      peerProfile = {
        id: peer.user.id || peer.user_id,
        name: peer.user.name,
        avatar_url: peer.user.avatar_url ?? null,
        role: peer.user.role || "fan",
      };
    }

    if (room.type === "friend_dm" && peer?.user_id) {
      const { data: peerRead } = await admin
        .from("room_reads")
        .select("last_read_at")
        .eq("room_id", roomId)
        .eq("user_id", peer.user_id)
        .maybeSingle();
      if (peerRead?.last_read_at) {
        peerLastReadAt = peerRead.last_read_at as string;
      }
    }
  }

  const firstPinned = (pinnedRes.data?.[0] as Message | undefined) || null;
  const activePinned = firstPinned && !firstPinned.deleted_at ? firstPinned : null;

  return NextResponse.json({
    ok: true,
    room: displayRoom,
    messages: hydratedMessages,
    hasMore: rawMsgs.length === limit,
    members: membersRes.data || [],
    pinnedMessage: activePinned,
    isMember: ctx.isMember,
    memberRole: ctx.memberRole,
    isMuted: ctx.isMuted,
    isFriends: ctx.isFriends ?? false,
    isBlockedByViewer: ctx.isBlockedByViewer ?? false,
    isBlockedByPeer: ctx.isBlockedByPeer ?? false,
    peerProfile,
    peerLastReadAt,
    mutedUserIds: !mutesRes.error && mutesRes.data ? mutesRes.data.map((m) => m.user_id) : [],
  });
}
