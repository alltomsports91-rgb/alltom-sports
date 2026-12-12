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
import type { Match } from "@/lib/types";
import { isAdminRole, isSupabaseConfigured } from "@/lib/utils";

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
  const isAdmin = isAdminRole(profile?.role);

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
      if (isAdmin) {
        void loadData();
      } else {
        setLoading(false);
      }
    }, 0);
    return () => clearTimeout(t);
  }, [isAdmin, loadData]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin) return;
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
      const randomToken =
        "FZ-" + Math.random().toString(36).substring(2, 8).toUpperCase();
      const { data, error } = await supabase
        .from("qr_codes")
        .insert({
          token: randomToken,
          points: ptsNum,
          match_id: matchId || null,
          expires_at: new Date(expiresAt).toISOString(),
          max_uses: maxNum,
          created_by: user.id,
        })
        .select("*, qr_scans(count)")
        .single();

      if (error) {
        showToast(error.message, "error");
        return;
      }

      const created = data as QrCodeRow;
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

  if (!authLoading && !isAdmin) {
    return (
      <AppShell>
        <EmptyState
          icon={<ShieldAlert className="h-6 w-6 text-orange-400" />}
          title="Admin Access Only"
          description="Only coaches and club organizers can generate event QR codes."
        />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-white">
            Admin QR Generator
          </h1>
          <p className="text-xs text-slate-400">
            Create scannable check-in QR codes for matches and fan events.
          </p>
        </div>

        {/* Active QR Preview */}
        {activeQr && (
          <div className="rounded-3xl border border-emerald-500/30 bg-[#101726] p-5 text-center">
            <div
              ref={canvasWrapRef}
              className="mx-auto inline-block rounded-2xl bg-white p-4 shadow-lg"
            >
              <QRCodeCanvas value={activeQr.token} size={200} includeMargin />
            </div>
            <p className="mt-3 font-mono text-lg font-black tracking-wider text-emerald-300">
              {activeQr.token}
            </p>
            <p className="text-xs text-slate-400">
              +{activeQr.points} pts • Max {activeQr.max_uses} scans • Expires{" "}
              {new Date(activeQr.expires_at).toLocaleDateString()}
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleDownloadPng}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-emerald-500 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
              >
                <Download className="h-4 w-4" />
                Download PNG
              </button>
              <button
                type="button"
                onClick={() => handleCopyToken(activeQr.token)}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-slate-700 bg-slate-800 text-xs font-bold text-white hover:bg-slate-700"
              >
                <Copy className="h-4 w-4" />
                Copy Token
              </button>
            </div>
          </div>
        )}

        {/* Create Form */}
        <form
          onSubmit={handleGenerate}
          className="rounded-3xl border border-slate-800 bg-[#101726] p-4 space-y-3.5"
        >
          <h2 className="text-sm font-bold text-white">Generate New QR</h2>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="qr-points"
                className="mb-1 block text-xs font-semibold text-slate-300"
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
                className="w-full min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-3 text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="qr-max-uses"
                className="mb-1 block text-xs font-semibold text-slate-300"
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
                className="w-full min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-3 text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="qr-match"
              className="mb-1 block text-xs font-semibold text-slate-300"
            >
              Linked Match (optional)
            </label>
            <select
              id="qr-match"
              value={matchId}
              onChange={(e) => setMatchId(e.target.value)}
              className="w-full min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-3 text-sm text-white focus:border-emerald-400 focus:outline-none"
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
              className="mb-1 block text-xs font-semibold text-slate-300"
            >
              Expiry Date & Time
            </label>
            <input
              id="qr-expiry"
              type="datetime-local"
              required
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="w-full min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-3 text-sm text-white focus:border-emerald-400 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={creating}
            className="w-full min-h-[48px] rounded-2xl bg-orange-500 text-sm font-extrabold text-slate-950 hover:bg-orange-400 disabled:opacity-50"
          >
            {creating ? "Generating..." : "Generate QR Code"}
          </button>
        </form>

        {/* Previously Generated QR Codes */}
        <section className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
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
                        ? "border-emerald-400/50 bg-emerald-950/20"
                        : "border-slate-800 bg-[#101726] hover:bg-slate-800/50"
                    }`}
                  >
                    <div>
                      <p className="font-mono text-sm font-bold text-white">
                        {qr.token}
                      </p>
                      <p className="text-xs text-slate-400">
                        +{qr.points} pts • {scans}/{qr.max_uses} scans
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        expired
                          ? "bg-rose-500/15 text-rose-300"
                          : scans >= qr.max_uses
                          ? "bg-amber-500/15 text-amber-300"
                          : "bg-emerald-500/15 text-emerald-300"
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
