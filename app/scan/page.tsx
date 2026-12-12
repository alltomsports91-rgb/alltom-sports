"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, CameraOff, CheckCircle2, Keyboard, Sparkles, Ticket, XCircle } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { canScanQR } from "@/lib/permissions";

export default function ScanQrPage() {
  const router = useRouter();
  const { profile, refreshProfile, setWalletOpen } = useApp();
  const { showToast } = useToast();

  const [manualCode, setManualCode] = useState("");
  const [scanning, setScanning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{
    ok: boolean;
    kind?: "points" | "ticket" | "profile";
    points?: number;
    newBalance?: number;
    holderName?: string;
    seats?: number;
    adTitle?: string;
    error?: string;
  } | null>(null);

  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);
  const processingRef = useRef(false);

  const stopCamera = useCallback(async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // Ignore stop errors if already stopped
      }
      scannerRef.current = null;
    }
    setScanning(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const redeemToken = useCallback(
    async (token: string) => {
      const cleaned = token.trim();
      if (!cleaned || processingRef.current) return;
      processingRef.current = true;
      setSubmitting(true);
      setResult(null);

      try {
        const res = await fetch("/api/qr/resolve", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: cleaned, mode: "auto" }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          const msg = json.error || "Invalid QR code";
          setResult({ ok: false, kind: json.kind, error: msg });
          showToast(msg, "error");
          return;
        }
        if (json.kind === "profile" && json.profile_id) {
          showToast("Opening profile...", "success");
          router.push(`/profile/${json.profile_id}`);
          return;
        }
        if (json.kind === "ticket") {
          setResult({
            ok: true,
            kind: "ticket",
            holderName: json.holder_name || "Guest",
            seats: Number(json.seats || 1),
            adTitle: json.ad_title,
          });
          showToast(
            `Valid: ${json.holder_name || "Ticket"}, ${json.seats || 1} seat${Number(json.seats || 1) === 1 ? "" : "s"}`,
            "success"
          );
          setManualCode("");
          return;
        }
        setResult({
          ok: true,
          kind: "points",
          points: json.points,
          newBalance: json.new_balance,
        });
        showToast(`+${json.points} points earned!`, "success");
        setManualCode("");
        await refreshProfile();
      } catch {
        setResult({ ok: false, error: "Network error resolving QR." });
        showToast("Network error resolving QR", "error");
      } finally {
        setSubmitting(false);
        processingRef.current = false;
      }
    },
    [refreshProfile, router, showToast]
  );

  const startCamera = async () => {
    setResult(null);
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const qr = new Html5Qrcode("qr-reader-region");
      scannerRef.current = qr;
      setScanning(true);

      await qr.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        async (decodedText) => {
          await stopCamera();
          await redeemToken(decodedText);
        },
        () => {}
      );
    } catch (err) {
      setScanning(false);
      showToast(
        err instanceof Error
          ? `Camera unavailable: ${err.message}`
          : "Could not start camera. Use manual code entry below.",
        "error"
      );
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await redeemToken(manualCode);
  };

  const canPoints = profile ? canScanQR(profile.role) : true;

  return (
    <AppShell>
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-black uppercase tracking-tight text-slate-900">
            Unified QR Scanner
          </h1>
          <p className="text-xs text-slate-500">
            {canPoints
              ? "Scan event QR codes, FanZone profiles, or your event check-in tickets."
              : "Scan guest check-in tickets for your events or open FanZone profiles."}
          </p>
        </div>

        {result && (
          <div
            className={`rounded-2xl border p-5 text-center transition-all ${
              result.ok
                ? "border-emerald-300 bg-emerald-50"
                : "border-rose-200 bg-rose-50"
            }`}
          >
            {result.ok ? (
              result.kind === "ticket" ? (
                <div className="space-y-2">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                    <Ticket className="h-7 w-7" />
                  </div>
                  <p className="text-lg font-black text-emerald-800">
                    Valid Ticket Checked In
                  </p>
                  <p className="text-sm font-bold text-slate-900">
                    {result.holderName} · {result.seats} seat{result.seats === 1 ? "" : "s"}
                  </p>
                  {result.adTitle && (
                    <p className="text-xs text-slate-600">{result.adTitle}</p>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                    <Sparkles className="h-7 w-7" />
                  </div>
                  <p className="text-2xl font-black text-emerald-700">
                    +{result.points} points!
                  </p>
                  <p className="text-xs text-slate-600">
                    Updated Wallet Balance:{" "}
                    <span className="font-bold text-slate-900">
                      {result.newBalance ?? profile?.points_balance ?? 0} pts
                    </span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setWalletOpen(true)}
                    className="mt-2 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Open Wallet
                  </button>
                </div>
              )
            ) : (
              <div className="space-y-1.5">
                <XCircle className="mx-auto h-9 w-9 text-rose-500" />
                <p className="text-sm font-bold text-rose-700">{result.error}</p>
              </div>
            )}
          </div>
        )}

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div
            id="qr-reader-region"
            className="mx-auto min-h-[240px] w-full overflow-hidden rounded-xl bg-slate-900 flex items-center justify-center"
          >
            {!scanning && (
              <div className="px-6 py-10 text-center">
                <Camera className="mx-auto h-10 w-10 text-slate-400" />
                <p className="mt-2 text-xs text-slate-300">
                  Point your camera at a FanZone event QR code
                </p>
              </div>
            )}
          </div>

          <div className="mt-3">
            {scanning ? (
              <button
                type="button"
                onClick={stopCamera}
                className="flex w-full min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 text-sm font-bold text-rose-700"
              >
                <CameraOff className="h-4 w-4" />
                Stop Camera
              </button>
            ) : (
              <button
                type="button"
                onClick={startCamera}
                className="flex w-full min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#c8102e] text-sm font-extrabold text-white shadow hover:bg-[#a50d26]"
              >
                <Camera className="h-4 w-4" />
                Start Camera Scanner
              </button>
            )}
          </div>
        </div>

        <form
          onSubmit={handleManualSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs"
        >
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-[#c8102e]" />
            <h2 className="text-sm font-bold text-slate-900">Enter code manually</h2>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder={canPoints ? "e.g. FANZONE50 or FZT-..." : "e.g. FZT-DEMOVALID0001"}
              aria-label="QR code token"
              className="flex-1 min-h-[46px] rounded-2xl border border-slate-200 bg-slate-50 px-3.5 font-mono text-sm uppercase text-slate-900 placeholder:normal-case placeholder:text-slate-400 focus:border-[#c8102e] focus:outline-none"
            />
            <button
              type="submit"
              disabled={submitting || !manualCode.trim()}
              className="min-h-[46px] rounded-2xl bg-[#c8102e] px-5 text-xs font-extrabold text-white hover:bg-[#a50d26] disabled:opacity-40"
            >
              {submitting ? "..." : "Verify"}
            </button>
          </div>
          <p className="text-[11px] text-slate-500">
            {canPoints ? (
              <>
                Demo codes: <code className="font-bold text-[#c8102e]">FANZONE50</code> (+50 pts) or ticket <code className="font-bold text-[#c8102e]">FZT-DEMOVALID0001</code>
              </>
            ) : (
              <>
                Example ticket code: <code className="font-bold text-[#c8102e]">FZT-DEMOVALID0001</code>
              </>
            )}
          </p>
        </form>
      </div>
    </AppShell>
  );
}
