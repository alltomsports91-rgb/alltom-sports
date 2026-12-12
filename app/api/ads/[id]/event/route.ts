import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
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
  const kind = body?.kind === "click" ? "click" : "impression";
  const sessionId =
    typeof body?.session_id === "string" && body.session_id.trim()
      ? body.session_id.trim().slice(0, 64)
      : "default";

  const admin = createAdminClient();
  await admin.from("ad_events").upsert(
    {
      ad_id: adId,
      user_id: user.id,
      kind,
      session_id: sessionId,
    },
    { onConflict: "ad_id,user_id,kind,session_id", ignoreDuplicates: true }
  );

  return NextResponse.json({ ok: true });
}
