import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  createRazorpayOrder,
  getRazorpayPublicKeyId,
  hasRazorpayKeys,
  MAX_TOPUP_RUPEES,
  MAX_WALLET_BALANCE,
  MIN_TOPUP_RUPEES,
  TOPUP_RATE_LIMIT_PER_HOUR,
} from "@/lib/razorpay";
import { isSupabaseConfigured } from "@/lib/utils";

export async function POST(request: NextRequest) {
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

  if (!hasRazorpayKeys()) {
    return NextResponse.json(
      {
        ok: false,
        code: "RAZORPAY_NOT_CONFIGURED",
        error:
          "Razorpay test keys are not configured yet. Add RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and NEXT_PUBLIC_RAZORPAY_KEY_ID to .env.local.",
      },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => null);
  const rawAmount = Number(body?.amount_rupees);

  if (!Number.isFinite(rawAmount) || Number.isNaN(rawAmount) || rawAmount <= 0) {
    return NextResponse.json(
      { ok: false, error: "Enter a valid positive top-up amount." },
      { status: 400 }
    );
  }

  const amountRupees = Math.round(rawAmount * 100) / 100;
  if (amountRupees < MIN_TOPUP_RUPEES) {
    return NextResponse.json(
      { ok: false, error: `Minimum top-up amount is ₹${MIN_TOPUP_RUPEES}.` },
      { status: 400 }
    );
  }
  if (amountRupees > MAX_TOPUP_RUPEES) {
    return NextResponse.json(
      { ok: false, error: `Maximum single top-up is ₹${MAX_TOPUP_RUPEES.toLocaleString("en-IN")}.` },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const oneHourAgo = new Date(Date.now() - 3600_000).toISOString();

  const [profRes, rateRes] = await Promise.all([
    admin.from("profiles").select("money_balance, name").eq("id", user.id).single(),
    admin
      .from("wallet_topups")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .gte("created_at", oneHourAgo),
  ]);

  if (profRes.error) {
    console.error("[topup/create] Profile lookup error:", profRes.error.message);
    return NextResponse.json(
      {
        ok: false,
        error: "Wallet database migration not applied yet. Run supabase/migrations/money_wallet.sql.",
      },
      { status: 400 }
    );
  }

  const currentBalance = Number((profRes.data as { money_balance?: number })?.money_balance ?? 0);
  if (currentBalance + amountRupees > MAX_WALLET_BALANCE) {
    const allowedMax = Math.max(0, MAX_WALLET_BALANCE - currentBalance);
    return NextResponse.json(
      {
        ok: false,
        error: `Maximum wallet balance is ₹${MAX_WALLET_BALANCE.toLocaleString("en-IN")}. You can add up to ₹${allowedMax.toFixed(2)}.`,
      },
      { status: 400 }
    );
  }

  if (!rateRes.error && (rateRes.count ?? 0) >= TOPUP_RATE_LIMIT_PER_HOUR) {
    return NextResponse.json(
      {
        ok: false,
        error: `Rate limit reached (${TOPUP_RATE_LIMIT_PER_HOUR} top-ups/hour). Please try again later.`,
      },
      { status: 429 }
    );
  }

  const topupId = crypto.randomUUID();
  const amountPaise = Math.round(amountRupees * 100);

  try {
    const rzpOrder = await createRazorpayOrder({
      amountPaise,
      receipt: topupId,
      notes: {
        user_id: user.id,
        topup_id: topupId,
      },
    });

    const { error: insertErr } = await admin.from("wallet_topups").insert({
      id: topupId,
      user_id: user.id,
      amount: amountRupees,
      razorpay_order_id: rzpOrder.id,
      status: "created",
    });

    if (insertErr) {
      console.error("[topup/create] DB insert failed:", insertErr.message);
      return NextResponse.json(
        { ok: false, error: "Could not save top-up order." },
        { status: 500 }
      );
    }

    console.info("[topup/create] Created top-up", {
      topupId,
      orderId: rzpOrder.id,
      userId: user.id,
      amountRupees,
    });

    return NextResponse.json({
      ok: true,
      topup_id: topupId,
      order_id: rzpOrder.id,
      key_id: getRazorpayPublicKeyId(),
      amount: amountPaise,
      amount_rupees: amountRupees,
      currency: "INR",
    });
  } catch (err) {
    console.error("[topup/create] Razorpay order error:", err);
    return NextResponse.json(
      { ok: false, error: "Could not initiate Razorpay test checkout. Try again." },
      { status: 502 }
    );
  }
}
