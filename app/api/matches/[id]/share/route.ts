import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/utils";

export async function POST(
  _request: NextRequest,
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

  try {
    const admin = createAdminClient();
    const { data: match } = await admin
      .from("matches")
      .select(
        "id, status, home_score, away_score, venue, home_team:teams!matches_home_team_id_fkey(name), away_team:teams!matches_away_team_id_fkey(name)"
      )
      .eq("id", matchId)
      .single();

    if (!match) {
      return NextResponse.json({ ok: false, error: "Match not found." }, { status: 404 });
    }

    const homeRel = match.home_team as unknown as { name?: string } | { name?: string }[] | null;
    const awayRel = match.away_team as unknown as { name?: string } | { name?: string }[] | null;
    const homeName = (Array.isArray(homeRel) ? homeRel[0]?.name : homeRel?.name) ?? "Home";
    const awayName = (Array.isArray(awayRel) ? awayRel[0]?.name : awayRel?.name) ?? "Away";

    const bodyText =
      match.status === "completed"
        ? `Full time: ${homeName} ${match.home_score ?? 0}-${match.away_score ?? 0} ${awayName} at ${match.venue}. View full match stats, timeline & fan votes: /schedule/${matchId}`
        : `Matchday ahead: ${homeName} vs ${awayName} at ${match.venue}. Join the build-up: /schedule/${matchId}`;

    // Spec requirement: Reward NO points for Share to Wall.
    const { data: inserted, error: insertError } = await admin
      .from("posts")
      .insert({
        author_id: user.id,
        body: bodyText,
        media_type: "text",
        is_reel: false,
        is_announcement: false,
        is_pinned: false,
        match_id: matchId,
      })
      .select("id")
      .single();

    if (insertError) {
      return NextResponse.json({ ok: false, error: insertError.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true, post_id: inserted?.id ?? null });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
