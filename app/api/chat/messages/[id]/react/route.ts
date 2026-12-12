import { NextRequest, NextResponse } from "next/server";
import { canAccessRoom, CHAT_REACTION_EMOJIS } from "@/lib/chatPermissions";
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
  const emoji = typeof body?.emoji === "string" ? body.emoji.trim() : "";

  if (!CHAT_REACTION_EMOJIS.includes(emoji as (typeof CHAT_REACTION_EMOJIS)[number])) {
    return NextResponse.json({ ok: false, error: "Unsupported reaction emoji." }, { status: 400 });
  }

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

  if (!canAccessRoom(profile.role, room, ctx)) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: no access to this room." },
      { status: 403 }
    );
  }

  const { data: existing } = await admin
    .from("message_reactions")
    .select("emoji")
    .eq("message_id", messageId)
    .eq("user_id", profile.id)
    .eq("emoji", emoji)
    .maybeSingle();

  if (existing) {
    await admin
      .from("message_reactions")
      .delete()
      .eq("message_id", messageId)
      .eq("user_id", profile.id)
      .eq("emoji", emoji);
    return NextResponse.json({ ok: true, added: false });
  } else {
    const { error } = await admin.from("message_reactions").insert({
      message_id: messageId,
      user_id: profile.id,
      emoji,
    });
    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true, added: true });
  }
}
