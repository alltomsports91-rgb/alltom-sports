import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManageStore } from "@/lib/permissions";
import { isSupabaseConfigured } from "@/lib/utils";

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

  const allFlag = request.nextUrl.searchParams.get("all") === "1";
  const admin = createAdminClient();
  const { data: prof } = await admin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (allFlag && (!prof || !canManageStore(prof.role))) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: only organizers can view all orders." },
      { status: 403 }
    );
  }

  let query = admin
    .from("orders")
    .select("*, buyer:profiles!orders_user_id_fkey(id, name, role)")
    .order("created_at", { ascending: false });

  if (!allFlag) {
    query = query.eq("user_id", user.id);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, orders: data || [] });
}
