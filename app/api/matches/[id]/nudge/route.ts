import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canSendNudge } from "@/lib/permissions";
import { isSupabaseConfigured } from "@/lib/utils";

function extractTeamName(rel: unknown, fallback: string): string {
  const obj = Array.isArray(rel) ? rel[0] : rel;
  if (obj && typeof obj === "object" && "name" in obj && typeof (obj as { name?: unknown }).name === "string") {
    return (obj as { name: string }).name;
  }
  return fallback;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Supabase not configured" },
      { status: 500 }
    );
  }

  const { id: matchId } = await context.params;
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const targetPlayerId =
    typeof body?.player_id === "string" ? body.player_id.trim() : "";

  if (!targetPlayerId) {
    return NextResponse.json(
      { ok: false, error: "player_id is required." },
      { status: 400 }
    );
  }

  try {
    const admin = createAdminClient();
    const [{ data: coach }, { data: targetPlayer }, { data: match }] = await Promise.all([
      admin.from("profiles").select("id, role, team_id").eq("id", user.id).single(),
      admin.from("profiles").select("id, name, role, team_id").eq("id", targetPlayerId).single(),
      admin
        .from("matches")
        .select(
          "id, status, starts_at, home_team:teams!matches_home_team_id_fkey(name), away_team:teams!matches_away_team_id_fkey(name)"
        )
        .eq("id", matchId)
        .single(),
    ]);

    if (!coach || !canSendNudge(coach.role)) {
      return NextResponse.json(
        { ok: false, error: "Forbidden: only coaches can send nudges." },
        { status: 403 }
      );
    }

    if (!targetPlayer || targetPlayer.role !== "player") {
      return NextResponse.json({ ok: false, error: "Player not found." }, { status: 404 });
    }

    if (!coach.team_id || coach.team_id !== targetPlayer.team_id) {
      return NextResponse.json(
        { ok: false, error: "You can only nudge players on your own team." },
        { status: 403 }
      );
    }

    if (!match || match.status !== "upcoming") {
      return NextResponse.json(
        { ok: false, error: "Match is not upcoming." },
        { status: 400 }
      );
    }

    const link = `/schedule/${matchId}`;
    const oneMinAgo = new Date(Date.now() - 60_000).toISOString();
    const { data: recent } = await admin
      .from("notifications")
      .select("id")
      .eq("user_id", targetPlayerId)
      .eq("type", "nudge")
      .eq("link", link)
      .gte("created_at", oneMinAgo)
      .limit(1);

    if (recent && recent.length > 0) {
      return NextResponse.json({
        ok: true,
        deduped: true,
        message: "Nudge already sent moments ago.",
      });
    }

    const homeName = extractTeamName(match.home_team, "Home");
    const awayName = extractTeamName(match.away_team, "Away");
    const nudgeText = `Coach is waiting for your response for ${homeName} vs ${awayName}`;

    const { error: insertErr } = await admin.from("notifications").insert({
      user_id: targetPlayerId,
      type: "nudge",
      text: nudgeText,
      link,
    });

    if (insertErr) {
      return NextResponse.json({ ok: false, error: insertErr.message }, { status: 400 });
    }

    // Also post a system-styled reminder in the coach <-> player DM room
    const { data: candidateDms } = await admin
      .from("chat_rooms")
      .select("id")
      .eq("type", "dm");

    let dmRoomId: string | null = null;
    for (const r of candidateDms || []) {
      const { data: members } = await admin
        .from("room_members")
        .select("user_id")
        .eq("room_id", r.id)
        .in("user_id", [user.id, targetPlayerId]);
      if (members && members.length === 2) {
        dmRoomId = r.id;
        break;
      }
    }

    if (!dmRoomId) {
      const { data: createdDm } = await admin
        .from("chat_rooms")
        .insert({
          name: `${targetPlayer.name} • Coach DM`,
          type: "dm",
          team_id: coach.team_id,
          description: `Private 1:1 thread with ${targetPlayer.name}`,
          is_public: false,
          created_by: user.id,
        })
        .select("id")
        .single();
      if (createdDm) {
        dmRoomId = createdDm.id;
        await admin.from("room_members").insert([
          { room_id: dmRoomId, user_id: user.id, member_role: "member" },
          { room_id: dmRoomId, user_id: targetPlayerId, member_role: "member" },
        ]);
      }
    }

    if (dmRoomId) {
      await admin.from("messages").insert({
        room_id: dmRoomId,
        sender_id: null,
        kind: "system",
        body: `🔔 Nudge: ${nudgeText}`,
      });
    }

    return NextResponse.json({ ok: true, deduped: false });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
