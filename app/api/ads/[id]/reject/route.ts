import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canModerateAds } from "@/lib/permissions";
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
  const admin = createAdminClient();
  const { data: prof } = await admin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!prof || !canModerateAds(prof.role)) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: only organizers can reject ads." },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
  if (!reason) {
    return NextResponse.json(
      { ok: false, error: "A rejection reason is required." },
      { status: 400 }
    );
  }

  const { data: ad } = await admin
    .from("ads")
    .select("id, poster_id, title")
    .eq("id", adId)
    .maybeSingle();

  if (!ad) {
    return NextResponse.json({ ok: false, error: "Ad not found." }, { status: 404 });
  }

  const { error } = await admin
    .from("ads")
    .update({
      status: "rejected",
      rejection_reason: reason,
      is_featured: false,
      updated_at: new Date().toISOString(),
    })
    .eq("id", adId);

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }

  await admin.from("notifications").insert({
    user_id: ad.poster_id,
    text: `Your ad "${ad.title}" was rejected: ${reason}`,
    type: "ad_rejected",
    link: "/ads/mine",
  });

  return NextResponse.json({ ok: true });
}
