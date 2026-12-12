import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/utils";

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
  const stars = Number(body?.stars);

  if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
    return NextResponse.json(
      { ok: false, error: "Rating must be between 1 and 5 stars." },
      { status: 400 }
    );
  }

  try {
    const admin = createAdminClient();
    const { data: match } = await admin
      .from("matches")
      .select(
        "id, status, home_team:teams!matches_home_team_id_fkey(name), away_team:teams!matches_away_team_id_fkey(name)"
      )
      .eq("id", matchId)
      .single();

    if (!match) {
      return NextResponse.json({ ok: false, error: "Match not found." }, { status: 404 });
    }

    if (match.status !== "completed") {
      return NextResponse.json(
        { ok: false, error: "Rating opens after full time." },
        { status: 400 }
      );
    }

    const { error: upsertError } = await admin
      .from("match_ratings")
      .upsert(
        { match_id: matchId, user_id: user.id, stars },
        { onConflict: "match_id,user_id" }
      );

    if (upsertError) {
      return NextResponse.json({ ok: false, error: upsertError.message }, { status: 400 });
    }

    const homeRel = match.home_team as unknown as { name?: string } | { name?: string }[] | null;
    const awayRel = match.away_team as unknown as { name?: string } | { name?: string }[] | null;
    const homeName = (Array.isArray(homeRel) ? homeRel[0]?.name : homeRel?.name) ?? "Home";
    const awayName = (Array.isArray(awayRel) ? awayRel[0]?.name : awayRel?.name) ?? "Away";

    const { data: rewardData, error: rewardError } = await admin.rpc("award_once_points", {
      p_user_id: user.id,
      p_delta: 5,
      p_reason: `match_rating:${matchId}`,
      p_notif_text: `Earned +5 pts for rating ${homeName} vs ${awayName}`,
      p_notif_link: `/schedule/${matchId}#fans`,
    });

    if (rewardError) {
      return NextResponse.json({ ok: false, error: rewardError.message }, { status: 400 });
    }

    const { data: allRatings } = await admin
      .from("match_ratings")
      .select("stars")
      .eq("match_id", matchId);

    const count = allRatings?.length ?? 0;
    const average =
      count > 0
        ? Number(
            ((allRatings?.reduce((sum, r) => sum + r.stars, 0) ?? 0) / count).toFixed(1)
          )
        : 0;

    return NextResponse.json({
      ok: true,
      average,
      count,
      userRating: stars,
      awarded: Boolean(rewardData?.awarded),
      delta: Number(rewardData?.delta ?? 0),
      new_balance: rewardData?.new_balance ?? null,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
