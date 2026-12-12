import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManageStore } from "@/lib/permissions";
import { isSupabaseConfigured } from "@/lib/utils";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Supabase not configured" }, { status: 500 });
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { id: orderId } = await context.params;
  const admin = createAdminClient();

  const { data: prof } = await admin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!prof || !canManageStore(prof.role)) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: only organizers can refund orders." },
      { status: 403 }
    );
  }

  const { data, error } = await admin.rpc("refund_order", {
    p_order_id: orderId,
    p_actor_id: user.id,
  });

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }

  if (!data?.ok) {
    return NextResponse.json(data, { status: 400 });
  }

  return NextResponse.json(data);
}
