import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canAnnounce, canCreateMatch, canEditTeamData } from "@/lib/permissions";
import { isSupabaseConfigured } from "@/lib/utils";

export async function POST(request: NextRequest) {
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

  const { data: prof } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  const allowed =
    canAnnounce(prof?.role) ||
    canCreateMatch(prof?.role) ||
    canEditTeamData(prof?.role);

  if (!allowed) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: organizer or coach access required." },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  const link = typeof body?.link === "string" ? body.link.trim() : "/schedule";

  if (!text) {
    return NextResponse.json({ ok: false, error: "Notification text required" }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: users } = await admin.from("profiles").select("id");

  if (users && users.length > 0) {
    const rows = users.map((u) => ({
      user_id: u.id,
      text,
      link,
    }));
    const { error } = await admin.from("notifications").insert(rows);
    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    }
  }

  return NextResponse.json({ ok: true });
}
