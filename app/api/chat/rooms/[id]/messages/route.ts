import { NextRequest, NextResponse } from "next/server";
import {
  canWriteInRoom,
  filterProfanity,
  getReadOnlyReasonText,
} from "@/lib/chatPermissions";
import { getSampleFallbackRooms } from "@/lib/chatFallback";
import {
  buildRoomContext,
  dispatchRoomMessageNotifications,
  getAuthedChatUser,
} from "@/lib/chatServer";
import type { ChatRoom, MessageKind } from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/utils";

export async function POST(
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

  if (roomId.startsWith("sample-")) {
    const sampleRoom = getSampleFallbackRooms(profile).find((r) => r.id === roomId);
    if (!sampleRoom) {
      return NextResponse.json({ ok: false, error: "Room not found." }, { status: 404 });
    }
    const sampleCtx = {
      userId: profile.id,
      userTeamId: profile.team_id || sampleRoom.team_id,
      isMember: true,
      memberRole: sampleRoom.memberRole,
      isMuted: false,
    };
    if (!canWriteInRoom(profile.role, sampleRoom, sampleCtx)) {
      const reason =
        getReadOnlyReasonText(profile.role, sampleRoom, sampleCtx) ||
        "You do not have permission to post here.";
      return NextResponse.json({ ok: false, error: reason }, { status: 403 });
    }
    const payload = await request.json().catch(() => null);
    const rawBody = typeof payload?.body === "string" ? payload.body.trim() : "";
    const imageUrl = typeof payload?.image_url === "string" ? payload.image_url.trim() : null;
    const { cleanText } = filterProfanity(rawBody, sampleRoom.type);
    return NextResponse.json({
      ok: true,
      message: {
        id: `local-${Date.now()}`,
        room_id: roomId,
        sender_id: profile.id,
        kind: imageUrl && !cleanText ? "image" : "text",
        body: cleanText || null,
        image_url: imageUrl || null,
        reply_to: null,
        is_pinned: false,
        created_at: new Date().toISOString(),
        deleted_at: null,
        sender: profile,
      },
    });
  }

  const { data: roomRow } = await admin
    .from("chat_rooms")
    .select("*")
    .eq("id", roomId)
    .single();

  if (!roomRow) {
    return NextResponse.json({ ok: false, error: "Chat room not found." }, { status: 404 });
  }

  const room = roomRow as ChatRoom;
  const ctx = await buildRoomContext(admin, profile, room);

  if (!canWriteInRoom(profile.role, room, ctx)) {
    const reason =
      room.type === "friend_dm"
        ? ctx.isBlockedByViewer
          ? "You blocked this person"
          : ctx.isBlockedByPeer
            ? "You can no longer message this person"
            : "You can only message friends who follow you back"
        : getReadOnlyReasonText(profile.role, room, ctx) ||
          "You do not have permission to post here.";
    return NextResponse.json({ ok: false, error: reason }, { status: 403 });
  }

  const payload = await request.json().catch(() => null);
  const rawBody = typeof payload?.body === "string" ? payload.body.trim() : "";
  const imageUrl = typeof payload?.image_url === "string" ? payload.image_url.trim() : null;
  const replyTo = typeof payload?.reply_to === "string" && payload.reply_to ? payload.reply_to : null;
  const requestedKind = payload?.kind as MessageKind | undefined;
  const kind: MessageKind =
    requestedKind === "image" || (imageUrl && !rawBody)
      ? "image"
      : requestedKind === "poll"
      ? "poll"
      : "text";

  if (!rawBody && !imageUrl) {
    return NextResponse.json(
      { ok: false, error: "Message text or image is required." },
      { status: 400 }
    );
  }

  if (rawBody.length > 1000) {
    return NextResponse.json(
      { ok: false, error: "Message cannot exceed 1000 characters." },
      { status: 400 }
    );
  }

  // Match room slow mode: 1 message per 5 seconds per user
  if (room.type === "match") {
    const fiveSecAgo = new Date(Date.now() - 5000).toISOString();
    const { data: recentOwn } = await admin
      .from("messages")
      .select("created_at")
      .eq("room_id", roomId)
      .eq("sender_id", profile.id)
      .gte("created_at", fiveSecAgo)
      .order("created_at", { ascending: false })
      .limit(1);

    if (recentOwn && recentOwn.length > 0) {
      const elapsedMs = Date.now() - new Date(recentOwn[0].created_at).getTime();
      const retryAfterSeconds = Math.max(1, Math.ceil((5000 - elapsedMs) / 1000));
      return NextResponse.json(
        {
          ok: false,
          error: `Slow mode active: wait ${retryAfterSeconds}s before sending again.`,
          retryAfterSeconds,
        },
        { status: 429 }
      );
    }
  }

  // Friend DM rate limit: max 20 messages per minute per user
  if (room.type === "friend_dm") {
    const oneMinAgo = new Date(Date.now() - 60_000).toISOString();
    const { count } = await admin
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("room_id", roomId)
      .eq("sender_id", profile.id)
      .gte("created_at", oneMinAgo);

    if ((count ?? 0) >= 20) {
      return NextResponse.json(
        {
          ok: false,
          error: "Slow down: max 20 messages per minute in friend chats.",
        },
        { status: 429 }
      );
    }
  }

  // Profanity filter on open rooms (match, clan)
  const { cleanText } = filterProfanity(rawBody, room.type);

  // Lazily ensure membership for match rooms if needed
  if (!ctx.isMember && room.type === "match") {
    await admin
      .from("room_members")
      .upsert(
        { room_id: roomId, user_id: profile.id, member_role: "member" },
        { onConflict: "room_id,user_id" }
      );
  }

  let { data: inserted, error: insertErr } = await admin
    .from("messages")
    .insert({
      room_id: roomId,
      sender_id: profile.id,
      kind,
      body: cleanText || null,
      image_url: imageUrl || null,
      reply_to: replyTo,
    })
    .select(
      "*, sender:profiles!messages_sender_id_fkey(*)"
    )
    .single();

  if (insertErr && (insertErr.message.includes("kind") || insertErr.message.includes("reply_to"))) {
    const fb = await admin
      .from("messages")
      .insert({
        room_id: roomId,
        sender_id: profile.id,
        body: cleanText || null,
        image_url: imageUrl || null,
      })
      .select("*, sender:profiles!messages_sender_id_fkey(*)")
      .single();
    inserted = fb.data;
    insertErr = fb.error;
  }

  if (insertErr || !inserted) {
    return NextResponse.json(
      { ok: false, error: insertErr?.message || "Failed to send message." },
      { status: 400 }
    );
  }

  await admin
    .from("room_reads")
    .upsert(
      {
        room_id: roomId,
        user_id: profile.id,
        last_read_at: new Date().toISOString(),
      },
      { onConflict: "room_id,user_id" }
    );

  // Fire batched/debounced notifications for team, team_announce, dm, official
  await dispatchRoomMessageNotifications({
    admin,
    room,
    senderId: profile.id,
    senderName: profile.name,
    previewText: cleanText || "Sent a photo",
  });

  return NextResponse.json({ ok: true, message: inserted });
}
