import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isMockFallbackAllowed } from "@/lib/razorpay";
import { isSupabaseConfigured } from "@/lib/utils";

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Supabase not configured" },
      { status: 500 }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const items = Array.isArray(body?.items) ? body.items : [];
  const couponCode =
    typeof body?.couponCode === "string" ? body.couponCode.trim() : null;
  const usePoints = Boolean(body?.usePoints);
  const address = body?.address ?? {};
  const paymentMethod =
    body?.paymentMethod === "mock_fallback" ? "mock_fallback" : "wallet";

  if (paymentMethod === "mock_fallback" && !isMockFallbackAllowed()) {
    return NextResponse.json(
      { ok: false, error: "Mock payment fallback is disabled when Razorpay is configured." },
      { status: 403 }
    );
  }

  if (!items.length) {
    return NextResponse.json(
      { ok: false, error: "Your cart is empty." },
      { status: 400 }
    );
  }

  if (!address?.name?.trim() || !address?.phone?.trim() || !address?.address?.trim()) {
    return NextResponse.json(
      { ok: false, error: "Please complete your shipping address." },
      { status: 400 }
    );
  }

  try {
    const admin = createAdminClient();
    const cleanAddress = {
      name: address.name.trim(),
      phone: address.phone.trim(),
      address: address.address.trim(),
    };

    const { data, error } = await admin.rpc("place_order", {
      p_user_id: user.id,
      p_items: items,
      p_coupon_code: couponCode || null,
      p_use_points: usePoints,
      p_address: cleanAddress,
      p_payment_method: paymentMethod,
    });

    if (error) {
      if (
        error.message.includes("place_order") &&
        paymentMethod === "mock_fallback"
      ) {
        const legacy = await admin.rpc("create_order_atomic", {
          p_user_id: user.id,
          p_items: items,
          p_coupon_code: couponCode || null,
          p_use_points: usePoints,
          p_address: cleanAddress,
        });
        if (legacy.error || !legacy.data?.ok) {
          return NextResponse.json(
            { ok: false, error: legacy.error?.message || legacy.data?.error || "Order failed" },
            { status: 400 }
          );
        }
        return NextResponse.json(legacy.data);
      }
      return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    }

    if (!data?.ok) {
      return NextResponse.json(data, { status: 400 });
    }

    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
