import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canScanQR } from "@/lib/permissions";
import { isSupabaseConfigured } from "@/lib/utils";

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

  const body = await request.json().catch(() => null);
  const rawToken = typeof body?.token === "string" ? body.token.trim() : "";
  const mode = body?.mode === "ticket" ? "ticket" : "auto";
  const expectedAdId =
    typeof body?.ad_id === "string" && body.ad_id.trim() ? body.ad_id.trim() : null;

  if (!rawToken) {
    return NextResponse.json({ ok: false, error: "QR token is required." }, { status: 400 });
  }

  const admin = createAdminClient();

  // 1. Profile QR detection
  if (mode === "auto" && rawToken.startsWith("FANZONE:PROFILE:")) {
    const profileId = rawToken.replace("FANZONE:PROFILE:", "").trim();
    if (profileId) {
      return NextResponse.json({
        ok: true,
        kind: "profile",
        profile_id: profileId,
      });
    }
  }

  // 2. Ticket QR check (FZT-... or any code matching ad_tickets)
  const { data: maybeTicket } = await admin
    .from("ad_tickets")
    .select("id")
    .ilike("ticket_code", rawToken)
    .maybeSingle();

  if (mode === "ticket" || maybeTicket || rawToken.toUpperCase().startsWith("FZT-")) {
    const { data, error } = await admin.rpc("check_in_ticket", {
      p_ticket_code: rawToken,
      p_scanner_id: user.id,
      p_expected_ad_id: expectedAdId,
    });

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    }
    if (!data?.ok) {
      return NextResponse.json(
        {
          ok: false,
          kind: "ticket",
          code: data?.code,
          error: data?.error || "Invalid QR code",
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      kind: "ticket",
      ...data,
    });
  }

  // 3. Points Event QR code fallback (fans & players only)
  const { data: prof } = await admin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!prof || !canScanQR(prof.role)) {
    return NextResponse.json(
      { ok: false, error: "Invalid QR code" },
      { status: 400 }
    );
  }

  const { data, error } = await admin.rpc("redeem_qr_code", {
    p_token: rawToken,
    p_user_id: user.id,
  });

  if (error || !data?.ok) {
    return NextResponse.json(
      { ok: false, error: error?.message || data?.error || "Invalid QR code" },
      { status: 400 }
    );
  }

  return NextResponse.json({
    ok: true,
    kind: "points",
    ...data,
  });
}
