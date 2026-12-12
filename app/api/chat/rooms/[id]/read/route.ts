import { NextRequest, NextResponse } from "next/server";
import { canAccessRoom } from "@/lib/chatPermissions";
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

  const { id: roomId } = await context.params;
  const { profile, admin } = auth;

  if (roomId.startsWith("sample-")) {
    return NextResponse.json({ ok: true });
  }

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

  if (!canAccessRoom(profile.role, room, ctx)) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: you cannot access this room." },
      { status: 403 }
    );
  }

  // Lazy membership creation for match/official rooms when first opened
  if (!ctx.isMember && (room.type === "match" || room.type === "official")) {
    const memberRole =
      room.type === "official" && profile.role !== "organizer" ? "read_only" : "member";
    await admin
      .from("room_members")
      .upsert(
        { room_id: roomId, user_id: profile.id, member_role: memberRole },
        { onConflict: "room_id,user_id" }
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

  return NextResponse.json({ ok: true });
}
