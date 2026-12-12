import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/utils";

async function runReminders(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Supabase not configured" }, { status: 500 });
  }

  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = request.headers.get("authorization");
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }
  }

  const admin = createAdminClient();
  const now = Date.now();
  const in24h = new Date(now + 24 * 3600_000).toISOString();
  const nowIso = new Date(now).toISOString();

  const { data: bookings } = await admin
    .from("ad_bookings")
    .select(
      "id, user_id, ad_id, slot:ad_slots(starts_at), ad:ads(title)"
    )
    .eq("status", "confirmed");

  let sent = 0;
  for (const b of (bookings as unknown as Array<{
    id: string;
    user_id: string;
    ad_id: string;
    slot?: { starts_at: string } | null;
    ad?: { title: string } | null;
  }>) || []) {
    if (!b.slot?.starts_at) continue;
    const startIso = b.slot.starts_at;
    if (startIso <= nowIso || startIso > in24h) continue;

    const hoursLeft = (new Date(startIso).getTime() - now) / 3600_000;
    const windowTag = hoursLeft <= 2.2 ? "2h" : "24h";
    const notifType = `ticket_reminder_${windowTag}:${b.id}`;

    const { data: existing } = await admin
      .from("notifications")
      .select("id")
      .eq("user_id", b.user_id)
      .eq("type", notifType)
      .maybeSingle();

    if (existing) continue;

    await admin.from("notifications").insert({
      user_id: b.user_id,
      text: `Reminder (${windowTag}): "${b.ad?.title || "Event"}" starts soon! Open My tickets for your QR pass.`,
      type: notifType,
      link: "/tickets",
    });
    sent += 1;
  }

  return NextResponse.json({ ok: true, reminders_sent: sent });
}

export async function GET(request: NextRequest) {
  return runReminders(request);
}

export async function POST(request: NextRequest) {
  return runReminders(request);
}
