"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CameraOff, CheckCircle2, Keyboard, Sparkles, XCircle } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";

export default function ScanQrPage() {
  const { profile, refreshProfile, setWalletOpen } = useApp();
  const { showToast } = useToast();

  const [manualCode, setManualCode] = useState("");
  const [scanning, setScanning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{
    ok: boolean;
    points?: number;
    newBalance?: number;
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
        const res = await fetch("/api/qr/redeem", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: cleaned }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          const msg = json.error || "Failed to redeem QR code";
          setResult({ ok: false, error: msg });
          showToast(msg, "error");
          return;
        }
        setResult({
          ok: true,
          points: json.points,
          newBalance: json.new_balance,
        });
        showToast(`+${json.points} points earned!`, "success");
        setManualCode("");
        await refreshProfile();
      } catch {
        setResult({ ok: false, error: "Network error redeeming QR." });
        showToast("Network error redeeming QR", "error");
      } finally {
        setSubmitting(false);
        processingRef.current = false;
      }
    },
    [refreshProfile, showToast]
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
        () => {
          // Per-frame scan failures are normal while aiming
        }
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

  return (
    <AppShell>
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-white">
            Scan Event QR
          </h1>
          <p className="text-xs text-slate-400">
            Check in at stadium gates or events to earn FanZone points.
          </p>
        </div>

        {/* Result Banner */}
        {result && (
          <div
            className={`rounded-3xl border p-5 text-center transition-all ${
              result.ok
                ? "border-emerald-400/50 bg-gradient-to-br from-emerald-950/80 to-[#101726] animate-pulse"
                : "border-rose-500/40 bg-rose-950/30"
            }`}
          >
            {result.ok ? (
              <div className="space-y-2">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
                  <Sparkles className="h-7 w-7" />
                </div>
                <p className="text-2xl font-black text-emerald-300">
                  +{result.points} points!
                </p>
                <p className="text-xs text-slate-300">
                  Updated Wallet Balance:{" "}
                  <span className="font-bold text-white">
                    {result.newBalance ?? profile?.points_balance ?? 0} pts
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => setWalletOpen(true)}
                  className="mt-2 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-xs font-bold text-slate-950"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Open Wallet
                </button>
              </div>
            ) : (
              <div className="space-y-1.5">
                <XCircle className="mx-auto h-9 w-9 text-rose-400" />
                <p className="text-sm font-bold text-rose-200">{result.error}</p>
              </div>
            )}
          </div>
        )}

        {/* Camera Scanner Box */}
        <div className="overflow-hidden rounded-3xl border border-slate-800 bg-[#101726] p-4">
          <div
            id="qr-reader-region"
            className="mx-auto min-h-[240px] w-full overflow-hidden rounded-2xl bg-[#070b14] flex items-center justify-center"
          >
            {!scanning && (
              <div className="px-6 py-10 text-center">
                <Camera className="mx-auto h-10 w-10 text-slate-500" />
                <p className="mt-2 text-xs text-slate-400">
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
                className="flex w-full min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/15 text-sm font-bold text-rose-300"
              >
                <CameraOff className="h-4 w-4" />
                Stop Camera
              </button>
            ) : (
              <button
                type="button"
                onClick={startCamera}
                className="flex w-full min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-emerald-500 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400"
              >
                <Camera className="h-4 w-4" />
                Start Camera Scanner
              </button>
            )}
          </div>
        </div>

        {/* Manual Code Fallback */}
        <form
          onSubmit={handleManualSubmit}
          className="rounded-3xl border border-slate-800 bg-[#101726] p-4 space-y-3"
        >
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-bold text-white">Enter code manually</h2>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="e.g. FANZONE50"
              aria-label="QR code token"
              className="flex-1 min-h-[46px] rounded-2xl border border-slate-700 bg-[#070b14] px-3.5 font-mono text-sm uppercase text-white placeholder:normal-case placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={submitting || !manualCode.trim()}
              className="min-h-[46px] rounded-2xl bg-orange-500 px-5 text-xs font-extrabold text-slate-950 hover:bg-orange-400 disabled:opacity-40"
            >
              {submitting ? "..." : "Claim"}
            </button>
          </div>
          <p className="text-[11px] text-slate-500">
            Seeded demo code: <code className="text-emerald-300">FANZONE50</code> (+50 pts)
          </p>
        </form>
      </div>
    </AppShell>
  );
}
