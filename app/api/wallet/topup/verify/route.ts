import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  fetchRazorpayPayment,
  verifyRazorpayPaymentSignature,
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

  const body = await request.json().catch(() => null);
  const razorpayOrderId =
    typeof body?.razorpay_order_id === "string" ? body.razorpay_order_id.trim() : "";
  const razorpayPaymentId =
    typeof body?.razorpay_payment_id === "string" ? body.razorpay_payment_id.trim() : "";
  const razorpaySignature =
    typeof body?.razorpay_signature === "string" ? body.razorpay_signature.trim() : "";

  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return NextResponse.json(
      { ok: false, error: "Missing Razorpay payment verification fields." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: topup, error: topupErr } = await admin
    .from("wallet_topups")
    .select("*")
    .eq("razorpay_order_id", razorpayOrderId)
    .maybeSingle();

  if (topupErr || !topup) {
    return NextResponse.json(
      { ok: false, error: "Top-up order not found." },
      { status: 404 }
    );
  }

  if (topup.user_id !== user.id) {
    console.warn("[topup/verify] Ownership mismatch", {
      topupId: topup.id,
      owner: topup.user_id,
      caller: user.id,
    });
    return NextResponse.json(
      { ok: false, error: "Forbidden: this order belongs to another account." },
      { status: 403 }
    );
  }

  const validSig = verifyRazorpayPaymentSignature({
    orderId: razorpayOrderId,
    paymentId: razorpayPaymentId,
    signature: razorpaySignature,
  });

  if (!validSig) {
    console.warn("[topup/verify] Invalid HMAC signature", {
      topupId: topup.id,
      orderId: razorpayOrderId,
      paymentId: razorpayPaymentId,
    });
    return NextResponse.json(
      { ok: false, error: "Invalid payment signature." },
      { status: 400 }
    );
  }

  // Confirm with Razorpay fetch-payment API (server-side authority on amount/status)
  const expectedPaise = Math.round(Number(topup.amount) * 100);
  const rzpPayment = await fetchRazorpayPayment(razorpayPaymentId);
  if (rzpPayment) {
    if (
      rzpPayment.order_id !== razorpayOrderId ||
      rzpPayment.amount !== expectedPaise ||
      rzpPayment.currency !== "INR" ||
      (rzpPayment.status !== "captured" && rzpPayment.status !== "authorized")
    ) {
      console.warn("[topup/verify] Payment mismatch from Razorpay API", {
        topupId: topup.id,
        expectedPaise,
        rzpPayment,
      });
      return NextResponse.json(
        { ok: false, error: "Payment details did not match order amount or status." },
        { status: 400 }
      );
    }
  }

  const { data: creditRes, error: creditErr } = await admin.rpc("credit_topup", {
    p_topup_id: topup.id,
    p_payment_id: razorpayPaymentId,
  });

  if (creditErr || !creditRes?.ok) {
    console.error("[topup/verify] credit_topup failed:", creditErr?.message || creditRes?.error);
    return NextResponse.json(
      { ok: false, error: creditRes?.error || "Could not credit wallet balance." },
      { status: 400 }
    );
  }

  console.info("[topup/verify] Credited top-up", {
    topupId: topup.id,
    paymentId: razorpayPaymentId,
    alreadyCredited: creditRes.already_credited,
    newBalance: creditRes.new_balance,
  });

  return NextResponse.json({
    ok: true,
    amount: Number(creditRes.amount ?? topup.amount),
    new_balance: Number(creditRes.new_balance),
    already_credited: Boolean(creditRes.already_credited),
  });
}
