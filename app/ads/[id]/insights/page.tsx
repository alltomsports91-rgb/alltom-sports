"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  Download,
  Keyboard,
  MessageCircle,
  QrCode,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import type { AdItem, AdSlot } from "@/lib/types";
import { formatINR, isSupabaseConfigured } from "@/lib/utils";

interface RegistrantRow {
  booking_id: string;
  slot_id: string;
  user_id: string;
  name: string;
  avatar_url: string | null;
  seats: number;
  amount: number;
  payment_status: string;
  status: string;
  booked_at: string;
  checked_in_count: number;
  can_message: boolean;
}

function InsightsContent() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const adId = params?.id;
  const openScanInitially = searchParams?.get("scan") === "1";

  const { showToast } = useToast();
  const supabase = createClient();

  const [ad, setAd] = useState<AdItem | null>(null);
  const [stats, setStats] = useState({
    impressions: 0,
    clicks: 0,
    bookings: 0,
    seatsBooked: 0,
    revenue: 0,
    conversionRate: 0,
  });
  const [slotCheckIns, setSlotCheckIns] = useState<
    Record<string, { checkedIn: number; total: number }>
  >({});
  const [registrants, setRegistrants] = useState<RegistrantRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [scanMode, setScanMode] = useState(openScanInitially);
  const [manualCode, setManualCode] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [scanResult, setScanResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);

  const loadInsights = useCallback(async () => {
    if (!adId || !isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/ads/${adId}/registrants`, { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setErrorMsg(json?.error || "Could not load insights.");
        return;
      }
      setAd(json.ad as AdItem);
      setStats(json.stats);
      setSlotCheckIns(json.slotCheckIns || {});
      setRegistrants((json.registrants as RegistrantRow[]) || []);
    } catch {
      setErrorMsg("Network error loading insights.");
    } finally {
      setLoading(false);
    }
  }, [adId]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadInsights();
    }, 0);
    return () => clearTimeout(t);
  }, [loadInsights]);

  // Realtime live check-in counter updates
  useEffect(() => {
    if (!adId || !isSupabaseConfigured()) return;
    const ch = supabase
      .channel(`ad-checkin-${adId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "ad_tickets", filter: `ad_id=eq.${adId}` },
        () => {
          void loadInsights();
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [adId, loadInsights, supabase]);

  const stopCamera = useCallback(async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // Ignore stop errors
      }
      scannerRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, [stopCamera]);

  const checkInToken = async (code: string) => {
    const clean = code.trim();
    if (!clean || !adId) return;
    setScanResult(null);
    const res = await fetch("/api/qr/resolve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: clean, mode: "ticket", ad_id: adId }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      const err = json?.error || "Invalid QR code";
      setScanResult({ ok: false, message: err });
      showToast(err, "error");
      return;
    }
    const msg = `Valid: ${json.holder_name}, ${json.seats} seat(s)`;
    setScanResult({ ok: true, message: msg });
    setManualCode("");
    showToast(msg, "success");
    await loadInsights();
  };

  const startCamera = async () => {
    setScanResult(null);
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const qr = new Html5Qrcode("ticket-checkin-reader");
      scannerRef.current = qr;
      setCameraActive(true);
      await qr.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        async (text) => {
          await stopCamera();
          await checkInToken(text);
        },
        () => {}
      );
    } catch {
      setCameraActive(false);
      showToast("Camera unavailable — paste ticket code manually.", "error");
    }
  };

  const exportCsv = () => {
    const header = "Name,Seats,Status,BookedAt\n";
    const lines = registrants
      .map(
        (r) =>
          `"${r.name.replace(/"/g, '""')}",${r.seats},${r.status},"${new Date(
            r.booked_at
          ).toISOString()}"`
      )
      .join("\n");
    const blob = new Blob([header + lines], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `registrants-${adId?.slice(0, 8)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return <Skeleton className="h-64 w-full rounded-2xl" />;
  }

  if (errorMsg || !ad) {
    return (
      <EmptyState
        icon={<ShieldAlert className="h-6 w-6 text-[#c8102e]" />}
        title="Access restricted"
        description={errorMsg || "Insights could not be loaded."}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/ads/mine"
            aria-label="Back to My Ads"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-black uppercase tracking-tight text-slate-900">
              {ad.title}
            </h1>
            <p className="text-xs text-slate-500">Poster Insights &amp; Gate Check-in</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setScanMode((s) => !s)}
          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold ${
            scanMode ? "bg-[#c8102e] text-white" : "bg-slate-900 text-white"
          }`}
        >
          <QrCode className="h-4 w-4" />
          {scanMode ? "Close Scanner" : "Scan Tickets"}
        </button>
      </div>

      {/* Scanner Panel */}
      {scanMode && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs">
          <h2 className="text-sm font-black text-slate-900">Ticket Check-In Scanner</h2>
          <div
            id="ticket-checkin-reader"
            className="min-h-[200px] overflow-hidden rounded-xl bg-slate-900 flex items-center justify-center text-xs text-slate-400"
          >
            {!cameraActive && "Camera preview inactive"}
          </div>
          {!cameraActive ? (
            <button
              type="button"
              onClick={() => void startCamera()}
              className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#c8102e] text-xs font-extrabold text-white"
            >
              <Camera className="h-4 w-4" />
              Start Camera Scan
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void stopCamera()}
              className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-slate-200 text-xs font-bold text-slate-800"
            >
              <CameraOff className="h-4 w-4" />
              Stop Camera
            </button>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void checkInToken(manualCode);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <Keyboard className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Enter ticket code (e.g. FZT-...)"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 font-mono text-xs uppercase text-slate-900"
              />
            </div>
            <button
              type="submit"
              className="min-h-[42px] rounded-xl bg-slate-900 px-4 text-xs font-bold text-white"
            >
              Verify
            </button>
          </form>

          {scanResult && (
            <div
              className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold ${
                scanResult.ok
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : "bg-rose-50 text-rose-700 border border-rose-200"
              }`}
            >
              {scanResult.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <XCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{scanResult.message}</span>
            </div>
          )}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <p className="text-[10px] font-bold uppercase text-slate-400">Views / Clicks</p>
          <p className="mt-1 text-lg font-black text-slate-900 tabular-nums">
            {stats.impressions} / {stats.clicks}
          </p>
          <p className="text-[11px] text-slate-500">Conv: {stats.conversionRate}%</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <p className="text-[10px] font-bold uppercase text-slate-400">Bookings / Revenue</p>
          <p className="mt-1 text-lg font-black text-emerald-700 tabular-nums">
            {stats.seatsBooked} seats • {formatINR(stats.revenue)}
          </p>
          <p className="text-[11px] text-slate-500">{stats.bookings} confirmed orders</p>
        </div>
      </div>

      {/* Live Slot Check-in Counters */}
      {(ad.slots || []).length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Live Slot Check-Ins
          </h2>
          <div className="space-y-2">
            {(ad.slots as AdSlot[]).map((slot) => {
              const ci = slotCheckIns[slot.id] || { checkedIn: 0, total: 0 };
              return (
                <div
                  key={slot.id}
                  className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">
                      {new Date(slot.starts_at).toLocaleString()}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {slot.seats_booked} / {slot.seats_total} seats booked
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 font-extrabold text-emerald-700 tabular-nums">
                    Checked in {ci.checkedIn} / {ci.total}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Registrants List + Export CSV */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Registrants ({registrants.length})
          </h2>
          {registrants.length > 0 && (
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#c8102e] hover:underline"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          )}
        </div>

        {registrants.length === 0 ? (
          <EmptyState
            title="No registrations yet"
            description="People who book your slots will appear here."
          />
        ) : (
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white overflow-hidden">
            {registrants.map((r) => (
              <div
                key={r.booking_id}
                className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar src={r.avatar_url} name={r.name} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate font-bold text-slate-900">{r.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {r.seats} seat(s) • {r.status} ({r.checked_in_count}/{r.seats} in)
                    </p>
                  </div>
                </div>
                {r.can_message && (
                  <Link
                    href={`/profile/${r.user_id}`}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-slate-200 px-2.5 text-[11px] font-bold text-slate-700"
                  >
                    <MessageCircle className="h-3 w-3 text-[#c8102e]" />
                    Message
                  </Link>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function AdInsightsPage() {
  return (
    <AppShell>
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-2xl" />}>
        <InsightsContent />
      </Suspense>
    </AppShell>
  );
}
