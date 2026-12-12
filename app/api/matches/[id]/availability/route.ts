import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canSeeAvailability, canSetAvailability } from "@/lib/permissions";
import { dispatchRoomMessageNotifications } from "@/lib/chatServer";
import type { ChatRoom, MatchAvailability, Profile } from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/utils";

function extractTeamName(
  rel: unknown,
  fallback: string
): string {
  const obj = Array.isArray(rel) ? rel[0] : rel;
  if (obj && typeof obj === "object" && "name" in obj && typeof (obj as { name?: unknown }).name === "string") {
    return (obj as { name: string }).name;
  }
  return fallback;
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Supabase not configured" },
      { status: 500 }
    );
  }

  const { id: matchId } = await context.params;
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const admin = createAdminClient();
    const { data: viewer } = await admin
      .from("profiles")
      .select("id, role, team_id")
      .eq("id", user.id)
      .single();

    if (!viewer || !canSeeAvailability(viewer.role)) {
      return NextResponse.json(
        { ok: false, error: "Forbidden: only coaches and organizers can view availability." },
        { status: 403 }
      );
    }

    const { data: match } = await admin
      .from("matches")
      .select(
        "id, home_team_id, away_team_id, status, starts_at, home_team:teams!matches_home_team_id_fkey(id, name), away_team:teams!matches_away_team_id_fkey(id, name)"
      )
      .eq("id", matchId)
      .single();

    if (!match) {
      return NextResponse.json({ ok: false, error: "Match not found." }, { status: 404 });
    }

    const teamIds =
      viewer.role === "organizer"
        ? [match.home_team_id, match.away_team_id]
        : viewer.team_id
        ? [viewer.team_id].filter(
            (tid) => tid === match.home_team_id || tid === match.away_team_id
          )
        : [];

    if (teamIds.length === 0) {
      return NextResponse.json({ ok: true, groups: [] });
    }

    const [{ data: players }, { data: rows }] = await Promise.all([
      admin
        .from("profiles")
        .select("*")
        .eq("role", "player")
        .in("team_id", teamIds)
        .order("shirt_number", { ascending: true, nullsFirst: false })
        .order("name", { ascending: true }),
      admin
        .from("match_availability")
        .select("*, player:profiles!match_availability_player_id_fkey(*)")
        .eq("match_id", matchId),
    ]);

    const allPlayers = (players as Profile[]) || [];
    const availRows = (rows as MatchAvailability[]) || [];
    const byPlayer = new Map<string, MatchAvailability>();
    for (const r of availRows) {
      byPlayer.set(r.player_id, r);
    }

    const homeName = extractTeamName(match.home_team, "Home");
    const awayName = extractTeamName(match.away_team, "Away");

    const groups = teamIds.map((tid) => {
      const teamPlayers = allPlayers.filter((p) => p.team_id === tid);
      const not_playing: { player: Profile; availability: MatchAvailability }[] = [];
      const no_reply: { player: Profile }[] = [];
      const playing: { player: Profile; availability: MatchAvailability }[] = [];

      for (const p of teamPlayers) {
        const row = byPlayer.get(p.id);
        if (!row) {
          no_reply.push({ player: p });
        } else if (row.status === "not_playing") {
          not_playing.push({ player: p, availability: row });
        } else {
          playing.push({ player: p, availability: row });
        }
      }

      return {
        teamId: tid,
        teamName: tid === match.home_team_id ? homeName : awayName,
        not_playing,
        no_reply,
        playing,
      };
    });

    return NextResponse.json({ ok: true, groups });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Supabase not configured" },
      { status: 500 }
    );
  }

  const { id: matchId } = await context.params;
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const status = body?.status as string | undefined;
  const cleanReason =
    typeof body?.reason === "string" ? body.reason.trim().slice(0, 140) : "";

  if (status !== "playing" && status !== "not_playing") {
    return NextResponse.json(
      { ok: false, error: "Status must be 'playing' or 'not_playing'." },
      { status: 400 }
    );
  }

  try {
    const admin = createAdminClient();

    const [{ data: profile }, { data: match }, { data: existingRow }] = await Promise.all([
      admin.from("profiles").select("id, name, role, team_id").eq("id", user.id).single(),
      admin
        .from("matches")
        .select(
          "id, status, starts_at, home_team_id, away_team_id, home_team:teams!matches_home_team_id_fkey(name), away_team:teams!matches_away_team_id_fkey(name)"
        )
        .eq("id", matchId)
        .single(),
      admin
        .from("match_availability")
        .select("status")
        .eq("match_id", matchId)
        .eq("player_id", user.id)
        .maybeSingle(),
    ]);

    if (!profile) {
      return NextResponse.json({ ok: false, error: "Profile not found." }, { status: 404 });
    }

    if (!canSetAvailability(profile.role)) {
      return NextResponse.json(
        { ok: false, error: "Forbidden: only players can answer Playing / Not playing." },
        { status: 403 }
      );
    }

    if (!match) {
      return NextResponse.json({ ok: false, error: "Match not found." }, { status: 404 });
    }

    if (match.status !== "upcoming" || new Date(match.starts_at).getTime() <= Date.now()) {
      return NextResponse.json(
        { ok: false, error: "Responses are closed because this match has already started or finished." },
        { status: 400 }
      );
    }

    if (
      !profile.team_id ||
      (profile.team_id !== match.home_team_id && profile.team_id !== match.away_team_id)
    ) {
      return NextResponse.json(
        { ok: false, error: "You can only respond for upcoming matches involving your team." },
        { status: 403 }
      );
    }

    const reasonToSave = status === "not_playing" && cleanReason ? cleanReason : null;

    const { data: saved, error: upsertError } = await admin
      .from("match_availability")
      .upsert(
        {
          match_id: matchId,
          player_id: user.id,
          status,
          reason: reasonToSave,
          responded_at: new Date().toISOString(),
        },
        { onConflict: "match_id,player_id" }
      )
      .select("*, player:profiles!match_availability_player_id_fkey(*)")
      .single();

    if (upsertError) {
      return NextResponse.json({ ok: false, error: upsertError.message }, { status: 400 });
    }

    const prevStatus = existingRow?.status as string | undefined;
    const shouldNotifyOut = status === "not_playing";
    const shouldNotifyBack = status === "playing" && prevStatus === "not_playing";

    if (shouldNotifyOut || shouldNotifyBack) {
      const homeName = extractTeamName(match.home_team, "Home");
      const awayName = extractTeamName(match.away_team, "Away");
      const dateStr = new Date(match.starts_at).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });

      const notifText = shouldNotifyOut
        ? `${profile.name} can't make it to ${homeName} vs ${awayName} on ${dateStr}. Reason: ${
            reasonToSave || "Not specified"
          }`
        : `${profile.name} is available again for ${homeName} vs ${awayName} on ${dateStr}`;

      const link = `/schedule/${matchId}`;

      const [{ data: teamCoaches }, { data: organizers }] = await Promise.all([
        admin
          .from("profiles")
          .select("id")
          .eq("role", "coach")
          .eq("team_id", profile.team_id),
        admin.from("profiles").select("id").eq("role", "organizer"),
      ]);

      const recipientIds = Array.from(
        new Set([
          ...((teamCoaches || []).map((c) => c.id)),
          ...((organizers || []).map((o) => o.id)),
        ])
      );

      if (recipientIds.length > 0) {
        // Deduplicate notifications within 1 minute per recipient
        const oneMinAgo = new Date(Date.now() - 60_000).toISOString();
        const { data: recentNotifs } = await admin
          .from("notifications")
          .select("user_id")
          .in("user_id", recipientIds)
          .eq("type", "availability")
          .eq("link", link)
          .gte("created_at", oneMinAgo);

        const recentlyNotified = new Set((recentNotifs || []).map((n) => n.user_id));
        const toInsert = recipientIds
          .filter((rid) => !recentlyNotified.has(rid))
          .map((rid) => ({
            user_id: rid,
            type: "availability",
            text: notifText,
            link,
          }));

        if (toInsert.length > 0) {
          await admin.from("notifications").insert(toInsert);
        }
      }

      // Post system message into that team's private team chat room
      const { data: teamRoom } = await admin
        .from("chat_rooms")
        .select("*")
        .eq("type", "team")
        .eq("team_id", profile.team_id)
        .maybeSingle();

      if (teamRoom) {
        const sysMsg = shouldNotifyOut
          ? `${profile.name} can't make it to ${homeName} vs ${awayName}. Reason: ${
              reasonToSave || "Not specified"
            }`
          : `${profile.name} is available again for ${homeName} vs ${awayName}`;

        await admin.from("messages").insert({
          room_id: teamRoom.id,
          sender_id: null,
          kind: "system",
          body: sysMsg,
        });

        await dispatchRoomMessageNotifications({
          admin,
          room: teamRoom as ChatRoom,
          senderId: profile.id,
          senderName: profile.name,
          previewText: sysMsg,
        });
      }
    }

    // Compute fresh counts for the player's team
    const [{ data: teamPlayers }, { data: teamAvail }] = await Promise.all([
      admin
        .from("profiles")
        .select("id")
        .eq("role", "player")
        .eq("team_id", profile.team_id),
      admin
        .from("match_availability")
        .select("player_id, status")
        .eq("match_id", matchId),
    ]);

    const playerSet = new Set((teamPlayers || []).map((p) => p.id));
    let playingCount = 0;
    let outCount = 0;
    let answeredCount = 0;

    for (const r of teamAvail || []) {
      if (!playerSet.has(r.player_id)) continue;
      answeredCount += 1;
      if (r.status === "playing") playingCount += 1;
      else if (r.status === "not_playing") outCount += 1;
    }

    return NextResponse.json({
      ok: true,
      availability: saved,
      counts: {
        playing: playingCount,
        not_playing: outCount,
        no_reply: Math.max(0, playerSet.size - answeredCount),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
