import { NextRequest, NextResponse } from "next/server";
import { canModerateRoom } from "@/lib/chatPermissions";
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

  const { id: roomId } = await context.params;
  const { profile, admin } = auth;

  const { data: roomRow } = await admin
    .from("chat_rooms")
    .select("*")
    .eq("id", roomId)
    .single();

  if (!roomRow) {
    return NextResponse.json({ ok: false, error: "Room not found." }, { status: 404 });
  }

  const room = roomRow as ChatRoom;
  const ctx = await buildRoomContext(admin, profile, room);

  if (!canModerateRoom(profile.role, room, ctx)) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: moderator permission required." },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const targetUserId = typeof body?.user_id === "string" ? body.user_id.trim() : "";
  const minutes = Number(body?.minutes ?? 60);

  if (!targetUserId) {
    return NextResponse.json({ ok: false, error: "user_id is required." }, { status: 400 });
  }

  if (targetUserId === profile.id) {
    return NextResponse.json({ ok: false, error: "Cannot mute yourself." }, { status: 400 });
  }

  if (minutes <= 0) {
    await admin
      .from("room_mutes")
      .delete()
      .eq("room_id", roomId)
      .eq("user_id", targetUserId);
    return NextResponse.json({ ok: true, muted: false });
  }

  const mutedUntil = new Date(
    Date.now() + Math.min(10080, Math.max(1, minutes)) * 60_000
  ).toISOString();

  const { error } = await admin.from("room_mutes").upsert(
    {
      room_id: roomId,
      user_id: targetUserId,
      muted_until: mutedUntil,
      muted_by: profile.id,
    },
    { onConflict: "room_id,user_id" }
  );

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, muted: true, muted_until: mutedUntil });
}
