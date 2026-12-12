import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchRazorpayOrderPayments } from "@/lib/razorpay";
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
  const topupId = typeof body?.topup_id === "string" ? body.topup_id.trim() : "";
  const action =
    body?.action === "cancel" || body?.action === "fail" ? body.action : "check";

  if (!topupId) {
    return NextResponse.json({ ok: false, error: "Missing topup_id" }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: topup, error } = await admin
    .from("wallet_topups")
    .select("*")
    .eq("id", topupId)
    .maybeSingle();

  if (error || !topup) {
    return NextResponse.json({ ok: false, error: "Top-up not found" }, { status: 404 });
  }

  if (topup.user_id !== user.id) {
    return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
  }

  if (action === "cancel" || action === "fail") {
    if (topup.status === "created") {
      const nextStatus = action === "cancel" ? "cancelled" : "failed";
      await admin
        .from("wallet_topups")
        .update({ status: nextStatus, updated_at: new Date().toISOString() })
        .eq("id", topup.id)
        .eq("status", "created");
      return NextResponse.json({ ok: true, status: nextStatus });
    }
    return NextResponse.json({ ok: true, status: topup.status });
  }

  // Re-check with Razorpay order payments API for 'created' pending top-ups
  if (topup.status === "paid") {
    return NextResponse.json({ ok: true, status: "paid", amount: Number(topup.amount) });
  }

  const payments = await fetchRazorpayOrderPayments(topup.razorpay_order_id);
  const expectedPaise = Math.round(Number(topup.amount) * 100);
  const captured = payments.find(
    (p) =>
      (p.status === "captured" || p.status === "authorized") &&
      p.amount === expectedPaise
  );

  if (captured) {
    const { data: creditRes, error: creditErr } = await admin.rpc("credit_topup", {
      p_topup_id: topup.id,
      p_payment_id: captured.id,
    });
    if (!creditErr && creditRes?.ok) {
      return NextResponse.json({
        ok: true,
        status: "paid",
        amount: Number(topup.amount),
        new_balance: Number(creditRes.new_balance),
      });
    }
  }

  if (payments.length > 0 && payments.every((p) => p.status === "failed")) {
    await admin
      .from("wallet_topups")
      .update({ status: "failed", updated_at: new Date().toISOString() })
      .eq("id", topup.id)
      .eq("status", "created");
    return NextResponse.json({ ok: true, status: "failed" });
  }

  return NextResponse.json({ ok: true, status: topup.status });
}
