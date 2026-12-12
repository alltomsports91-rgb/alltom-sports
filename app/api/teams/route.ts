import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canCreateTeam, canManageTeam, normalizeRole } from "@/lib/permissions";
import { normalizeSportKey } from "@/lib/sports";
import type { Organization, TeamListItem } from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/utils";

export async function GET(request: NextRequest) {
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

  const admin = createAdminClient();
  const [{ data: profile }, orgsRes] = await Promise.all([
    admin.from("profiles").select("id, role, team_id").eq("id", user.id).single(),
    admin.from("organizations").select("*").order("name"),
  ]);

  if (!profile) {
    return NextResponse.json({ ok: false, error: "Profile not found" }, { status: 404 });
  }

  const role = normalizeRole(profile.role);
  const organizations: Organization[] = orgsRes.error ? [] : (orgsRes.data as Organization[]) || [];

  // Prefer single-query list_my_teams RPC when teams_tab.sql migration is applied
  const { data: rpcTeams, error: rpcErr } = await supabase.rpc("list_my_teams");

  let teams: TeamListItem[] = [];
  if (!rpcErr && Array.isArray(rpcTeams)) {
    teams = (rpcTeams as TeamListItem[]).map((t) => ({
      ...t,
      player_count: Number(t.player_count ?? 0),
      can_manage: canManageTeam(role, t.my_member_type === "coach"),
    }));
  } else {
    // Graceful fallback if teams_tab.sql hasn't been executed in SQL Editor yet
    const [allTeamsRes, followRes, countsRes] = await Promise.all([
      admin.from("teams").select("*").order("name"),
      admin.from("team_follows").select("team_id").eq("user_id", user.id),
      admin.from("profiles").select("id, name, role, team_id, position, shirt_number"),
    ]);

    const followedSet = new Set(
      !followRes.error && followRes.data
        ? (followRes.data as { team_id: string }[]).map((f) => f.team_id)
        : []
    );

    const playerCounts = new Map<string, number>();
    const coachNames = new Map<string, string[]>();
    for (const p of (countsRes.data as Array<{
      id: string;
      name: string;
      role: string;
      team_id: string | null;
    }>) || []) {
      if (!p.team_id) continue;
      if (p.role === "player") {
        playerCounts.set(p.team_id, (playerCounts.get(p.team_id) ?? 0) + 1);
      } else if (p.role === "coach") {
        const arr = coachNames.get(p.team_id) || [];
        arr.push(p.name);
        coachNames.set(p.team_id, arr);
      }
    }

    const rawTeams = (allTeamsRes.data as Array<{
      id: string;
      name: string;
      logo_url: string | null;
      sport: string;
      created_at: string;
      updated_at?: string | null;
    }>) || [];

    teams = rawTeams
      .filter((t) => {
        if (role === "organizer") return true;
        if (role === "fan") return followedSet.has(t.id) || profile.team_id === t.id;
        return profile.team_id === t.id;
      })
      .map((t) => ({
        id: t.id,
        name: t.name,
        logo_url: t.logo_url,
        sport: normalizeSportKey(t.sport),
        organization_name: "Apex Sports Club",
        updated_at: t.updated_at || t.created_at,
        created_at: t.created_at,
        player_count: playerCounts.get(t.id) ?? 0,
        coach_names: coachNames.get(t.id) || [],
        my_member_type:
          profile.team_id === t.id
            ? role === "coach"
              ? "coach"
              : role === "player"
                ? "player"
                : null
            : null,
        is_following: followedSet.has(t.id),
        can_manage: canManageTeam(role, role === "coach" && profile.team_id === t.id),
      }));
  }

  const sportFilter = (request.nextUrl.searchParams.get("sport") || "").trim().toLowerCase();
  const qFilter = (request.nextUrl.searchParams.get("q") || "").trim().toLowerCase();

  const filtered = teams.filter((t) => {
    const matchesSport =
      !sportFilter || sportFilter === "all" || normalizeSportKey(t.sport) === sportFilter;
    const matchesQ =
      !qFilter ||
      t.name.toLowerCase().includes(qFilter) ||
      (t.organization_name || "").toLowerCase().includes(qFilter);
    return matchesSport && matchesQ;
  });

  return NextResponse.json({
    ok: true,
    teams: filtered,
    allUserSports: Array.from(new Set(teams.map((t) => normalizeSportKey(t.sport)))),
    organizations,
    role,
  });
}

export async function POST(request: NextRequest) {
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

  const admin = createAdminClient();
  const { data: prof } = await admin
    .from("profiles")
    .select("id, name, role")
    .eq("id", user.id)
    .single();

  if (!prof || !canCreateTeam(prof.role)) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: only coaches and organizers can create teams." },
      { status: 403 }
    );
  }

  const role = normalizeRole(prof.role);
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const sport = normalizeSportKey(body?.sport);
  const description = typeof body?.description === "string" ? body.description.trim() : null;
  const logoUrl = typeof body?.logo_url === "string" && body.logo_url.trim() ? body.logo_url.trim() : null;
  let organizationId =
    typeof body?.organization_id === "string" && body.organization_id.trim()
      ? body.organization_id.trim()
      : null;
  const newOrgName =
    typeof body?.new_organization_name === "string"
      ? body.new_organization_name.trim()
      : "";
  const chosenCoachId =
    role === "organizer" && typeof body?.coach_user_id === "string" && body.coach_user_id.trim()
      ? body.coach_user_id.trim()
      : null;

  if (!name || name.length < 2) {
    return NextResponse.json(
      { ok: false, error: "Team name must be at least 2 characters." },
      { status: 400 }
    );
  }

  if (newOrgName) {
    if (role !== "organizer") {
      return NextResponse.json(
        { ok: false, error: "Only organizers can create new organizations." },
        { status: 403 }
      );
    }
    const { data: existingOrg } = await admin
      .from("organizations")
      .select("id")
      .ilike("name", newOrgName)
      .maybeSingle();

    if (existingOrg?.id) {
      organizationId = existingOrg.id;
    } else {
      const { data: createdOrg, error: orgErr } = await admin
        .from("organizations")
        .insert({ name: newOrgName })
        .select("id")
        .single();
      if (orgErr) {
        return NextResponse.json({ ok: false, error: orgErr.message }, { status: 400 });
      }
      organizationId = createdOrg.id;
    }
  }

  // Validate uniqueness per organization
  let dupQuery = admin.from("teams").select("id").ilike("name", name);
  if (organizationId) {
    dupQuery = dupQuery.eq("organization_id", organizationId);
  }
  const { data: dup } = await dupQuery.limit(1);
  if (dup && dup.length > 0) {
    return NextResponse.json(
      { ok: false, error: "A team with that name already exists in this organization." },
      { status: 400 }
    );
  }

  const { data: team, error: createErr } = await admin
    .from("teams")
    .insert({
      name,
      sport,
      organization_id: organizationId,
      description,
      logo_url: logoUrl,
      created_by: user.id,
      updated_at: new Date().toISOString(),
    })
    .select("*")
    .single();

  if (createErr || !team) {
    return NextResponse.json(
      { ok: false, error: createErr?.message || "Could not create team." },
      { status: 400 }
    );
  }

  // Assign coach member automatically
  const coachToAssign = role === "coach" ? user.id : chosenCoachId;
  if (coachToAssign) {
    await admin.from("team_members").upsert(
      {
        team_id: team.id,
        user_id: coachToAssign,
        member_type: "coach",
        position: "Head coach",
        jersey_number: null,
        added_by: user.id,
      },
      { onConflict: "team_id,user_id" }
    );

    if (coachToAssign !== user.id) {
      await admin.from("notifications").insert({
        user_id: coachToAssign,
        text: `You were assigned as Coach of ${team.name}`,
        type: "team_role",
        link: `/teams/${team.id}`,
      });
    }
  }

  return NextResponse.json({ ok: true, team });
}
