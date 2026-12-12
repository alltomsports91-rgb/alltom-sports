import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canModerateAds } from "@/lib/permissions";
import { isSupabaseConfigured } from "@/lib/utils";

export async function GET() {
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

  const admin = createAdminClient();
  const { data: prof } = await admin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!prof || !canModerateAds(prof.role)) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: only organizers can view the moderation queue." },
      { status: 403 }
    );
  }

  const [pendingRes, flaggedRes] = await Promise.all([
    admin
      .from("ads")
      .select(
        "*, poster:profiles!ads_poster_id_fkey(id, name, avatar_url, role), slots:ad_slots(*)"
      )
      .eq("status", "pending")
      .order("created_at", { ascending: true }),
    admin
      .from("ads")
      .select(
        "*, poster:profiles!ads_poster_id_fkey(id, name, avatar_url, role), slots:ad_slots(*)"
      )
      .eq("status", "paused")
      .gte("report_count", 3)
      .order("updated_at", { ascending: false }),
  ]);

  if (pendingRes.error) {
    return NextResponse.json({ ok: false, error: pendingRes.error.message }, { status: 400 });
  }

  return NextResponse.json({
    ok: true,
    pending: pendingRes.data || [],
    flagged: flaggedRes.data || [],
  });
}
