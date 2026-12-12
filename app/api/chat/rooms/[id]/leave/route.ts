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
    .select("id, type")
    .eq("id", roomId)
    .single();

  if (!room) {
    return NextResponse.json({ ok: false, error: "Room not found." }, { status: 404 });
  }

  if (room.type !== "clan") {
    return NextResponse.json(
      { ok: false, error: "You can only leave clan rooms." },
      { status: 403 }
    );
  }

  const { error } = await admin
    .from("room_members")
    .delete()
    .eq("room_id", roomId)
    .eq("user_id", profile.id);

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
