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

  if (!prof) return false;
  const role = normalizeRole(prof.role);
  if (role === "organizer") return true;
  if (role === "coach") {
    const { data: mem, error } = await admin
      .from("team_members")
      .select("id")
      .eq("team_id", teamId)
      .eq("user_id", userId)
      .eq("member_type", "coach")
      .maybeSingle();
    if (!error) return canManageTeam(role, Boolean(mem));
    return canManageTeam(role, prof.team_id === teamId);
  }
  return false;
}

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

  const { id: teamId } = await context.params;
  const admin = createAdminClient();

  const allowed = await authorizeManager(admin, user.id, teamId);
  if (!allowed) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: only this team's coach or an organizer can add members." },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const userId = typeof body?.user_id === "string" && body.user_id.trim() ? body.user_id.trim() : null;
  const guestName = typeof body?.guest_name === "string" ? body.guest_name.trim() : null;
  const memberType: TeamMemberType =
    body?.member_type === "coach" || body?.member_type === "staff" ? body.member_type : "player";
  const position = typeof body?.position === "string" ? body.position.trim() : "";
  const designation: TeamDesignation | null =
    body?.designation === "captain" || body?.designation === "vice_captain"
      ? body.designation
      : null;
  const replaceDesignation = Boolean(body?.replace_designation);

  if (!userId && !guestName) {
    return NextResponse.json(
      { ok: false, error: "Select a registered user or enter a guest player name." },
      { status: 400 }
    );
  }

  let jerseyNumber: number | null = null;
  if (memberType === "player") {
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

  if (!position) {
    return NextResponse.json(
      { ok: false, error: "Position or staff role is required." },
      { status: 400 }
    );
  }

  // Check duplicate user membership
  if (userId) {
    const { data: existingUser } = await admin
      .from("team_members")
      .select("id")
      .eq("team_id", teamId)
      .eq("user_id", userId)
      .maybeSingle();

    if (existingUser) {
      return NextResponse.json(
        { ok: false, error: "This user is already a member of this team." },
        { status: 400 }
      );
    }
  }

  // Check duplicate jersey number
  if (jerseyNumber !== null) {
    const { data: dupJersey } = await admin
      .from("team_members")
      .select("id, guest_name, user_id")
      .eq("team_id", teamId)
      .eq("jersey_number", jerseyNumber)
      .maybeSingle();

    if (dupJersey) {
      return NextResponse.json(
        { ok: false, error: `Jersey #${jerseyNumber} is already taken in this team.` },
        { status: 400 }
      );
    }
  }

  // Check duplicate captain / vice-captain
  if (designation) {
    const { data: existingDes } = await admin
      .from("team_members")
      .select("id, guest_name, user_id, user:profiles!team_members_user_id_fkey(name)")
      .eq("team_id", teamId)
      .eq("designation", designation)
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

  const { data: teamInfo } = await admin
    .from("teams")
    .select("name")
    .eq("id", teamId)
    .single();

  const { data: inserted, error: insertErr } = await admin
    .from("team_members")
    .insert({
      team_id: teamId,
      user_id: userId,
      guest_name: userId ? null : guestName,
      member_type: memberType,
      jersey_number: jerseyNumber,
      position,
      designation,
      added_by: user.id,
    })
    .select("*")
    .single();

  if (insertErr) {
    return NextResponse.json({ ok: false, error: insertErr.message }, { status: 400 });
  }

  if (userId) {
    const roleText =
      jerseyNumber !== null ? `#${jerseyNumber} ${position}` : position;
    await admin.from("notifications").insert({
      user_id: userId,
      text: `You were added to ${teamInfo?.name || "a team"} as ${roleText}`,
      type: "team_added",
      link: `/teams/${teamId}`,
    });
  }

  return NextResponse.json({ ok: true, member: inserted });
}
