import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canCreateTeam } from "@/lib/permissions";
import { isSupabaseConfigured } from "@/lib/utils";

export async function GET(request: NextRequest) {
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

  if (!prof || !canCreateTeam(prof.role)) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: only coaches and organizers can search users." },
      { status: 403 }
    );
  }

  const q = (request.nextUrl.searchParams.get("q") || "").trim();
  const roleFilter = (request.nextUrl.searchParams.get("role") || "").trim();
  const excludeTeam = (request.nextUrl.searchParams.get("exclude_team") || "").trim();

  if (q.length < 2) {
    return NextResponse.json({ ok: true, users: [] });
  }

  let excludeIds = new Set<string>();
  if (excludeTeam) {
    const { data: existingMembers } = await admin
      .from("team_members")
      .select("user_id")
      .eq("team_id", excludeTeam)
      .not("user_id", "is", null);

    excludeIds = new Set(
      (existingMembers || [])
        .map((m: { user_id: string | null }) => m.user_id)
        .filter((id): id is string => Boolean(id))
    );
  }

  let query = admin
    .from("profiles")
    .select("id, name, avatar_url, role")
    .ilike("name", `%${q}%`)
    .order("name")
    .limit(20);

  if (roleFilter) {
    query = query.eq("role", roleFilter);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }

  const users = (data || [])
    .filter((u: { id: string }) => !excludeIds.has(u.id))
    .slice(0, 10);

  return NextResponse.json({ ok: true, users });
}
