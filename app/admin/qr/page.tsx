"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { Copy, Download, QrCode, ShieldAlert } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { EmptyState } from "@/components/ui/EmptyState";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import { canGenerateQR } from "@/lib/permissions";
import type { Match } from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/utils";

interface QrCodeRow {
  id: string;
  token: string;
  points: number;
  match_id: string | null;
  expires_at: string;
  max_uses: number;
  created_at: string;
  qr_scans?: { count: number }[];
}

export default function AdminQrPage() {
  const { user, profile, loading: authLoading } = useApp();
  const { showToast } = useToast();
  const supabase = createClient();

  const [points, setPoints] = useState("50");
  const [matchId, setMatchId] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [nowMs, setNowMs] = useState(0);
  const [maxUses, setMaxUses] = useState("100");
  const [matches, setMatches] = useState<Match[]>([]);
  const [qrList, setQrList] = useState<QrCodeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [activeQr, setActiveQr] = useState<QrCodeRow | null>(null);

  const canvasWrapRef = useRef<HTMLDivElement>(null);
  const canGenerate = canGenerateQR(profile?.role);

  const loadData = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [{ data: matchData }, { data: qrData }] = await Promise.all([
        supabase
          .from("matches")
          .select("*, home_team:teams!matches_home_team_id_fkey(*), away_team:teams!matches_away_team_id_fkey(*)")
          .order("starts_at", { ascending: true }),
        supabase
          .from("qr_codes")
          .select("*, qr_scans(count)")
          .order("created_at", { ascending: false }),
      ]);
      setMatches((matchData as Match[]) || []);
      const rows = (qrData as QrCodeRow[]) || [];
      setQrList(rows);
      setNowMs(Date.now());
      if (rows.length > 0 && !activeQr) {
        setActiveQr(rows[0]);
      }
    } finally {
      setLoading(false);
    }
  }, [activeQr, supabase]);

  useEffect(() => {
    const t = setTimeout(() => {
      setExpiresAt(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16));
      if (canGenerate) {
        void loadData();
      } else {
        setLoading(false);
      }
    }, 0);
    return () => clearTimeout(t);
  }, [canGenerate, loadData]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canGenerate) return;
    const ptsNum = parseInt(points, 10);
    const maxNum = parseInt(maxUses, 10);
    if (!ptsNum || ptsNum <= 0) {
      showToast("Enter a valid positive points amount.", "error");
      return;
    }
    if (!maxNum || maxNum <= 0) {
      showToast("Enter a valid max uses number.", "error");
      return;
    }

    setCreating(true);
    try {
      const res = await fetch("/api/admin/qr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          points: ptsNum,
          match_id: matchId || null,
          expires_at: new Date(expiresAt).toISOString(),
          max_uses: maxNum,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        showToast(json.error || "Could not generate QR", "error");
        return;
      }

      const created = json.qr as QrCodeRow;
      setActiveQr(created);
      setQrList((prev) => [created, ...prev]);
      showToast(`Generated QR ${created.token} (+${created.points} pts)!`, "success");
    } finally {
      setCreating(false);
    }
  };

  const handleDownloadPng = () => {
    const canvas = canvasWrapRef.current?.querySelector("canvas");
    if (!canvas || !activeQr) return;
    const url = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = url;
    link.download = `fanzone-qr-${activeQr.token}.png`;
    link.click();
    showToast("Downloaded QR PNG!", "success");
  };

  const handleCopyToken = async (token: string) => {
    await navigator.clipboard.writeText(token);
    showToast(`Copied token ${token}`, "success");
  };

  if (!authLoading && !canGenerate) {
    return (
      <AppShell>
        <EmptyState
          icon={<ShieldAlert className="h-6 w-6 text-[#c8102e]" />}
          title="Organizer Access Only"
          description="Only organizers can generate event QR codes."
        />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-black uppercase tracking-tight text-slate-900">
            Generate Event QR
          </h1>
          <p className="text-xs text-slate-500">
            Create scannable check-in QR codes for matches and fan events.
          </p>
        </div>

        {activeQr && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-xs">
            <div
              ref={canvasWrapRef}
              className="mx-auto inline-block rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <QRCodeCanvas value={activeQr.token} size={200} includeMargin />
            </div>
            <p className="mt-3 font-mono text-lg font-black tracking-wider text-[#c8102e]">
              {activeQr.token}
            </p>
            <p className="text-xs text-slate-500">
              +{activeQr.points} pts • Max {activeQr.max_uses} scans • Expires{" "}
              {new Date(activeQr.expires_at).toLocaleDateString()}
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleDownloadPng}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-[#c8102e] text-xs font-extrabold text-white hover:bg-[#a50d26]"
              >
                <Download className="h-4 w-4" />
                Download PNG
              </button>
              <button
                type="button"
                onClick={() => handleCopyToken(activeQr.token)}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 text-xs font-bold text-slate-800 hover:bg-slate-200"
              >
                <Copy className="h-4 w-4" />
                Copy Token
              </button>
            </div>
          </div>
        )}

        <form
          onSubmit={handleGenerate}
          className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3.5 shadow-xs"
        >
          <h2 className="text-sm font-bold text-slate-900">Generate New QR</h2>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="qr-points"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Points Value
              </label>
              <input
                id="qr-points"
                type="number"
                min={1}
                required
                value={points}
                onChange={(e) => setPoints(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="qr-max-uses"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Max Uses
              </label>
              <input
                id="qr-max-uses"
                type="number"
                min={1}
                required
                value={maxUses}
                onChange={(e) => setMaxUses(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="qr-match"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Linked Match (optional)
            </label>
            <select
              id="qr-match"
              value={matchId}
              onChange={(e) => setMatchId(e.target.value)}
              className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
            >
              <option value="">General Event / No Match</option>
              {matches.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.home_team?.name || "Home"} vs {m.away_team?.name || "Away"} (
                  {new Date(m.starts_at).toLocaleDateString()})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="qr-expiry"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Expiry Date & Time
            </label>
            <input
              id="qr-expiry"
              type="datetime-local"
              required
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={creating}
            className="w-full min-h-[48px] rounded-2xl bg-[#c8102e] text-sm font-extrabold text-white hover:bg-[#a50d26] disabled:opacity-50"
          >
            {creating ? "Generating..." : "Generate QR Code"}
          </button>
        </form>

        <section className="space-y-2.5">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Generated QR Codes
          </h2>
          {loading ? (
            <CardListSkeleton count={3} />
          ) : qrList.length === 0 ? (
            <EmptyState
              icon={<QrCode className="h-6 w-6" />}
              title="No QR codes yet"
              description="Generate your first matchday QR code above."
            />
          ) : (
            <div className="space-y-2">
              {qrList.map((qr) => {
                const scans = qr.qr_scans?.[0]?.count ?? 0;
                const expired = nowMs > 0 && new Date(qr.expires_at).getTime() <= nowMs;
                return (
                  <button
                    key={qr.id}
                    type="button"
                    onClick={() => setActiveQr(qr)}
                    className={`flex w-full items-center justify-between rounded-2xl border p-3.5 text-left transition ${
                      activeQr?.id === qr.id
                        ? "border-[#c8102e] bg-red-50/70"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <div>
                      <p className="font-mono text-sm font-bold text-slate-900">
                        {qr.token}
                      </p>
                      <p className="text-xs text-slate-500">
                        +{qr.points} pts • {scans}/{qr.max_uses} scans
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        expired
                          ? "bg-rose-100 text-rose-700"
                          : scans >= qr.max_uses
                          ? "bg-amber-100 text-amber-700"
                          : "bg-emerald-100 text-emerald-700"
                      }`}
                    >
                      {expired ? "Expired" : scans >= qr.max_uses ? "Maxed" : "Active"}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
