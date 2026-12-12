import { NextRequest, NextResponse } from "next/server";
import { canAccessRoom } from "@/lib/chatPermissions";
import { buildRoomContext, getAuthedChatUser } from "@/lib/chatServer";
import type { ChatRoom } from "@/lib/types";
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

  const { id: messageId } = await context.params;
  const { profile, admin } = auth;
  const body = await request.json().catch(() => null);
  const reason =
    typeof body?.reason === "string" && body.reason.trim()
      ? body.reason.trim().slice(0, 200)
      : "Inappropriate content";

  const { data: msg } = await admin
    .from("messages")
    .select("*")
    .eq("id", messageId)
    .single();

  if (!msg) {
    return NextResponse.json({ ok: false, error: "Message not found." }, { status: 404 });
  }

  const { data: roomRow } = await admin
    .from("chat_rooms")
    .select("*")
    .eq("id", msg.room_id)
    .single();

  if (!roomRow) {
    return NextResponse.json({ ok: false, error: "Room not found." }, { status: 404 });
  }

  const room = roomRow as ChatRoom;
  const ctx = await buildRoomContext(admin, profile, room);

  if (!canAccessRoom(profile.role, room, ctx)) {
    return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
  }

  const { error: insertWithRoomErr } = await admin.from("message_reports").insert({
    message_id: messageId,
    room_id: msg.room_id,
    reporter_id: profile.id,
    reason,
  });

  if (insertWithRoomErr) {
    // Fallback if room_id column isn't migrated yet
    const { error } = await admin.from("message_reports").insert({
      message_id: messageId,
      reporter_id: profile.id,
      reason,
    });
    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }
  }

  return NextResponse.json({ ok: true });
}
