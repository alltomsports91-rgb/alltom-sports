import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManageAd, normalizeRole } from "@/lib/permissions";
import type { AdSlot, UserRole } from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/utils";

export async function GET(
  _request: NextRequest,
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
  const admin = createAdminClient();

  const [{ data: viewerProf }, { data: ad }] = await Promise.all([
    admin.from("profiles").select("role, team_id").eq("id", user.id).single(),
    admin.from("ads").select("*, slots:ad_slots(*)").eq("id", adId).maybeSingle(),
  ]);

  if (!ad) {
    return NextResponse.json({ ok: false, error: "Ad not found." }, { status: 404 });
  }

  const viewerRole = normalizeRole(viewerProf?.role);
  if (!canManageAd(viewerRole, user.id, ad.poster_id)) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: only the ad poster or an organizer can view registrants." },
      { status: 403 }
    );
  }

  const [eventsRes, bookingsRes, ticketsRes] = await Promise.all([
    admin.from("ad_events").select("kind").eq("ad_id", adId),
    admin
      .from("ad_bookings")
      .select(
        "id, slot_id, user_id, seats, amount, payment_status, status, created_at, holder:profiles!ad_bookings_user_id_fkey(id, name, avatar_url, role, team_id)"
      )
      .eq("ad_id", adId)
      .order("created_at", { ascending: false }),
    admin
      .from("ad_tickets")
      .select("id, booking_id, slot_id, status, checked_in_at")
      .eq("ad_id", adId),
  ]);

  let impressions = 0;
  let clicks = 0;
  for (const ev of (eventsRes.data as Array<{ kind: string }>) || []) {
    if (ev.kind === "impression") impressions += 1;
    else if (ev.kind === "click") clicks += 1;
  }

  const bookings = (bookingsRes.data as unknown as Array<{
    id: string;
    slot_id: string;
    user_id: string;
    seats: number;
    amount: number;
    payment_status: string;
    status: string;
    created_at: string;
    holder?: {
      id: string;
      name: string;
      avatar_url: string | null;
      role: UserRole;
      team_id: string | null;
    } | null;
  }>) || [];

  const tickets = (ticketsRes.data as Array<{
    id: string;
    booking_id: string;
    slot_id: string;
    status: string;
    checked_in_at: string | null;
  }>) || [];

  const confirmedBookings = bookings.filter((b) => b.status === "confirmed");
  const totalSeatsBooked = confirmedBookings.reduce((s, b) => s + (b.seats || 0), 0);
  const revenue = confirmedBookings
    .filter((b) => b.payment_status === "paid")
    .reduce((s, b) => s + Number(b.amount || 0), 0);

  // Check which registrants the viewer can DM under chat rules (coach -> own team player)
  const registrants = bookings.map((b) => {
    const holder = b.holder;
    const canCoachDm =
      viewerRole === "coach" &&
      holder?.role === "player" &&
      Boolean(viewerProf?.team_id && holder.team_id === viewerProf.team_id);

    const bTickets = tickets.filter((t) => t.booking_id === b.id);
    const checkedInCount = bTickets.filter((t) => t.status === "used").length;

    return {
      booking_id: b.id,
      slot_id: b.slot_id,
      user_id: b.user_id,
      name: holder?.name || "FanZone Member",
      avatar_url: holder?.avatar_url || null,
      seats: b.seats,
      amount: b.amount,
      payment_status: b.payment_status,
      status: b.status,
      booked_at: b.created_at,
      checked_in_count: checkedInCount,
      can_message: canCoachDm,
    };
  });

  const slotCheckIns: Record<string, { checkedIn: number; total: number }> = {};
  for (const s of (ad.slots as AdSlot[]) || []) {
    const validOrUsed = tickets.filter(
      (t) => t.slot_id === s.id && (t.status === "valid" || t.status === "used")
    );
    const used = validOrUsed.filter((t) => t.status === "used");
    slotCheckIns[s.id] = {
      checkedIn: used.length,
      total: validOrUsed.length,
    };
  }

  return NextResponse.json({
    ok: true,
    ad,
    stats: {
      impressions,
      clicks,
      bookings: confirmedBookings.length,
      seatsBooked: totalSeatsBooked,
      revenue,
      conversionRate: impressions > 0 ? Number(((confirmedBookings.length / impressions) * 100).toFixed(1)) : 0,
    },
    slotCheckIns,
    registrants,
  });
}
