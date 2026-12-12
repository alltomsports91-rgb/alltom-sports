import { NextResponse } from "next/server";
import { getAuthedChatUser } from "@/lib/chatServer";
import { normalizeRole } from "@/lib/permissions";

export async function GET(req: Request) {
  const auth = await getAuthedChatUser();
  if (!auth) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { profile, admin } = auth;
  if (normalizeRole(profile.role) !== "fan") {
    return NextResponse.json(
      { ok: false, error: "Only fans have a friends list." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(req.url);
  const query = (searchParams.get("q") || "").trim().toLowerCase();

  const [followingRes, followersRes, blocksOutRes, blocksInRes] = await Promise.all([
    admin.from("follows").select("following_id").eq("follower_id", profile.id),
    admin.from("follows").select("follower_id").eq("following_id", profile.id),
    admin.from("blocks").select("blocked_id").eq("blocker_id", profile.id),
    admin.from("blocks").select("blocker_id").eq("blocked_id", profile.id),
  ]);

  const followingSet = new Set(
    (followingRes.data || []).map((r: { following_id: string }) => r.following_id)
  );
  const blockedSet = new Set<string>([
    ...(!blocksOutRes.error && blocksOutRes.data
      ? (blocksOutRes.data as { blocked_id: string }[]).map((b) => b.blocked_id)
      : []),
    ...(!blocksInRes.error && blocksInRes.data
      ? (blocksInRes.data as { blocker_id: string }[]).map((b) => b.blocker_id)
      : []),
  ]);

  const mutualIds = (followersRes.data || [])
    .map((r: { follower_id: string }) => r.follower_id)
    .filter((id) => id !== profile.id && followingSet.has(id) && !blockedSet.has(id));

  if (mutualIds.length === 0) {
    return NextResponse.json({ ok: true, friends: [] });
  }

  const { data: profilesData, error } = await admin
    .from("profiles")
    .select("id, name, avatar_url, role")
    .in("id", mutualIds)
    .eq("role", "fan")
    .order("name", { ascending: true });

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  const friends = (profilesData || []).filter((p) =>
    query ? p.name.toLowerCase().includes(query) : true
  );

  return NextResponse.json({ ok: true, friends });
}
