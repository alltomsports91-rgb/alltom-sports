import { NextResponse } from "next/server";
import { getAuthedChatUser } from "@/lib/chatServer";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getAuthedChatUser();
  if (!auth) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { id: targetId } = await context.params;
  const { profile, admin } = auth;

  if (targetId === profile.id) {
    return NextResponse.json({ ok: true, blockedByMe: false, blockedByPeer: false });
  }

  const [bOut, bIn] = await Promise.all([
    admin
      .from("blocks")
      .select("blocker_id")
      .eq("blocker_id", profile.id)
      .eq("blocked_id", targetId)
      .maybeSingle(),
    admin
      .from("blocks")
      .select("blocker_id")
      .eq("blocker_id", targetId)
      .eq("blocked_id", profile.id)
      .maybeSingle(),
  ]);

  return NextResponse.json({
    ok: true,
    blockedByMe: Boolean(!bOut.error && bOut.data),
    blockedByPeer: Boolean(!bIn.error && bIn.data),
  });
}

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getAuthedChatUser();
  if (!auth) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { id: targetId } = await context.params;
  const { profile, admin } = auth;

  if (!targetId || targetId === profile.id) {
    return NextResponse.json({ ok: false, error: "Cannot block yourself" }, { status: 400 });
  }

  const { data: targetUser } = await admin
    .from("profiles")
    .select("id")
    .eq("id", targetId)
    .maybeSingle();

  if (!targetUser) {
    return NextResponse.json({ ok: false, error: "User not found" }, { status: 404 });
  }

  const { error: blockErr } = await admin.from("blocks").upsert(
    {
      blocker_id: profile.id,
      blocked_id: targetId,
    },
    { onConflict: "blocker_id,blocked_id" }
  );

  if (blockErr) {
    return NextResponse.json({ ok: false, error: blockErr.message }, { status: 500 });
  }

  // Remove follow relationship in both directions (mirrors DB trigger)
  await Promise.all([
    admin
      .from("follows")
      .delete()
      .eq("follower_id", profile.id)
      .eq("following_id", targetId),
    admin
      .from("follows")
      .delete()
      .eq("follower_id", targetId)
      .eq("following_id", profile.id),
  ]);

  return NextResponse.json({ ok: true, blockedByMe: true });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getAuthedChatUser();
  if (!auth) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { id: targetId } = await context.params;
  const { profile, admin } = auth;

  const { error } = await admin
    .from("blocks")
    .delete()
    .eq("blocker_id", profile.id)
    .eq("blocked_id", targetId);

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, blockedByMe: false });
}
