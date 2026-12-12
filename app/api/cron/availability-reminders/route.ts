import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canCreateMatch, canSendNudge } from "@/lib/permissions";
import { isSupabaseConfigured } from "@/lib/utils";

function extractTeamName(rel: unknown, fallback: string): string {
  const obj = Array.isArray(rel) ? rel[0] : rel;
  if (obj && typeof obj === "object" && "name" in obj && typeof (obj as { name?: unknown }).name === "string") {
    return (obj as { name: string }).name;
  }
  return fallback;
}

async function runReminderJob(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Supabase not configured" },
      { status: 500 }
    );
  }

  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  const hasValidCronSecret = Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`);

  if (!hasValidCronSecret) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }
    const adminCheck = createAdminClient();
    const { data: prof } = await adminCheck
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (!prof || (!canSendNudge(prof.role) && !canCreateMatch(prof.role))) {
      return NextResponse.json(
        { ok: false, error: "Forbidden: coach or organizer access required." },
        { status: 403 }
      );
    }
  }

  try {
    const admin = createAdminClient();
    const now = new Date();
    const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    const { data: matches, error: matchErr } = await admin
      .from("matches")
      .select(
        "id, home_team_id, away_team_id, starts_at, home_team:teams!matches_home_team_id_fkey(name), away_team:teams!matches_away_team_id_fkey(name)"
      )
      .eq("status", "upcoming")
      .gt("starts_at", now.toISOString())
      .lte("starts_at", in24h.toISOString());

    if (matchErr) {
      return NextResponse.json({ ok: false, error: matchErr.message }, { status: 400 });
    }

    if (!matches || matches.length === 0) {
      return NextResponse.json({ ok: true, matchesChecked: 0, remindersSent: 0 });
    }

    let remindersSent = 0;

    for (const m of matches) {
      const link = `/schedule/${m.id}`;
      const [{ data: players }, { data: responses }, { data: existingReminders }] =
        await Promise.all([
          admin
            .from("profiles")
            .select("id")
            .eq("role", "player")
            .in("team_id", [m.home_team_id, m.away_team_id]),
          admin
            .from("match_availability")
            .select("player_id")
            .eq("match_id", m.id),
          admin
            .from("notifications")
            .select("user_id")
            .eq("type", "availability_reminder")
            .eq("link", link),
        ]);

      const respondedSet = new Set((responses || []).map((r) => r.player_id));
      const alreadyReminded = new Set((existingReminders || []).map((n) => n.user_id));

      const homeName = extractTeamName(m.home_team, "Home");
      const awayName = extractTeamName(m.away_team, "Away");

      const toInsert = (players || [])
        .filter((p) => !respondedSet.has(p.id) && !alreadyReminded.has(p.id))
        .map((p) => ({
          user_id: p.id,
          type: "availability_reminder",
          text: `Kickoff within 24h! Please confirm Playing or Not playing for ${homeName} vs ${awayName}`,
          link,
        }));

      if (toInsert.length > 0) {
        await admin.from("notifications").insert(toInsert);
        remindersSent += toInsert.length;
      }
    }

    return NextResponse.json({
      ok: true,
      matchesChecked: matches.length,
      remindersSent,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  return runReminderJob(request);
}

export async function POST(request: NextRequest) {
  return runReminderJob(request);
}
