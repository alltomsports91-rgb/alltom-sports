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
  const isAuthor = msg.sender_id === profile.id;
  const isMod = canModerateRoom(profile.role, room, ctx);

  if (!isAuthor && !isMod) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: you cannot delete this message." },
      { status: 403 }
    );
  }

  const { error } = await admin
    .from("messages")
    .update({
      deleted_at: new Date().toISOString(),
      body: null,
      image_url: null,
      is_pinned: false,
    })
    .eq("id", messageId);

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
