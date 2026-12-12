"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, IndianRupee, Loader2, ShieldCheck, Sparkles } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { formatINR } from "@/lib/utils";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (res: unknown) => void) => void;
    };
  }
}

const QUICK_AMOUNTS = [100, 250, 500, 1000];
const MIN_TOPUP = 10;
const MAX_TOPUP = 5000;
const MAX_BALANCE = 10000;

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(true));
      existing.addEventListener("error", () => resolve(false));
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function TopUpSheet({
  open,
  onClose,
  prefillAmount,
  currentBalance = 0,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  prefillAmount?: number | null;
  currentBalance?: number;
  onSuccess?: (newBalance: number, addedAmount: number) => void | Promise<void>;
}) {
  const { user, profile, refreshProfile } = useApp();
  const { showToast } = useToast();

  const [amountInput, setAmountInput] = useState("250");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [missingKeysHint, setMissingKeysHint] = useState(false);
  const [successInfo, setSuccessInfo] = useState<{
    added: number;
    balance: number;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      setErrorMsg(null);
      setMissingKeysHint(false);
      setSuccessInfo(null);
      if (prefillAmount && prefillAmount > 0) {
        const clamped = Math.min(MAX_TOPUP, Math.max(MIN_TOPUP, Math.ceil(prefillAmount)));
        setAmountInput(String(clamped));
      } else {
        setAmountInput("250");
      }
    }, 0);
    return () => clearTimeout(t);
  }, [open, prefillAmount]);

  const parsedAmount = Number(amountInput);
  const remainingRoom = Math.max(0, MAX_BALANCE - Number(currentBalance || 0));

  const handleStartTopUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setMissingKeysHint(false);

    if (!Number.isFinite(parsedAmount) || parsedAmount < MIN_TOPUP || parsedAmount > MAX_TOPUP) {
      setErrorMsg(`Enter an amount between ₹${MIN_TOPUP} and ₹${MAX_TOPUP.toLocaleString("en-IN")}.`);
      return;
    }
    if (parsedAmount > remainingRoom) {
      setErrorMsg(
        `Wallet cap is ₹${MAX_BALANCE.toLocaleString("en-IN")}. You can add up to ${formatINR(remainingRoom)}.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded || !window.Razorpay) {
        setErrorMsg("Could not load Razorpay Checkout script. Check your internet connection.");
        return;
      }

      const createRes = await fetch("/api/wallet/topup/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount_rupees: Math.round(parsedAmount * 100) / 100 }),
      });
      const createJson = await createRes.json().catch(() => null);

      if (!createRes.ok || !createJson?.ok) {
        if (createJson?.code === "RAZORPAY_NOT_CONFIGURED") {
          setMissingKeysHint(true);
        }
        setErrorMsg(createJson?.error || "Could not start top-up.");
        return;
      }

      const topupId: string = createJson.topup_id;

      const rzp = new window.Razorpay({
        key: createJson.key_id,
        amount: createJson.amount,
        currency: createJson.currency || "INR",
        name: "FanZone Sports",
        description: "Store Wallet Top-Up (Test Mode)",
        order_id: createJson.order_id,
        prefill: {
          name: profile?.name || "",
          email: user?.email || "",
        },
        theme: {
          color: "#c8102e",
        },
        modal: {
          ondismiss: async () => {
            await fetch("/api/wallet/topup/status", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ topup_id: topupId, action: "cancel" }),
            }).catch(() => null);
            showToast("Top-up cancelled — no money charged.", "info");
            setSubmitting(false);
          },
        },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verifyRes = await fetch("/api/wallet/topup/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });
            const verifyJson = await verifyRes.json().catch(() => null);

            if (!verifyRes.ok || !verifyJson?.ok) {
              setErrorMsg(verifyJson?.error || "Payment verification failed.");
              showToast(verifyJson?.error || "Verification failed", "error");
              return;
            }

            const newBal = Number(verifyJson.new_balance);
            const added = Number(verifyJson.amount);
            setSuccessInfo({ added, balance: newBal });
            await refreshProfile();
            showToast(`${formatINR(added)} added to your wallet!`, "success");
            if (onSuccess) {
              await onSuccess(newBal, added);
            }
          } finally {
            setSubmitting(false);
          }
        },
      });

      rzp.on("payment.failed", async () => {
        await fetch("/api/wallet/topup/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ topup_id: topupId, action: "fail" }),
        }).catch(() => null);
        setErrorMsg("Test payment failed. You can retry with a valid test card.");
        showToast("Payment failed — no balance changed.", "error");
        setSubmitting(false);
      });

      rzp.open();
    } catch {
      setErrorMsg("Network error starting Razorpay checkout.");
      setSubmitting(false);
    }
  };

  return (
    <BottomSheet open={open} onClose={onClose} title="Add Money to Wallet">
      {successInfo ? (
        <div className="py-5 text-center space-y-4">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 animate-bounce">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <div>
            <p className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-extrabold text-emerald-700">
              <Sparkles className="h-3.5 w-3.5" />+{formatINR(successInfo.added)} Added!
            </p>
            <h3 className="mt-2 text-lg font-black text-slate-900 tabular-nums">
              New Balance: {formatINR(successInfo.balance)}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Ready to use in the FanZone merch store.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[46px] rounded-2xl bg-[#c8102e] text-sm font-extrabold text-white"
          >
            Done
          </button>
        </div>
      ) : (
        <form onSubmit={handleStartTopUp} className="space-y-4">
          <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span className="font-bold">Test mode: no real money is charged</span>
          </div>

          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
              Quick Amounts
            </p>
            <div className="grid grid-cols-4 gap-2">
              {QUICK_AMOUNTS.map((amt) => {
                const selected = Number(amountInput) === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setAmountInput(String(amt))}
                    className={`min-h-[44px] rounded-2xl border text-xs font-extrabold tabular-nums transition ${
                      selected
                        ? "border-[#c8102e] bg-red-50 text-[#c8102e]"
                        : "border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
                    }`}
                  >
                    ₹{amt.toLocaleString("en-IN")}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="topup-custom-amount"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500"
            >
              Custom Amount (₹{MIN_TOPUP} – ₹{MAX_TOPUP.toLocaleString("en-IN")})
            </label>
            <div className="relative">
              <IndianRupee className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="topup-custom-amount"
                type="number"
                inputMode="decimal"
                step="0.01"
                min={MIN_TOPUP}
                max={MAX_TOPUP}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="250"
                className="w-full min-h-[48px] rounded-2xl border border-slate-200 bg-slate-50 pl-10 pr-4 text-base font-black text-slate-900 tabular-nums focus:border-[#c8102e] focus:outline-none"
              />
            </div>
            <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
              Current balance: {formatINR(currentBalance)} • Max wallet limit:{" "}
              {formatINR(MAX_BALANCE)}
            </p>
          </div>

          {errorMsg && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              {errorMsg}
              {missingKeysHint && (
                <p className="mt-1 text-[11px] text-rose-600">
                  Tip: See README &ldquo;Razorpay Test Keys&rdquo; to set test keys in{" "}
                  <code>.env.local</code>, or use store checkout mock fallback in dev mode.
                </p>
              )}
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-600 flex items-start gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
            <span>
              Money can only be used in FanZone Tickets &amp; Products. It can&apos;t be withdrawn or
              converted to points.
            </span>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#c8102e] text-sm font-extrabold text-white hover:bg-[#a50d26] disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Opening Razorpay...
              </>
            ) : (
              `Add ${Number.isFinite(parsedAmount) && parsedAmount > 0 ? formatINR(parsedAmount) : "Money"}`
            )}
          </button>
        </form>
      )}
    </BottomSheet>
  );
}
