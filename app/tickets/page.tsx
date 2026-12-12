"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Calendar, Download, MapPin, RefreshCw, Sun, Ticket, XCircle } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { AppShell } from "@/components/layout/AppShell";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { generateTicketIcs, getCancelEligibility } from "@/lib/ads";
import type { AdBooking, AdItem, AdSlot, AdTicket } from "@/lib/types";
import { formatINR, isSupabaseConfigured } from "@/lib/utils";

interface RichTicket extends AdTicket {
  booking?: AdBooking | null;
  slot?: AdSlot | null;
  ad?: Pick<
    AdItem,
    | "id"
    | "title"
    | "cover_url"
    | "city"
    | "venue"
    | "maps_url"
    | "cancellation_policy"
    | "price_per_seat"
    | "poster_name"
  > | null;
}

const CACHE_KEY = "fanzone_my_tickets_cache_v1";

export default function MyTicketsPage() {
  const { user, refreshProfile } = useApp();
  const { showToast } = useToast();

  const [tab, setTab] = useState<"upcoming" | "past">("upcoming");
  const [tickets, setTickets] = useState<RichTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selected, setSelected] = useState<RichTicket | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [nowMs, setNowMs] = useState(0);

  const loadTickets = useCallback(async () => {
    if (!user || !isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/me/tickets", { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        // Offline cache fallback
        const cached = window.localStorage.getItem(CACHE_KEY);
        if (cached) {
          setTickets(JSON.parse(cached));
          return;
        }
        setErrorMsg(json?.error || "Could not load tickets.");
        return;
      }
      const list = (json.tickets as RichTicket[]) || [];
      setTickets(list);
      try {
        window.localStorage.setItem(CACHE_KEY, JSON.stringify(list));
      } catch {
        // Ignore storage errors
      }
    } catch {
      const cached =
        typeof window !== "undefined" ? window.localStorage.getItem(CACHE_KEY) : null;
      if (cached) {
        setTickets(JSON.parse(cached));
      } else {
        setErrorMsg("Network error loading tickets.");
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const t = setTimeout(() => {
      setNowMs(Date.now());
      void loadTickets();
    }, 0);
    return () => clearTimeout(t);
  }, [loadTickets]);

  const filtered = useMemo(() => {
    return tickets.filter((t) => {
      const ended =
        nowMs > 0 && t.slot?.ends_at
          ? new Date(t.slot.ends_at).getTime() <= nowMs
          : false;
      const isPast = ended || t.status !== "valid";
      return tab === "upcoming" ? !isPast : isPast;
    });
  }, [nowMs, tab, tickets]);

  const handleCancelBooking = async (t: RichTicket) => {
    if (!t.booking?.id) return;
    setCancelling(true);
    try {
      const res = await fetch(`/api/bookings/${t.booking.id}/cancel`, {
        method: "POST",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        showToast(json?.error || "Could not cancel booking.", "error");
        return;
      }
      showToast(
        json.refunded_amount > 0
          ? `Cancelled & refunded ${formatINR(json.refunded_amount)} to your wallet!`
          : "Booking cancelled!",
        "success"
      );
      setSelected(null);
      await Promise.all([loadTickets(), refreshProfile()]);
    } finally {
      setCancelling(false);
    }
  };

  const downloadIcs = (t: RichTicket) => {
    if (!t.ad || !t.slot) return;
    const ics = generateTicketIcs({
      bookingId: t.booking_id,
      title: t.ad.title,
      description: `Hosted by ${t.ad.poster_name}`,
      location: `${t.ad.venue}, ${t.ad.city}`,
      startsAt: t.slot.starts_at,
      endsAt: t.slot.ends_at,
      ticketCodes: [t.ticket_code],
    });
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fanzone-ticket-${t.ticket_code}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-black uppercase tracking-tight text-slate-900">
              My Tickets
            </h1>
            <p className="text-xs text-slate-500">Show QR at venue gate check-in</p>
          </div>
          <Link
            href="/store"
            className="text-xs font-bold text-[#c8102e] hover:underline"
          >
            Browse Offers →
          </Link>
        </div>

        <div className="grid grid-cols-2 rounded-2xl border border-slate-200 bg-white p-1 shadow-xs">
          {(["upcoming", "past"] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setTab(item)}
              className={`min-h-[40px] rounded-xl text-xs font-extrabold capitalize transition ${
                tab === item ? "bg-[#c8102e] text-white" : "text-slate-600"
              }`}
            >
              {item}
            </button>
          ))}
        </div>

        {loading ? (
          <CardListSkeleton count={3} />
        ) : errorMsg ? (
          <EmptyState
            title="Could not load tickets"
            description={errorMsg}
            action={
              <button
                type="button"
                onClick={() => void loadTickets()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-[#c8102e] px-5 text-xs font-bold text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Ticket className="h-6 w-6" />}
            title={`No ${tab} tickets`}
            description="Book a free or paid session under Tickets & Offers to see QR tickets here."
          />
        ) : (
          <div className="space-y-3">
            {filtered.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelected(t)}
                className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-xs hover:border-[#c8102e]"
              >
                <div className="rounded-xl border border-slate-200 bg-white p-1.5 shrink-0">
                  <QRCodeSVG value={t.ticket_code} size={54} />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                        t.status === "valid"
                          ? "bg-emerald-50 text-emerald-700"
                          : t.status === "used"
                            ? "bg-slate-100 text-slate-600"
                            : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      {t.status}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {t.ticket_code}
                    </span>
                  </div>
                  <p className="truncate text-sm font-black text-slate-900">
                    {t.ad?.title || "Event Ticket"}
                  </p>
                  {t.slot && (
                    <p className="flex items-center gap-1 text-[11px] text-slate-600">
                      <Calendar className="h-3 w-3 text-[#c8102e]" />
                      {new Date(t.slot.starts_at).toLocaleString()}
                    </p>
                  )}
                  <p className="flex items-center gap-1 text-[11px] text-slate-500 truncate">
                    <MapPin className="h-3 w-3 shrink-0" />
                    {t.ad?.venue}, {t.ad?.city}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Full QR Ticket Bottom Sheet */}
      <BottomSheet
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Digital Entry Ticket"
      >
        {selected && (() => {
          const cancelCheck =
            selected.status === "valid" && selected.ad && selected.slot
              ? getCancelEligibility(selected.ad.cancellation_policy, selected.slot.starts_at)
              : { allowed: false, reason: "Ticket cannot be cancelled" };

          return (
            <div className="space-y-4 text-center pb-2">
              <div className="flex items-center justify-center gap-1.5 rounded-xl bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-amber-800">
                <Sun className="h-3.5 w-3.5 text-amber-600" />
                Tip: Turn up screen brightness before scanning
              </div>

              <div className="mx-auto inline-block rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <QRCodeSVG value={selected.ticket_code} size={200} />
                <p className="mt-2 font-mono text-xs font-black text-slate-900">
                  {selected.ticket_code}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-left text-xs space-y-1">
                <p className="font-black text-slate-900">{selected.ad?.title}</p>
                {selected.slot && (
                  <p className="text-slate-600">
                    {new Date(selected.slot.starts_at).toLocaleString()}
                  </p>
                )}
                <p className="text-slate-500">
                  {selected.ad?.venue}, {selected.ad?.city}
                </p>
                <p className="font-bold uppercase text-[11px] text-[#c8102e]">
                  Status: {selected.status}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => downloadIcs(selected)}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white text-xs font-bold text-slate-800"
                >
                  <Download className="h-4 w-4" />
                  Add to calendar
                </button>
                <Link
                  href={`/ads/${selected.ad_id}`}
                  className="flex min-h-[44px] items-center justify-center rounded-2xl bg-slate-900 text-xs font-extrabold text-white"
                >
                  Offer Details
                </Link>
              </div>

              {selected.status === "valid" && (
                <div className="space-y-1 pt-1">
                  <button
                    type="button"
                    disabled={!cancelCheck.allowed || cancelling}
                    onClick={() => void handleCancelBooking(selected)}
                    className="flex w-full min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700 disabled:opacity-50"
                  >
                    <XCircle className="h-4 w-4" />
                    {cancelling ? "Cancelling..." : "Cancel Booking"}
                  </button>
                  {!cancelCheck.allowed && cancelCheck.reason && (
                    <p className="text-[11px] text-slate-500">{cancelCheck.reason}</p>
                  )}
                </div>
              )}
            </div>
          );
        })()}
      </BottomSheet>
    </AppShell>
  );
}
