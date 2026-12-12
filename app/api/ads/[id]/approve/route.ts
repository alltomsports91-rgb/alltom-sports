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
      { ok: false, error: "Forbidden: only organizers can approve ads." },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const featured = Boolean(body?.featured);

  const { data, error } = await admin.rpc("approve_ad", {
    p_ad_id: adId,
    p_actor_id: user.id,
    p_featured: featured,
  });

  if (error || !data?.ok) {
    return NextResponse.json(
      { ok: false, error: error?.message || data?.error || "Could not approve ad." },
      { status: 400 }
    );
  }

  return NextResponse.json(data);
}
