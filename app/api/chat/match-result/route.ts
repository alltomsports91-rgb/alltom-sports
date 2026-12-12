import { NextRequest, NextResponse } from "next/server";
import { canEditTeamData } from "@/lib/permissions";
import { getAuthedChatUser } from "@/lib/chatServer";
import { isSupabaseConfigured } from "@/lib/utils";

function extractTeamName(rel: unknown, fallback: string): string {
  const obj = Array.isArray(rel) ? rel[0] : rel;
  if (obj && typeof obj === "object" && "name" in obj && typeof (obj as { name?: unknown }).name === "string") {
    return (obj as { name: string }).name;
  }
  return fallback;
}

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Supabase not configured" }, { status: 500 });
  }
  const auth = await getAuthedChatUser();
  if (!auth) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { profile, admin } = auth;
  if (!canEditTeamData(profile.role)) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: only coaches can publish match results." },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const matchId = typeof body?.match_id === "string" ? body.match_id.trim() : "";
  const homeScore = Number(body?.home_score);
  const awayScore = Number(body?.away_score);
  const summary = typeof body?.summary === "string" ? body.summary.trim() : undefined;

  if (!matchId || !Number.isInteger(homeScore) || homeScore < 0 || !Number.isInteger(awayScore) || awayScore < 0) {
    return NextResponse.json(
      { ok: false, error: "Valid match_id and non-negative integer scores required." },
      { status: 400 }
    );
  }

  const updates: Record<string, unknown> = {
    status: "completed",
    home_score: homeScore,
    away_score: awayScore,
  };
  if (summary !== undefined) {
    updates.summary = summary || null;
  }

  const { data: match, error: updErr } = await admin
    .from("matches")
    .update(updates)
    .eq("id", matchId)
    .select(
      "id, home_team:teams!matches_home_team_id_fkey(name), away_team:teams!matches_away_team_id_fkey(name)"
    )
    .single();

  if (updErr || !match) {
    return NextResponse.json(
      { ok: false, error: updErr?.message || "Match not found." },
      { status: 400 }
    );
  }

  const homeName = extractTeamName(match.home_team, "Home");
  const awayName = extractTeamName(match.away_team, "Away");

  const { data: matchRoom } = await admin
    .from("chat_rooms")
    .select("id")
    .eq("type", "match")
    .eq("match_id", matchId)
    .maybeSingle();

  if (matchRoom) {
    await admin.from("messages").insert({
      room_id: matchRoom.id,
      sender_id: null,
      kind: "system",
      body: `Full time: ${homeName} ${homeScore}-${awayScore} ${awayName}`,
    });
  }

  return NextResponse.json({ ok: true, room_id: matchRoom?.id ?? null });
}
