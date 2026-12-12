import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManageTeam, normalizeRole } from "@/lib/permissions";
import type { TeamDesignation, TeamMemberType } from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/utils";

async function authorizeManager(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
  teamId: string
) {
  const { data: prof } = await admin
    .from("profiles")
    .select("role, team_id")
    .eq("id", userId)
    .single();

  if (!prof) return { allowed: false, role: "fan" as const };
  const role = normalizeRole(prof.role);
  if (role === "organizer") return { allowed: true, role };
  if (role === "coach") {
    const { data: mem, error } = await admin
      .from("team_members")
      .select("id")
      .eq("team_id", teamId)
      .eq("user_id", userId)
      .eq("member_type", "coach")
      .maybeSingle();
    if (!error) return { allowed: canManageTeam(role, Boolean(mem)), role };
    return { allowed: canManageTeam(role, prof.team_id === teamId), role };
  }
  return { allowed: false, role };
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string; memberId: string }> }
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

  const { id: teamId, memberId } = await context.params;
  const admin = createAdminClient();
  const auth = await authorizeManager(admin, user.id, teamId);

  if (!auth.allowed) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: you cannot edit members of this team." },
      { status: 403 }
    );
  }

  const { data: existing } = await admin
    .from("team_members")
    .select("*")
    .eq("id", memberId)
    .eq("team_id", teamId)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ ok: false, error: "Team member not found." }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const nextType: TeamMemberType =
    body?.member_type === "coach" ||
    body?.member_type === "staff" ||
    body?.member_type === "player"
      ? body.member_type
      : existing.member_type;

  // Coach cannot demote themselves from their own team
  if (
    auth.role === "coach" &&
    existing.user_id === user.id &&
    existing.member_type === "coach" &&
    nextType !== "coach"
  ) {
    return NextResponse.json(
      { ok: false, error: "You cannot demote yourself from your own team." },
      { status: 403 }
    );
  }

  let jerseyNumber: number | null = null;
  if (nextType === "player") {
    const rawNum = Number(body?.jersey_number);
    if (
      body?.jersey_number === undefined ||
      body?.jersey_number === null ||
      body?.jersey_number === "" ||
      !Number.isInteger(rawNum) ||
      rawNum < 0 ||
      rawNum > 99
    ) {
      return NextResponse.json(
        { ok: false, error: "Jersey number between 0 and 99 is required for players." },
        { status: 400 }
      );
    }
    jerseyNumber = rawNum;
  }

  const position =
    typeof body?.position === "string" && body.position.trim()
      ? body.position.trim()
      : existing.position;

  const designation: TeamDesignation | null =
    body?.designation === "captain" || body?.designation === "vice_captain"
      ? body.designation
      : body?.designation === null || body?.designation === ""
        ? null
        : existing.designation;
  const replaceDesignation = Boolean(body?.replace_designation);

  if (jerseyNumber !== null) {
    const { data: dupJersey } = await admin
      .from("team_members")
      .select("id")
      .eq("team_id", teamId)
      .eq("jersey_number", jerseyNumber)
      .neq("id", memberId)
      .maybeSingle();

    if (dupJersey) {
      return NextResponse.json(
        { ok: false, error: `Jersey #${jerseyNumber} is already taken in this team.` },
        { status: 400 }
      );
    }
  }

  if (designation) {
    const { data: existingDes } = await admin
      .from("team_members")
      .select("id, guest_name, user:profiles!team_members_user_id_fkey(name)")
      .eq("team_id", teamId)
      .eq("designation", designation)
      .neq("id", memberId)
      .maybeSingle();

    if (existingDes) {
      if (!replaceDesignation) {
        const holder =
          (existingDes as unknown as { guest_name?: string; user?: { name?: string } }).user?.name ||
          (existingDes as unknown as { guest_name?: string }).guest_name ||
          "current holder";
        const label = designation === "captain" ? "Captain" : "Vice-captain";
        return NextResponse.json(
          {
            ok: false,
            code: "DESIGNATION_EXISTS",
            holderName: holder,
            error: `${holder} is currently ${label}. Replace them?`,
          },
          { status: 409 }
        );
      }

      await admin
        .from("team_members")
        .update({ designation: null })
        .eq("id", existingDes.id);
    }
  }

  const { data: updated, error: updErr } = await admin
    .from("team_members")
    .update({
      member_type: nextType,
      jersey_number: jerseyNumber,
      position,
      designation,
      updated_at: new Date().toISOString(),
    })
    .eq("id", memberId)
    .select("*")
    .single();

  if (updErr) {
    return NextResponse.json({ ok: false, error: updErr.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, member: updated });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string; memberId: string }> }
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

  const { id: teamId, memberId } = await context.params;
  const admin = createAdminClient();
  const auth = await authorizeManager(admin, user.id, teamId);

  if (!auth.allowed) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: you cannot remove members from this team." },
      { status: 403 }
    );
  }

  const { data: existing } = await admin
    .from("team_members")
    .select("id, user_id, member_type")
    .eq("id", memberId)
    .eq("team_id", teamId)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ ok: false, error: "Member not found." }, { status: 404 });
  }

  if (
    auth.role === "coach" &&
    existing.user_id === user.id &&
    existing.member_type === "coach"
  ) {
    return NextResponse.json(
      { ok: false, error: "Coaches cannot remove themselves from their own team." },
      { status: 403 }
    );
  }

  const { error } = await admin.from("team_members").delete().eq("id", memberId);
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
