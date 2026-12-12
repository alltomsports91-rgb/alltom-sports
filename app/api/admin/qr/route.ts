import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canGenerateQR } from "@/lib/permissions";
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

  const admin = createAdminClient();
  const { data: prof } = await admin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!prof || !canGenerateQR(prof.role)) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: only organizers can generate event QR codes." },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const points = Number(body?.points);
  const maxUses = Number(body?.max_uses);
  const matchId = typeof body?.match_id === "string" && body.match_id ? body.match_id : null;
  const expiresAt = typeof body?.expires_at === "string" ? body.expires_at : "";

  if (!Number.isInteger(points) || points <= 0 || !Number.isInteger(maxUses) || maxUses <= 0) {
    return NextResponse.json(
      { ok: false, error: "Valid positive points and max uses are required." },
      { status: 400 }
    );
  }

  const randomToken = "FZ-" + Math.random().toString(36).substring(2, 8).toUpperCase();

  const { data, error } = await admin
    .from("qr_codes")
    .insert({
      token: randomToken,
      points,
      match_id: matchId,
      expires_at: expiresAt ? new Date(expiresAt).toISOString() : new Date(Date.now() + 7 * 86400000).toISOString(),
      max_uses: maxUses,
      created_by: user.id,
    })
    .select("*, qr_scans(count)")
    .single();

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, qr: data });
}
