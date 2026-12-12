import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hasAdProfanity, isAdsPayAtVenueEnabled } from "@/lib/ads";
import { canManageAd, normalizeRole } from "@/lib/permissions";
import type { AdSlot } from "@/lib/types";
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

  const [{ data: prof }, { data: ad, error }, { data: myBookings }] = await Promise.all([
    admin.from("profiles").select("role, money_balance").eq("id", user.id).single(),
    admin
      .from("ads")
      .select(
        "*, poster:profiles!ads_poster_id_fkey(id, name, avatar_url, role), slots:ad_slots(*)"
      )
      .eq("id", adId)
      .maybeSingle(),
    admin
      .from("ad_bookings")
      .select("slot_id, seats")
      .eq("ad_id", adId)
      .eq("user_id", user.id)
      .eq("status", "confirmed"),
  ]);

  if (error || !ad) {
    return NextResponse.json({ ok: false, error: "Ad not found." }, { status: 404 });
  }

  const role = normalizeRole(prof?.role);
  const canManage = canManageAd(role, user.id, ad.poster_id);

  if (ad.status !== "approved" && !canManage) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: this ad is not publicly visible." },
      { status: 403 }
    );
  }

  const sortedSlots = ((ad.slots as AdSlot[]) || []).sort(
    (a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime()
  );

  const bookedBySlot: Record<string, number> = {};
  for (const b of (myBookings as Array<{ slot_id: string; seats: number }>) || []) {
    bookedBySlot[b.slot_id] = (bookedBySlot[b.slot_id] || 0) + b.seats;
  }

  return NextResponse.json({
    ok: true,
    ad: { ...ad, slots: sortedSlots },
    myBookedSeatsBySlot: bookedBySlot,
    isPoster: ad.poster_id === user.id,
    isOrganizer: role === "organizer",
    canManage,
    walletBalance: Number((prof as { money_balance?: number })?.money_balance ?? 0),
    payAtVenue: isAdsPayAtVenueEnabled(),
  });
}

export async function PATCH(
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
  const admin = createAdminClient();

  const [{ data: prof }, { data: existing }] = await Promise.all([
    admin.from("profiles").select("role").eq("id", user.id).single(),
    admin.from("ads").select("*, slots:ad_slots(*)").eq("id", adId).maybeSingle(),
  ]);

  if (!existing) {
    return NextResponse.json({ ok: false, error: "Ad not found." }, { status: 404 });
  }
  const role = normalizeRole(prof?.role);
  if (!canManageAd(role, user.id, existing.poster_id)) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: you cannot edit someone else's ad." },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);

  // Cancel a specific slot + auto-refund all confirmed bookings
  if (typeof body?.cancel_slot_id === "string" && body.cancel_slot_id) {
    const slotId = body.cancel_slot_id;
    const { data: confirmedBookings } = await admin
      .from("ad_bookings")
      .select("id")
      .eq("ad_id", adId)
      .eq("slot_id", slotId)
      .eq("status", "confirmed");

    for (const b of (confirmedBookings as Array<{ id: string }>) || []) {
      await admin.rpc("cancel_booking", {
        p_booking_id: b.id,
        p_actor_id: user.id,
        p_force_poster_refund: true,
      });
    }

    await admin
      .from("ad_slots")
      .update({ status: "cancelled" })
      .eq("id", slotId)
      .eq("ad_id", adId);

    return NextResponse.json({ ok: true, cancelled_slot_id: slotId });
  }

  // Check if ad already has confirmed bookings
  const { count: bookedCount } = await admin
    .from("ad_bookings")
    .select("id", { count: "exact", head: true })
    .eq("ad_id", adId)
    .eq("status", "confirmed");
  const hasBookings = (bookedCount ?? 0) > 0;

  if (
    hasBookings &&
    body?.price_per_seat !== undefined &&
    Number(body.price_per_seat) !== Number(existing.price_per_seat)
  ) {
    return NextResponse.json(
      { ok: false, error: "Price cannot be changed once seats have been booked." },
      { status: 400 }
    );
  }

  const title = typeof body?.title === "string" ? body.title.trim() : existing.title;
  const description =
    typeof body?.description === "string" ? body.description.trim() : existing.description;
  const badWord = hasAdProfanity(`${title} ${description}`);
  if (badWord) {
    return NextResponse.json(
      { ok: false, error: "Please remove inappropriate language from title or description." },
      { status: 400 }
    );
  }

  const updates: Record<string, unknown> = {
    title,
    description,
    updated_at: new Date().toISOString(),
  };

  if (typeof body?.category === "string") updates.category = body.category;
  if (body?.sport !== undefined) updates.sport = body.sport || null;
  if (Array.isArray(body?.images) && body.images.length > 0) {
    updates.images = body.images.slice(0, 5);
    updates.cover_url = body.images[0];
  }
  if (typeof body?.poster_name === "string" && body.poster_name.trim()) {
    updates.poster_name = body.poster_name.trim();
  }
  if (body?.contact_phone !== undefined) updates.contact_phone = body.contact_phone || null;
  if (body?.contact_link !== undefined) updates.contact_link = body.contact_link || null;
  if (typeof body?.city === "string") updates.city = body.city.trim();
  if (typeof body?.venue === "string") updates.venue = body.venue.trim();
  if (body?.maps_url !== undefined) updates.maps_url = body.maps_url || null;
  if (!hasBookings && body?.price_per_seat !== undefined && existing.kind === "offer") {
    updates.price_per_seat = Math.max(0, Math.min(10000, Number(body.price_per_seat)));
  }

  // Resubmit rejected or draft ad
  if (body?.resubmit && (existing.status === "rejected" || existing.status === "draft")) {
    updates.status = role === "organizer" ? "approved" : "pending";
    updates.rejection_reason = null;
  }

  // Update slot seats/times with protection when booked
  if (Array.isArray(body?.slots)) {
    const existingSlotsMap = new Map<string, AdSlot>();
    for (const s of (existing.slots as AdSlot[]) || []) {
      existingSlotsMap.set(s.id, s);
    }

    for (const s of body.slots as Array<{
      id?: string;
      starts_at: string;
      ends_at: string;
      seats_total: number;
    }>) {
      if (s.id && existingSlotsMap.has(s.id)) {
        const prev = existingSlotsMap.get(s.id)!;
        if (prev.seats_booked > 0) {
          if (
            new Date(s.starts_at).getTime() !== new Date(prev.starts_at).getTime() ||
            new Date(s.ends_at).getTime() !== new Date(prev.ends_at).getTime()
          ) {
            return NextResponse.json(
              { ok: false, error: "Booked slot times cannot be changed." },
              { status: 400 }
            );
          }
          if (Number(s.seats_total) < prev.seats_booked) {
            return NextResponse.json(
              {
                ok: false,
                error: `Seats cannot be reduced below ${prev.seats_booked} already booked.`,
              },
              { status: 400 }
            );
          }
        }
        await admin
          .from("ad_slots")
          .update({
            starts_at: s.starts_at,
            ends_at: s.ends_at,
            seats_total: Math.min(500, Math.max(1, Number(s.seats_total))),
          })
          .eq("id", s.id);
      } else {
        await admin.from("ad_slots").insert({
          ad_id: adId,
          starts_at: s.starts_at,
          ends_at: s.ends_at,
          seats_total: Math.min(500, Math.max(1, Number(s.seats_total))),
          seats_booked: 0,
          status: "open",
        });
      }
    }
  }

  const { data: updated, error: updErr } = await admin
    .from("ads")
    .update(updates)
    .eq("id", adId)
    .select("*")
    .single();

  if (updErr) {
    return NextResponse.json({ ok: false, error: updErr.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, ad: updated });
}

export async function DELETE(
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

  const [{ data: prof }, { data: existing }] = await Promise.all([
    admin.from("profiles").select("role").eq("id", user.id).single(),
    admin.from("ads").select("poster_id, status").eq("id", adId).maybeSingle(),
  ]);

  if (!existing) {
    return NextResponse.json({ ok: false, error: "Ad not found." }, { status: 404 });
  }

  const isOrganizer = normalizeRole(prof?.role) === "organizer";
  const isDraftOwner = existing.poster_id === user.id && existing.status === "draft";

  if (!isOrganizer && !isDraftOwner) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: only drafts or organizer deletions allowed." },
      { status: 403 }
    );
  }

  const { error } = await admin.from("ads").delete().eq("id", adId);
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
