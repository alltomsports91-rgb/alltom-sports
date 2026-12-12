import { NextRequest, NextResponse } from "next/server";
import { canModerateRoom } from "@/lib/chatPermissions";
import { buildRoomContext, getAuthedChatUser } from "@/lib/chatServer";
import type { ChatRoom } from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/utils";

export async function POST(
  _request: NextRequest,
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

  const { data: msg } = await admin
    .from("messages")
    .select("*")
    .eq("id", messageId)
    .single();

  if (!msg || msg.deleted_at) {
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

  if (!canModerateRoom(profile.role, room, ctx)) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: only room moderators can pin messages." },
      { status: 403 }
    );
  }

  const nextPinned = !msg.is_pinned;
  const { error } = await admin
    .from("messages")
    .update({ is_pinned: nextPinned })
    .eq("id", messageId);

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, is_pinned: nextPinned });
}
