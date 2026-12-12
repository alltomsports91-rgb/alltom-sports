import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManageAd } from "@/lib/permissions";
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
  const admin = createAdminClient();
  const [{ data: prof }, { data: ad }] = await Promise.all([
    admin.from("profiles").select("role").eq("id", user.id).single(),
    admin.from("ads").select("*").eq("id", adId).maybeSingle(),
  ]);

  if (!ad) {
    return NextResponse.json({ ok: false, error: "Ad not found." }, { status: 404 });
  }

  if (!canManageAd(prof?.role, user.id, ad.poster_id)) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: you cannot manage this ad." },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const action =
    body?.action === "pause" || body?.action === "resume" || body?.action === "close"
      ? body.action
      : null;

  if (!action) {
    return NextResponse.json({ ok: false, error: "Invalid action." }, { status: 400 });
  }

  let nextStatus = ad.status;
  if (action === "pause") {
    if (ad.status !== "approved") {
      return NextResponse.json(
        { ok: false, error: "Only live ads can be paused." },
        { status: 400 }
      );
    }
    nextStatus = "paused";
  } else if (action === "resume") {
    if (ad.status !== "paused") {
      return NextResponse.json(
        { ok: false, error: "Only paused ads can be resumed." },
        { status: 400 }
      );
    }
    if (ad.report_count >= 3 && prof?.role !== "organizer") {
      return NextResponse.json(
        { ok: false, error: "This ad was paused by reports. Contact an organizer." },
        { status: 403 }
      );
    }
    nextStatus = "approved";
  } else if (action === "close") {
    nextStatus = "closed";
    // Refund all upcoming confirmed bookings if poster closes the ad
    const { data: futureBookings } = await admin
      .from("ad_bookings")
      .select("id")
      .eq("ad_id", adId)
      .eq("status", "confirmed");

    for (const b of (futureBookings as Array<{ id: string }>) || []) {
      await admin.rpc("cancel_booking", {
        p_booking_id: b.id,
        p_actor_id: user.id,
        p_force_poster_refund: true,
      });
    }
    await admin.from("ad_slots").update({ status: "closed" }).eq("ad_id", adId);
  }

  const { error } = await admin
    .from("ads")
    .update({ status: nextStatus, updated_at: new Date().toISOString() })
    .eq("id", adId);

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, status: nextStatus });
}
