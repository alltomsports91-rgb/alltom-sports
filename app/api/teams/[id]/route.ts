import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canDeleteTeam, canManageTeam, normalizeRole } from "@/lib/permissions";
import { normalizePositionForSport, normalizeSportKey } from "@/lib/sports";
import type { TeamRosterMember } from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/utils";

async function checkTeamManageAccess(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
  teamId: string
) {
  const { data: prof } = await admin
    .from("profiles")
    .select("id, role, team_id")
    .eq("id", userId)
    .single();

  if (!prof) return { allowed: false, role: "fan" as const, isTeamCoach: false };
  const role = normalizeRole(prof.role);
  if (role === "organizer") return { allowed: true, role, isTeamCoach: false };

  let isTeamCoach = false;
  if (role === "coach") {
    const { data: mem, error: memErr } = await admin
      .from("team_members")
      .select("id")
      .eq("team_id", teamId)
      .eq("user_id", userId)
      .eq("member_type", "coach")
      .maybeSingle();

    if (!memErr) {
      isTeamCoach = Boolean(mem);
    } else {
      isTeamCoach = prof.team_id === teamId;
    }
  }

  return {
    allowed: canManageTeam(role, isTeamCoach),
    role,
    isTeamCoach,
  };
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Supabase not configured" }, { status: 500 });
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { id: teamId } = await context.params;
  const admin = createAdminClient();

  const [teamRes, rosterRpcRes, matchesRes, followRes, orgsRes, access] =
    await Promise.all([
      admin.from("teams").select("*").eq("id", teamId).maybeSingle(),
      admin.rpc("get_team_roster", { p_team_id: teamId }),
      admin
        .from("matches")
        .select(
          "*, home_team:teams!matches_home_team_id_fkey(*), away_team:teams!matches_away_team_id_fkey(*)"
        )
        .or(`home_team_id.eq.${teamId},away_team_id.eq.${teamId}`)
        .order("starts_at", { ascending: false })
        .limit(12),
      admin
        .from("team_follows")
        .select("team_id")
        .eq("team_id", teamId)
        .eq("user_id", user.id)
        .maybeSingle(),
      admin.from("organizations").select("*").order("name"),
      checkTeamManageAccess(admin, user.id, teamId),
    ]);

  if (teamRes.error || !teamRes.data) {
    return NextResponse.json({ ok: false, error: "Team not found." }, { status: 404 });
  }

  const rawTeam = teamRes.data as {
    id: string;
    name: string;
    logo_url: string | null;
    sport: string;
    organization_id?: string | null;
    description?: string | null;
    created_by?: string | null;
    updated_at?: string | null;
    created_at?: string;
  };

  let orgName = "Apex Sports Club";
  if (rawTeam.organization_id && !orgsRes.error && orgsRes.data) {
    const foundOrg = (orgsRes.data as Array<{ id: string; name: string }>).find(
      (o) => o.id === rawTeam.organization_id
    );
    if (foundOrg) orgName = foundOrg.name;
  }

  let roster: TeamRosterMember[] = [];
  if (!rosterRpcRes.error && Array.isArray(rosterRpcRes.data)) {
    roster = rosterRpcRes.data as TeamRosterMember[];
  } else {
    // Fallback if get_team_roster RPC isn't deployed yet
    const { data: fallbackProfiles } = await admin
      .from("profiles")
      .select("id, name, avatar_url, role, position, shirt_number, created_at")
      .eq("team_id", teamId)
      .in("role", ["coach", "player"])
      .order("role")
      .order("shirt_number", { ascending: true, nullsFirst: false })
      .order("name");

    roster = ((fallbackProfiles as Array<{
      id: string;
      name: string;
      avatar_url: string | null;
      role: "coach" | "player";
      position: string | null;
      shirt_number: number | null;
      created_at: string;
    }>) || []).map((p) => ({
      id: p.id,
      team_id: teamId,
      user_id: p.id,
      guest_name: null,
      full_name: p.name,
      avatar_url: p.avatar_url,
      user_role: p.role,
      member_type: p.role === "coach" ? "coach" : "player",
      jersey_number: p.role === "coach" ? null : p.shirt_number,
      position:
        p.role === "coach"
          ? "Head coach"
          : normalizePositionForSport(rawTeam.sport, p.position),
      designation: null,
      is_guest: false,
      created_at: p.created_at,
    }));
  }

  return NextResponse.json({
    ok: true,
    team: {
      ...rawTeam,
      sport: normalizeSportKey(rawTeam.sport),
      organization_name: orgName,
      updated_at: rawTeam.updated_at || rawTeam.created_at,
    },
    roster,
    matches: matchesRes.data || [],
    organizations: orgsRes.error ? [] : orgsRes.data || [],
    isFollowing: Boolean(!followRes.error && followRes.data),
    canManage: access.allowed,
    canDelete: canDeleteTeam(access.role),
    viewerRole: access.role,
  });
}

export async function PATCH(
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

  const { id: teamId } = await context.params;
  const admin = createAdminClient();
  const access = await checkTeamManageAccess(admin, user.id, teamId);

  if (!access.allowed) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: you cannot edit this team." },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body?.name === "string" && body.name.trim()) {
    updates.name = body.name.trim();
  }
  if (typeof body?.sport === "string" && body.sport.trim()) {
    updates.sport = normalizeSportKey(body.sport);
  }
  if (typeof body?.description === "string") {
    updates.description = body.description.trim();
  }
  if (typeof body?.organization_id === "string" && body.organization_id.trim()) {
    updates.organization_id = body.organization_id.trim();
  }
  if (typeof body?.logo_url === "string") {
    updates.logo_url = body.logo_url.trim() || null;
  }

  const { data, error } = await admin
    .from("teams")
    .update(updates)
    .eq("id", teamId)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, team: data });
}

export async function DELETE(
  _request: NextRequest,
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

  const { id: teamId } = await context.params;
  const admin = createAdminClient();
  const { data: prof } = await admin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!prof || !canDeleteTeam(prof.role)) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: only organizers can delete teams." },
      { status: 403 }
    );
  }

  const { error } = await admin.from("teams").delete().eq("id", teamId);
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
