import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdsPayAtVenueEnabled } from "@/lib/ads";
import { isSupabaseConfigured } from "@/lib/utils";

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

  const { id: adId } = await context.params;
  const body = await request.json().catch(() => null);
  const slotId = typeof body?.slot_id === "string" ? body.slot_id.trim() : "";
  const seats = Math.round(Number(body?.seats || 1));
  const idempotencyKey =
    typeof body?.idempotency_key === "string" && body.idempotency_key.trim()
      ? body.idempotency_key.trim().slice(0, 120)
      : `book:${user.id}:${adId}:${slotId}:${crypto.randomUUID()}`;

  if (!slotId || !Number.isInteger(seats) || seats < 1 || seats > 10) {
    return NextResponse.json(
      { ok: false, error: "Valid slot and seat count (1–10) are required." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();

  // Rate limit: max 10 booking attempts per minute per user
  const oneMinAgo = new Date(Date.now() - 60_000).toISOString();
  const { count: recentCount } = await admin
    .from("ad_bookings")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("created_at", oneMinAgo);

  if ((recentCount ?? 0) >= 10) {
    return NextResponse.json(
      { ok: false, error: "Slow down: max 10 booking attempts per minute." },
      { status: 429 }
    );
  }

  const { data, error } = await admin.rpc("book_ad_slot", {
    p_user_id: user.id,
    p_ad_id: adId,
    p_slot_id: slotId,
    p_seats: seats,
    p_idempotency_key: idempotencyKey,
    p_pay_at_venue: isAdsPayAtVenueEnabled(),
  });

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }

  if (!data?.ok) {
    return NextResponse.json(data, { status: 400 });
  }

  return NextResponse.json(data);
}
