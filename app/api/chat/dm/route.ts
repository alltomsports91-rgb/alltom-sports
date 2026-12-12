import { NextRequest, NextResponse } from "next/server";
import { getAuthedChatUser } from "@/lib/chatServer";
import { normalizeRole } from "@/lib/permissions";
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
  if (normalizeRole(profile.role) !== "coach") {
    return NextResponse.json(
      { ok: false, error: "Forbidden: only coaches can open 1:1 player DMs." },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const playerId = typeof body?.player_id === "string" ? body.player_id.trim() : "";

  if (!playerId) {
    return NextResponse.json({ ok: false, error: "player_id is required." }, { status: 400 });
  }

  const { data: targetPlayer } = await admin
    .from("profiles")
    .select("id, name, role, team_id, avatar_url")
    .eq("id", playerId)
    .single();

  if (!targetPlayer || normalizeRole(targetPlayer.role) !== "player") {
    return NextResponse.json({ ok: false, error: "Target user must be a player." }, { status: 400 });
  }

  if (!profile.team_id || profile.team_id !== targetPlayer.team_id) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: you can only message players on your own team." },
      { status: 403 }
    );
  }

  // Find existing DM between coach and player
  const { data: candidateRooms } = await admin
    .from("chat_rooms")
    .select("id")
    .eq("type", "dm");

  for (const r of candidateRooms || []) {
    const { data: members } = await admin
      .from("room_members")
      .select("user_id")
      .eq("room_id", r.id)
      .in("user_id", [profile.id, playerId]);

    if (members && members.length === 2) {
      return NextResponse.json({ ok: true, room_id: r.id });
    }
  }

  const { data: created, error: createErr } = await admin
    .from("chat_rooms")
    .insert({
      name: `${targetPlayer.name} • Coach DM`,
      type: "dm",
      team_id: profile.team_id,
      avatar_url: targetPlayer.avatar_url,
      description: `Private 1:1 thread between ${profile.name} and ${targetPlayer.name}`,
      is_public: false,
      created_by: profile.id,
    })
    .select("id")
    .single();

  if (createErr || !created) {
    return NextResponse.json(
      { ok: false, error: createErr?.message || "Could not open DM." },
      { status: 400 }
    );
  }

  await admin.from("room_members").insert([
    { room_id: created.id, user_id: profile.id, member_role: "member" },
    { room_id: created.id, user_id: playerId, member_role: "member" },
  ]);

  return NextResponse.json({ ok: true, room_id: created.id });
}
