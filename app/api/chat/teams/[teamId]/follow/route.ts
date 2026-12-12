import { NextRequest, NextResponse } from "next/server";
import { getAuthedChatUser } from "@/lib/chatServer";
import { isSupabaseConfigured } from "@/lib/utils";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ teamId: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Supabase not configured" }, { status: 500 });
  }
  const auth = await getAuthedChatUser();
  if (!auth) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { teamId } = await context.params;
  const { profile, admin } = auth;

  const { data: existing } = await admin
    .from("team_follows")
    .select("team_id")
    .eq("user_id", profile.id)
    .eq("team_id", teamId)
    .maybeSingle();

  if (existing) {
    await admin
      .from("team_follows")
      .delete()
      .eq("user_id", profile.id)
      .eq("team_id", teamId);
    return NextResponse.json({ ok: true, following: false });
  }

  const { error } = await admin.from("team_follows").insert({
    user_id: profile.id,
    team_id: teamId,
  });

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, following: true });
}
