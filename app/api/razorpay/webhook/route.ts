import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyRazorpayWebhookSignature } from "@/lib/razorpay";
import { isSupabaseConfigured } from "@/lib/utils";

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Supabase not configured" }, { status: 500 });
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature") || "";

  if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
    console.warn("[razorpay/webhook] Rejected invalid webhook signature");
    return NextResponse.json(
      { ok: false, error: "Invalid webhook signature" },
      { status: 400 }
    );
  }

  let event: {
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          amount?: number;
          currency?: string;
          status?: string;
        };
      };
    };
  };

  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON payload" }, { status: 400 });
  }

  const eventType = event.event || "";
  const payment = event.payload?.payment?.entity;
  const orderId = payment?.order_id;
  const paymentId = payment?.id;

  console.info("[razorpay/webhook] Event received:", {
    eventType,
    orderId,
    paymentId,
  });

  if (!orderId || !paymentId) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const admin = createAdminClient();
  const { data: topup } = await admin
    .from("wallet_topups")
    .select("*")
    .eq("razorpay_order_id", orderId)
    .maybeSingle();

  if (!topup) {
    console.warn("[razorpay/webhook] No matching wallet_topups row for order:", orderId);
    return NextResponse.json({ ok: true, ignored: true });
  }

  if (eventType === "payment.captured") {
    const expectedPaise = Math.round(Number(topup.amount) * 100);
    if (payment.amount !== expectedPaise || payment.currency !== "INR") {
      console.warn("[razorpay/webhook] Amount/currency mismatch", {
        topupId: topup.id,
        expectedPaise,
        actual: payment.amount,
      });
      return NextResponse.json({ ok: false, error: "Amount mismatch" }, { status: 400 });
    }

    const { data: creditRes, error: creditErr } = await admin.rpc("credit_topup", {
      p_topup_id: topup.id,
      p_payment_id: paymentId,
    });

    if (creditErr || !creditRes?.ok) {
      console.error("[razorpay/webhook] credit_topup error:", creditErr?.message || creditRes?.error);
      return NextResponse.json({ ok: false, error: "Credit failed" }, { status: 500 });
    }

    console.info("[razorpay/webhook] Top-up credited:", {
      topupId: topup.id,
      paymentId,
      alreadyCredited: creditRes.already_credited,
    });
  } else if (eventType === "payment.failed") {
    if (topup.status === "created") {
      await admin
        .from("wallet_topups")
        .update({
          status: "failed",
          razorpay_payment_id: paymentId,
          updated_at: new Date().toISOString(),
        })
        .eq("id", topup.id)
        .eq("status", "created");
    }
  }

  return NextResponse.json({ ok: true });
}
