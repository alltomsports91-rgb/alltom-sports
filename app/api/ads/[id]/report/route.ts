import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { AD_REPORT_REASONS } from "@/lib/ads";
import { isSupabaseConfigured } from "@/lib/utils";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Supabase not configured" }, { status: 500 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { id: adId } = await context.params;
  const body = await request.json().catch(() => null);
  const reason =
    typeof body?.reason === "string" &&
    (AD_REPORT_REASONS as readonly string[]).includes(body.reason)
      ? body.reason
      : typeof body?.reason === "string" && body.reason.trim()
        ? body.reason.trim().slice(0, 120)
        : "Other";

  const admin = createAdminClient();
  const { data: ad } = await admin
    .from("ads")
    .select("id, poster_id")
    .eq("id", adId)
    .maybeSingle();

  if (!ad) {
    return NextResponse.json({ ok: false, error: "Ad not found." }, { status: 404 });
  }

  if (ad.poster_id === user.id) {
    return NextResponse.json({ ok: false, error: "Cannot report your own ad." }, { status: 400 });
  }

  const { error } = await admin.from("ad_reports").upsert(
    { ad_id: adId, reporter_id: user.id, reason },
    { onConflict: "ad_id,reporter_id" }
  );

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
