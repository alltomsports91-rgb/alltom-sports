import { NextRequest, NextResponse } from "next/server";
import { getAuthedChatUser } from "@/lib/chatServer";
import { isSupabaseConfigured } from "@/lib/utils";

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Supabase not configured" }, { status: 500 });
  }
  const auth = await getAuthedChatUser();
  if (!auth) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { profile, admin } = auth;
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const topic = typeof body?.topic === "string" ? body.topic.trim() : "";
  const description = typeof body?.description === "string" ? body.description.trim() : "";
  const isPublic = body?.is_public !== false;
  const teamId = typeof body?.team_id === "string" && body.team_id ? body.team_id : null;

  if (!name || name.length < 2) {
    return NextResponse.json(
      { ok: false, error: "Clan name must be at least 2 characters." },
      { status: 400 }
    );
  }

  const fullDesc = [topic, description].filter(Boolean).join(" • ").slice(0, 240);

  const { data: room, error } = await admin
    .from("chat_rooms")
    .insert({
      name: name.slice(0, 60),
      type: "clan",
      team_id: teamId,
      description: fullDesc || "Community supporter clan",
      is_public: isPublic,
      created_by: profile.id,
    })
    .select("*")
    .single();

  if (error || !room) {
    return NextResponse.json(
      { ok: false, error: error?.message || "Could not create clan." },
      { status: 400 }
    );
  }

  await admin.from("room_members").insert({
    room_id: room.id,
    user_id: profile.id,
    member_role: "admin",
  });

  await admin.from("messages").insert({
    room_id: room.id,
    sender_id: null,
    kind: "system",
    body: `${profile.name} created the clan "${room.name}"`,
  });

  return NextResponse.json({ ok: true, room });
}
