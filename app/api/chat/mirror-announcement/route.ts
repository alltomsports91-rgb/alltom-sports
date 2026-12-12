import { NextRequest, NextResponse } from "next/server";
import { canAnnounce, normalizeRole } from "@/lib/permissions";
import { dispatchRoomMessageNotifications, getAuthedChatUser } from "@/lib/chatServer";
import type { ChatRoom } from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/utils";

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Supabase not configured" }, { status: 500 });
  }
  const auth = await getAuthedChatUser();
  if (!auth) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { profile, admin } = auth;
  if (!canAnnounce(profile.role)) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: only coaches and organizers can mirror announcements." },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const text = typeof body?.body === "string" ? body.body.trim() : "";
  const imageUrl = typeof body?.image_url === "string" ? body.image_url.trim() : null;
  if (!text && !imageUrl) {
    return NextResponse.json({ ok: false, error: "Announcement content required." }, { status: 400 });
  }

  const role = normalizeRole(profile.role);
  let targetRoom: ChatRoom | null = null;

  if (role === "coach" && profile.team_id) {
    const { data } = await admin
      .from("chat_rooms")
      .select("*")
      .eq("type", "team_announce")
      .eq("team_id", profile.team_id)
      .maybeSingle();
    targetRoom = (data as ChatRoom | null) ?? null;
  } else if (role === "organizer") {
    const { data } = await admin
      .from("chat_rooms")
      .select("*")
      .eq("type", "official")
      .maybeSingle();
    targetRoom = (data as ChatRoom | null) ?? null;
  }

  if (!targetRoom) {
    return NextResponse.json({ ok: true, mirrored: false });
  }

  const { error } = await admin.from("messages").insert({
    room_id: targetRoom.id,
    sender_id: profile.id,
    kind: imageUrl && !text ? "image" : "text",
    body: text ? `📢 ${text}` : null,
    image_url: imageUrl,
  });

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }

  await dispatchRoomMessageNotifications({
    admin,
    room: targetRoom,
    senderId: profile.id,
    senderName: profile.name,
    previewText: text || "Official announcement",
  });

  return NextResponse.json({ ok: true, mirrored: true, room_id: targetRoom.id });
}
