import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { AD_CATEGORIES, hasAdProfanity, isAdsPayAtVenueEnabled } from "@/lib/ads";
import { normalizeRole } from "@/lib/permissions";
import type { AdItem, AdSlot } from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/utils";

interface SlotInput {
  starts_at: string;
  ends_at: string;
  seats_total: number;
}

export async function GET(request: NextRequest) {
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

  const admin = createAdminClient();
  const sp = request.nextUrl.searchParams;
  const scope = sp.get("scope") || "public";

  // My Ads view with poster stats + earnings
  if (scope === "mine") {
    const [{ data: prof }, { data: myAds, error: adsErr }, { data: earningsRows }] =
      await Promise.all([
        admin.from("profiles").select("earnings_balance").eq("id", user.id).single(),
        admin
          .from("ads")
          .select("*, slots:ad_slots(*)")
          .eq("poster_id", user.id)
          .order("created_at", { ascending: false }),
        admin
          .from("earnings_ledger")
          .select("*")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(30),
      ]);

    if (adsErr) {
      return NextResponse.json({ ok: false, error: adsErr.message }, { status: 400 });
    }

    const adIds = (myAds || []).map((a: { id: string }) => a.id);
    const statsByAd = new Map<
      string,
      { impressions: number; clicks: number; bookings: number; revenue: number }
    >();
    adIds.forEach((id) =>
      statsByAd.set(id, { impressions: 0, clicks: 0, bookings: 0, revenue: 0 })
    );

    if (adIds.length > 0) {
      const [{ data: events }, { data: bookings }] = await Promise.all([
        admin.from("ad_events").select("ad_id, kind").in("ad_id", adIds),
        admin
          .from("ad_bookings")
          .select("ad_id, seats, amount, status, payment_status")
          .in("ad_id", adIds)
          .eq("status", "confirmed"),
      ]);

      for (const ev of (events as Array<{ ad_id: string; kind: string }>) || []) {
        const s = statsByAd.get(ev.ad_id);
        if (!s) continue;
        if (ev.kind === "impression") s.impressions += 1;
        else if (ev.kind === "click") s.clicks += 1;
      }
      for (const b of (bookings as Array<{
        ad_id: string;
        seats: number;
        amount: number;
        payment_status: string;
      }>) || []) {
        const s = statsByAd.get(b.ad_id);
        if (!s) continue;
        s.bookings += b.seats || 1;
        if (b.payment_status === "paid") s.revenue += Number(b.amount || 0);
      }
    }

    const enriched = ((myAds as AdItem[]) || []).map((ad) => ({
      ...ad,
      stats: statsByAd.get(ad.id) || {
        impressions: 0,
        clicks: 0,
        bookings: 0,
        revenue: 0,
      },
    }));

    return NextResponse.json({
      ok: true,
      ads: enriched,
      earnings_balance: Number((prof as { earnings_balance?: number })?.earnings_balance ?? 0),
      earnings_ledger: earningsRows || [],
      pay_at_venue: isAdsPayAtVenueEnabled(),
    });
  }

  // Public Tickets & Offers list
  const q = (sp.get("q") || "").trim().toLowerCase();
  const priceFilter = sp.get("price") || "all"; // all | free | paid
  const whenFilter = sp.get("when") || "all"; // all | today | weekend
  const category = sp.get("category") || "All";
  const sport = sp.get("sport") || "All";
  const sort = sp.get("sort") === "newest" ? "newest" : "soonest";
  const offset = Math.max(0, Number(sp.get("offset") || 0));
  const limit = Math.min(40, Math.max(6, Number(sp.get("limit") || 20)));

  const nowIso = new Date().toISOString();

  const { data: rawAds, error } = await admin
    .from("ads")
    .select(
      "*, poster:profiles!ads_poster_id_fkey(id, name, avatar_url, role), slots:ad_slots(*)"
    )
    .eq("status", "approved")
    .or(`ends_at.is.null,ends_at.gt.${nowIso}`)
    .order("is_featured", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }

  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(todayStart);
  todayEnd.setDate(todayEnd.getDate() + 1);

  const weekendEnd = new Date(todayStart);
  const dayOfWeek = todayStart.getDay(); // 0=Sun..6=Sat
  const daysToSunday = dayOfWeek === 0 ? 0 : 7 - dayOfWeek;
  weekendEnd.setDate(weekendEnd.getDate() + daysToSunday + 1);

  const filtered = ((rawAds as AdItem[]) || [])
    .map((ad) => {
      const futureSlots = (ad.slots || [])
        .filter((s) => s.status === "open" && new Date(s.ends_at).getTime() > now.getTime())
        .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());
      return { ...ad, slots: futureSlots };
    })
    .filter((ad) => {
      if (q) {
        const hay = `${ad.title} ${ad.description} ${ad.category} ${ad.city} ${ad.venue} ${ad.poster_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (category !== "All" && ad.category !== category) return false;
      if (sport !== "All" && (ad.sport || "").toLowerCase() !== sport.toLowerCase()) {
        return false;
      }
      if (priceFilter === "free" && (ad.kind !== "offer" || Number(ad.price_per_seat) > 0)) {
        return false;
      }
      if (priceFilter === "paid" && (ad.kind !== "offer" || Number(ad.price_per_seat) <= 0)) {
        return false;
      }
      if (whenFilter === "today") {
        if (ad.kind !== "offer") return false;
        const hasToday = (ad.slots || []).some((s) => {
          const ms = new Date(s.starts_at).getTime();
          return ms >= todayStart.getTime() && ms < todayEnd.getTime();
        });
        if (!hasToday) return false;
      }
      if (whenFilter === "weekend") {
        if (ad.kind !== "offer") return false;
        const hasWeekend = (ad.slots || []).some((s) => {
          const ms = new Date(s.starts_at).getTime();
          const d = new Date(s.starts_at).getDay();
          return (
            ms >= todayStart.getTime() &&
            ms < weekendEnd.getTime() &&
            (d === 0 || d === 6 || d === 5)
          );
        });
        if (!hasWeekend) return false;
      }
      return true;
    });

  // Sort offers first, then info ads; within offers sort by soonest or newest
  const offers = filtered.filter((a) => a.kind === "offer");
  const infos = filtered.filter((a) => a.kind === "info");

  if (sort === "soonest") {
    offers.sort((a, b) => {
      if (a.is_featured !== b.is_featured) return a.is_featured ? -1 : 1;
      const aNext = a.slots?.[0]?.starts_at
        ? new Date(a.slots[0].starts_at).getTime()
        : Number.MAX_SAFE_INTEGER;
      const bNext = b.slots?.[0]?.starts_at
        ? new Date(b.slots[0].starts_at).getTime()
        : Number.MAX_SAFE_INTEGER;
      return aNext - bNext;
    });
  } else {
    offers.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }

  const combined = [...offers, ...infos];
  const paged = combined.slice(offset, offset + limit);

  return NextResponse.json({
    ok: true,
    ads: paged,
    total: combined.length,
    hasMore: offset + paged.length < combined.length,
    pay_at_venue: isAdsPayAtVenueEnabled(),
  });
}

export async function POST(request: NextRequest) {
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

  const admin = createAdminClient();
  const { data: prof } = await admin
    .from("profiles")
    .select("id, name, role")
    .eq("id", user.id)
    .single();

  if (!prof) {
    return NextResponse.json({ ok: false, error: "Profile not found" }, { status: 404 });
  }

  const role = normalizeRole(prof.role);
  const isOrganizer = role === "organizer";

  const body = await request.json().catch(() => null);
  const kind = body?.kind === "info" ? "info" : "offer";
  const saveAsDraft = Boolean(body?.draft);
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const description = typeof body?.description === "string" ? body.description.trim() : "";
  const category =
    typeof body?.category === "string" &&
    (AD_CATEGORIES as readonly string[]).includes(body.category)
      ? body.category
      : "Other";
  const sport = typeof body?.sport === "string" && body.sport.trim() ? body.sport.trim() : null;
  const images = Array.isArray(body?.images)
    ? body.images.filter((u: unknown): u is string => typeof u === "string" && u.trim().length > 0).slice(0, 5)
    : [];
  const coverUrl = images[0] || "";
  const posterName =
    typeof body?.poster_name === "string" && body.poster_name.trim()
      ? body.poster_name.trim()
      : prof.name;
  const contactPhone =
    typeof body?.contact_phone === "string" && body.contact_phone.trim()
      ? body.contact_phone.trim()
      : null;
  const contactLink =
    typeof body?.contact_link === "string" && body.contact_link.trim()
      ? body.contact_link.trim()
      : null;
  const city = typeof body?.city === "string" ? body.city.trim() : "";
  const venue = typeof body?.venue === "string" ? body.venue.trim() : "";
  const mapsUrl =
    typeof body?.maps_url === "string" && body.maps_url.trim()
      ? body.maps_url.trim()
      : null;
  const durationDays =
    body?.duration_days === 7 || body?.duration_days === 30 ? body.duration_days : 14;

  const pricePerSeat = kind === "info" ? 0 : Math.max(0, Number(body?.price_per_seat || 0));
  const perPersonLimit = Math.min(10, Math.max(1, Math.round(Number(body?.per_person_limit || 4))));
  const cancellationPolicy =
    body?.cancellation_policy === "none" || body?.cancellation_policy === "2h"
      ? body.cancellation_policy
      : "24h";
  const registrationDeadline =
    typeof body?.registration_deadline === "string" && body.registration_deadline
      ? body.registration_deadline
      : null;
  const slotsInput: SlotInput[] = Array.isArray(body?.slots) ? body.slots : [];

  if (!saveAsDraft) {
    if (!title || title.length > 80) {
      return NextResponse.json(
        { ok: false, error: "Title is required (max 80 characters)." },
        { status: 400 }
      );
    }
    if (!description || description.length > 1000) {
      return NextResponse.json(
        { ok: false, error: "Description is required (max 1000 characters)." },
        { status: 400 }
      );
    }
    const badWord = hasAdProfanity(`${title} ${description}`);
    if (badWord) {
      return NextResponse.json(
        { ok: false, error: "Please remove inappropriate language from your title or description." },
        { status: 400 }
      );
    }
    if (!city || !venue) {
      return NextResponse.json(
        { ok: false, error: "City and venue address are required." },
        { status: 400 }
      );
    }
    if (images.length === 0) {
      return NextResponse.json(
        { ok: false, error: "Upload at least 1 photo (max 5)." },
        { status: 400 }
      );
    }
    if (kind === "offer") {
      if (pricePerSeat < 0 || pricePerSeat > 10000 || !Number.isFinite(pricePerSeat)) {
        return NextResponse.json(
          { ok: false, error: "Price per seat must be between ₹0 and ₹10,000." },
          { status: 400 }
        );
      }
      if (slotsInput.length === 0) {
        return NextResponse.json(
          { ok: false, error: "Add at least one future time slot for a bookable offer." },
          { status: 400 }
        );
      }
      const nowMs = Date.now();
      for (const s of slotsInput) {
        const sMs = new Date(s.starts_at).getTime();
        const eMs = new Date(s.ends_at).getTime();
        const seats = Number(s.seats_total);
        if (!Number.isFinite(sMs) || !Number.isFinite(eMs) || sMs <= nowMs) {
          return NextResponse.json(
            { ok: false, error: "All time slots must be in the future." },
            { status: 400 }
          );
        }
        if (eMs <= sMs) {
          return NextResponse.json(
            { ok: false, error: "Slot end time must be after start time." },
            { status: 400 }
          );
        }
        if (!Number.isInteger(seats) || seats < 1 || seats > 500) {
          return NextResponse.json(
            { ok: false, error: "Seats per slot must be between 1 and 500." },
            { status: 400 }
          );
        }
      }

      // Check overlapping slot with same title by same poster
      const { data: sameTitleAds } = await admin
        .from("ads")
        .select("id, slots:ad_slots(starts_at, ends_at)")
        .eq("poster_id", user.id)
        .ilike("title", title)
        .in("status", ["pending", "approved", "paused"]);

      for (const existing of (sameTitleAds as Array<{ slots?: Array<{ starts_at: string; ends_at: string }> }>) || []) {
        for (const es of existing.slots || []) {
          const esStart = new Date(es.starts_at).getTime();
          const esEnd = new Date(es.ends_at).getTime();
          for (const ns of slotsInput) {
            const nsStart = new Date(ns.starts_at).getTime();
            const nsEnd = new Date(ns.ends_at).getTime();
            if (nsStart < esEnd && nsEnd > esStart) {
              return NextResponse.json(
                { ok: false, error: "You already have an overlapping slot under the same title." },
                { status: 400 }
              );
            }
          }
        }
      }
    }

    // Limits for non-organizers: max 5 submissions/day, 3 pending, 5 active
    if (!isOrganizer) {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      const [{ count: dayCount }, { count: pendingCount }, { count: activeCount }] =
        await Promise.all([
          admin
            .from("ads")
            .select("id", { count: "exact", head: true })
            .eq("poster_id", user.id)
            .neq("status", "draft")
            .gte("created_at", todayStart.toISOString()),
          admin
            .from("ads")
            .select("id", { count: "exact", head: true })
            .eq("poster_id", user.id)
            .eq("status", "pending"),
          admin
            .from("ads")
            .select("id", { count: "exact", head: true })
            .eq("poster_id", user.id)
            .eq("status", "approved"),
        ]);

      if ((dayCount ?? 0) >= 5) {
        return NextResponse.json(
          { ok: false, error: "Daily limit reached: max 5 ad submissions per day." },
          { status: 429 }
        );
      }
      if ((pendingCount ?? 0) >= 3) {
        return NextResponse.json(
          { ok: false, error: "Limit reached: max 3 pending ads awaiting review." },
          { status: 400 }
        );
      }
      if ((activeCount ?? 0) >= 5) {
        return NextResponse.json(
          { ok: false, error: "Limit reached: max 5 active live ads at a time." },
          { status: 400 }
        );
      }
    }
  }

  const nextStatus = saveAsDraft
    ? "draft"
    : isOrganizer
      ? "approved"
      : "pending";
  const nowDate = new Date();
  const endsDate = new Date(nowDate.getTime() + durationDays * 86400_000);

  const { data: createdAd, error: adErr } = await admin
    .from("ads")
    .insert({
      poster_id: user.id,
      kind,
      title: title || "Untitled Draft",
      description: description || "",
      category,
      sport,
      cover_url: coverUrl,
      images,
      poster_name: posterName,
      contact_phone: contactPhone,
      contact_link: contactLink,
      city,
      venue,
      maps_url: mapsUrl,
      price_per_seat: pricePerSeat,
      per_person_limit: perPersonLimit,
      cancellation_policy: cancellationPolicy,
      registration_deadline: registrationDeadline,
      status: nextStatus,
      duration_days: durationDays,
      starts_at: nextStatus === "approved" ? nowDate.toISOString() : null,
      ends_at: nextStatus === "approved" ? endsDate.toISOString() : null,
    })
    .select("*")
    .single();

  if (adErr || !createdAd) {
    const rawMsg = adErr?.message || "Could not create ad.";
    const friendly =
      rawMsg.includes("schema cache") || rawMsg.includes("does not exist")
        ? "Database migration required: paste supabase/APPLY_ALL_MIGRATIONS.sql in your Supabase SQL Editor, click Run, and re-run `npm run seed`."
        : rawMsg;
    return NextResponse.json({ ok: false, error: friendly }, { status: 400 });
  }

  if (kind === "offer" && slotsInput.length > 0) {
    await admin.from("ad_slots").insert(
      slotsInput.map((s) => ({
        ad_id: createdAd.id,
        starts_at: s.starts_at,
        ends_at: s.ends_at,
        seats_total: Math.min(500, Math.max(1, Math.round(Number(s.seats_total)))),
        seats_booked: 0,
        status: "open",
      }))
    );
  }

  if (nextStatus === "pending") {
    const { data: orgs } = await admin
      .from("profiles")
      .select("id")
      .eq("role", "organizer");
    if (orgs && orgs.length > 0) {
      await admin.from("notifications").insert(
        orgs.map((o: { id: string }) => ({
          user_id: o.id,
          text: `New ad awaiting review: "${createdAd.title}"`,
          type: "ad_review",
          link: "/admin/ads",
        }))
      );
    }
  }

  return NextResponse.json({ ok: true, ad: createdAd });
}
