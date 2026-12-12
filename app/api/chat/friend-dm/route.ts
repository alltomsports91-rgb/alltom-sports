import { NextResponse } from "next/server";
import { getAuthedChatUser } from "@/lib/chatServer";
import { normalizeRole } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export async function POST(req: Request) {
  const auth = await getAuthedChatUser();
  if (!auth) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { profile, admin } = auth;
  if (normalizeRole(profile.role) !== "fan") {
    return NextResponse.json(
      { ok: false, error: "Only fans can start a friends chat." },
      { status: 403 }
    );
  }

  let body: { friend_id?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request body" }, { status: 400 });
  }

  const friendId = body.friend_id;
  if (!friendId || typeof friendId !== "string") {
    return NextResponse.json({ ok: false, error: "friend_id is required" }, { status: 400 });
  }
  if (friendId === profile.id) {
    return NextResponse.json({ ok: false, error: "Cannot message yourself" }, { status: 400 });
  }

  // Verify target exists and is a fan
  const { data: peer } = await admin
    .from("profiles")
    .select("id, role")
    .eq("id", friendId)
    .maybeSingle();

  if (!peer) {
    return NextResponse.json({ ok: false, error: "User not found" }, { status: 404 });
  }
  if (normalizeRole(peer.role) !== "fan") {
    return NextResponse.json(
      { ok: false, error: "Fans can only message other fans." },
      { status: 403 }
    );
  }

  // Verify neither user blocked the other (graceful if blocks table isn't migrated yet)
  const [b1, b2] = await Promise.all([
    admin
      .from("blocks")
      .select("blocker_id")
      .eq("blocker_id", profile.id)
      .eq("blocked_id", friendId)
      .maybeSingle(),
    admin
      .from("blocks")
      .select("blocker_id")
      .eq("blocker_id", friendId)
      .eq("blocked_id", profile.id)
      .maybeSingle(),
  ]);

  if ((!b1.error && b1.data) || (!b2.error && b2.data)) {
    return NextResponse.json(
      { ok: false, error: "You cannot message this person while a block is active." },
      { status: 403 }
    );
  }

  // Verify mutual follow
  const [f1, f2] = await Promise.all([
    admin
      .from("follows")
      .select("follower_id")
      .eq("follower_id", profile.id)
      .eq("following_id", friendId)
      .maybeSingle(),
    admin
      .from("follows")
      .select("follower_id")
      .eq("follower_id", friendId)
      .eq("following_id", profile.id)
      .maybeSingle(),
  ]);

  if (!f1.data || !f2.data) {
    return NextResponse.json(
      { ok: false, error: "You can only message friends who follow you back." },
      { status: 403 }
    );
  }

  // Prefer the DB RPC open_friend_dm when friend_dm.sql migration is applied
  const supabase = await createClient();
  const { data: rpcRoomId, error: rpcErr } = await supabase.rpc("open_friend_dm", {
    friend_id: friendId,
  });

  if (!rpcErr && rpcRoomId) {
    return NextResponse.json({ ok: true, roomId: rpcRoomId as string });
  }

  // Service-role fallback (deterministic sorted dm_key)
  const dmKey = [profile.id, friendId].sort().join("::");

  const { data: existingByKey } = await admin
    .from("chat_rooms")
    .select("id")
    .eq("type", "friend_dm")
    .eq("dm_key", dmKey)
    .maybeSingle();

  if (existingByKey?.id) {
    await admin.from("room_members").upsert(
      [
        { room_id: existingByKey.id, user_id: profile.id, member_role: "member" },
        { room_id: existingByKey.id, user_id: friendId, member_role: "member" },
      ],
      { onConflict: "room_id,user_id" }
    );
    return NextResponse.json({ ok: true, roomId: existingByKey.id });
  }

  // Fallback lookup across room_members if dm_key column isn't present yet
  const { data: myFriendMemberships } = await admin
    .from("room_members")
    .select("room_id")
    .eq("user_id", profile.id);
  const { data: peerFriendMemberships } = await admin
    .from("room_members")
    .select("room_id")
    .eq("user_id", friendId);

  const peerRoomSet = new Set((peerFriendMemberships || []).map((m) => m.room_id));
  const sharedRoomIds = (myFriendMemberships || [])
    .map((m) => m.room_id)
    .filter((rid) => peerRoomSet.has(rid));

  if (sharedRoomIds.length > 0) {
    const { data: existingShared } = await admin
      .from("chat_rooms")
      .select("id")
      .in("id", sharedRoomIds)
      .eq("type", "friend_dm")
      .limit(1)
      .maybeSingle();

    if (existingShared?.id) {
      return NextResponse.json({ ok: true, roomId: existingShared.id });
    }
  }

  // Create new friend_dm room
  let createdRoomId: string | null = null;
  const insertWithKey = await admin
    .from("chat_rooms")
    .insert({
      type: "friend_dm",
      name: null,
      is_public: false,
      dm_key: dmKey,
      created_by: profile.id,
    })
    .select("id")
    .single();

  if (insertWithKey.error) {
    // Try without dm_key if migration column isn't present
    const insertWithoutKey = await admin
      .from("chat_rooms")
      .insert({
        type: "friend_dm",
        name: "Friend DM",
        is_public: false,
        created_by: profile.id,
      })
      .select("id")
      .single();

    if (insertWithoutKey.error || !insertWithoutKey.data) {
      return NextResponse.json(
        {
          ok: false,
          error:
            insertWithoutKey.error?.message ||
            insertWithKey.error.message ||
            "Could not create friend chat",
        },
        { status: 500 }
      );
    }
    createdRoomId = insertWithoutKey.data.id;
  } else {
    createdRoomId = insertWithKey.data.id;
  }

  await admin.from("room_members").upsert(
    [
      { room_id: createdRoomId, user_id: profile.id, member_role: "member" },
      { room_id: createdRoomId, user_id: friendId, member_role: "member" },
    ],
    { onConflict: "room_id,user_id" }
  );

  return NextResponse.json({ ok: true, roomId: createdRoomId });
}
