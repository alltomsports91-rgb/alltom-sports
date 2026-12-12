import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/utils";

export async function POST(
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

  const { id: bookingId } = await context.params;
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("cancel_booking", {
    p_booking_id: bookingId,
    p_actor_id: user.id,
    p_force_poster_refund: false,
  });

  if (error || !data?.ok) {
    return NextResponse.json(
      { ok: false, error: error?.message || data?.error || "Could not cancel booking." },
      { status: 400 }
    );
  }

  return NextResponse.json(data);
}
