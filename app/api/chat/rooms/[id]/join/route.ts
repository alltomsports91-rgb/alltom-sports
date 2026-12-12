import { NextRequest, NextResponse } from "next/server";
import { getAuthedChatUser } from "@/lib/chatServer";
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

  const { data: room } = await admin
    .from("chat_rooms")
    .select("id, type, is_public, name")
    .eq("id", roomId)
    .single();

  if (!room) {
    return NextResponse.json({ ok: false, error: "Room not found." }, { status: 404 });
  }

  if (room.type !== "clan") {
    return NextResponse.json(
      { ok: false, error: "Only clan rooms can be joined manually." },
      { status: 403 }
    );
  }

  if (!room.is_public && profile.role !== "organizer") {
    return NextResponse.json(
      { ok: false, error: "This clan is private." },
      { status: 403 }
    );
  }

  const { error } = await admin
    .from("room_members")
    .upsert(
      { room_id: roomId, user_id: profile.id, member_role: "member" },
      { onConflict: "room_id,user_id" }
    );

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }

  await admin.from("messages").insert({
    room_id: roomId,
    sender_id: null,
    kind: "system",
    body: `${profile.name} joined ${room.name}`,
  });

  return NextResponse.json({ ok: true });
}
