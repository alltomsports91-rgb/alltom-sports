import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hasRazorpayKeys, isMockFallbackAllowed } from "@/lib/razorpay";
import { isSupabaseConfigured } from "@/lib/utils";

export async function GET() {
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

  const admin = createAdminClient();
  const [profRes, pointsRes, couponsRes, userCouponsRes, moneyRes, topupsRes] =
    await Promise.all([
      admin.from("profiles").select("*").eq("id", user.id).single(),
      admin
        .from("points_ledger")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(50),
      admin.from("coupons").select("*").order("points_cost", { ascending: true }),
      admin
        .from("user_coupons")
        .select("*, coupon:coupons(*)")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false }),
      admin
        .from("money_ledger")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(50),
      admin
        .from("wallet_topups")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(30),
    ]);

  if (profRes.error || !profRes.data) {
    return NextResponse.json({ ok: false, error: "Profile not found" }, { status: 404 });
  }

  const prof = profRes.data as {
    points_balance?: number;
    lifetime_points?: number;
    money_balance?: number;
  };

  const migrationPending = Boolean(moneyRes.error || topupsRes.error);

  return NextResponse.json({
    ok: true,
    points_balance: Number(prof.points_balance ?? 0),
    lifetime_points: Number(prof.lifetime_points ?? 0),
    money_balance: Number(prof.money_balance ?? 0),
    money_ledger: moneyRes.error ? [] : moneyRes.data || [],
    points_ledger: pointsRes.error ? [] : pointsRes.data || [],
    topups: topupsRes.error ? [] : topupsRes.data || [],
    coupons: couponsRes.error ? [] : couponsRes.data || [],
    user_coupons: userCouponsRes.error ? [] : userCouponsRes.data || [],
    razorpay_configured: hasRazorpayKeys(),
    mock_fallback_allowed: isMockFallbackAllowed(),
    migration_pending: migrationPending,
  });
}
