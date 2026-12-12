"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  MapPin,
  Minus,
  Phone,
  Plus,
  Share2,
  Settings,
  Ticket,
  Wallet,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { AppShell } from "@/components/layout/AppShell";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { RoleBadge } from "@/components/ui/RoleBadge";
import { Skeleton } from "@/components/ui/Skeleton";
import { TopUpSheet } from "@/components/wallet/TopUpSheet";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { formatCancellationPolicy, generateTicketIcs } from "@/lib/ads";
import { getSportConfig } from "@/lib/sports";
import type { AdItem, AdSlot } from "@/lib/types";
import { formatINR, isSupabaseConfigured } from "@/lib/utils";

function AdDetailContent() {
  const params = useParams<{ id: string }>();
  const adId = params?.id;
  const { refreshProfile } = useApp();
  const { showToast } = useToast();

  const [ad, setAd] = useState<AdItem | null>(null);
  const [myBookedBySlot, setMyBookedBySlot] = useState<Record<string, number>>({});
  const [isPoster, setIsPoster] = useState(false);
  const [walletBalance, setWalletBalance] = useState(0);
  const [payAtVenue, setPayAtVenue] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [imgIdx, setImgIdx] = useState(0);
  const [selectedSlotId, setSelectedSlotId] = useState<string>("");
  const [seats, setSeats] = useState(1);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [nowMs, setNowMs] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setNowMs(Date.now()), 0);
    return () => clearTimeout(t);
  }, []);

  const [confirmed, setConfirmed] = useState<{
    booking_id: string;
    amount: number;
    payment_status: string;
    tickets: Array<{ ticket_code: string; status: string }>;
    slot: AdSlot;
  } | null>(null);

  const loadAd = useCallback(async () => {
    if (!adId || !isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/ads/${adId}`, { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setErrorMsg(json?.error || "Could not load ad.");
        return;
      }
      const loadedAd = json.ad as AdItem;
      setAd(loadedAd);
      setMyBookedBySlot(json.myBookedSeatsBySlot || {});
      setIsPoster(Boolean(json.isPoster));
      setWalletBalance(Number(json.walletBalance ?? 0));
      setPayAtVenue(Boolean(json.payAtVenue));

      const firstOpen = (loadedAd.slots || []).find(
        (s) =>
          s.status === "open" &&
          new Date(s.starts_at).getTime() > Date.now() &&
          s.seats_total - s.seats_booked > 0
      );
      if (firstOpen) {
        setSelectedSlotId((prev) => prev || firstOpen.id);
      }
      setIdempotencyKey(`bk-${adId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
    } catch {
      setErrorMsg("Network error loading ad.");
    } finally {
      setLoading(false);
    }
  }, [adId]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadAd();
    }, 0);
    return () => clearTimeout(t);
  }, [loadAd]);

  const selectedSlot = useMemo(
    () => (ad?.slots || []).find((s) => s.id === selectedSlotId) || null,
    [ad?.slots, selectedSlotId]
  );

  const remainingForSlot = selectedSlot
    ? Math.max(0, selectedSlot.seats_total - selectedSlot.seats_booked)
    : 0;
  const alreadyBooked = selectedSlot ? myBookedBySlot[selectedSlot.id] || 0 : 0;
  const maxSelectableSeats = ad
    ? Math.max(0, Math.min(remainingForSlot, ad.per_person_limit - alreadyBooked))
    : 0;

  const totalCost = ad ? Number((Number(ad.price_per_seat || 0) * seats).toFixed(2)) : 0;
  const isPaid = totalCost > 0 && !payAtVenue;
  const shortfall = isPaid ? Math.max(0, Number((totalCost - walletBalance).toFixed(2))) : 0;

  const handleBook = async () => {
    if (!ad || !selectedSlot) return;
    setBookingBusy(true);
    try {
      const res = await fetch(`/api/ads/${ad.id}/book`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slot_id: selectedSlot.id,
          seats,
          idempotency_key: idempotencyKey,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        showToast(json?.error || "Booking failed", "error");
        return;
      }

      setConfirmed({
        booking_id: json.booking_id,
        amount: Number(json.amount ?? totalCost),
        payment_status: json.payment_status,
        tickets: json.tickets || [],
        slot: selectedSlot,
      });
      await refreshProfile();
      showToast("Booking confirmed! Your QR ticket is ready.", "success");
    } catch {
      showToast("Network error completing booking.", "error");
    } finally {
      setBookingBusy(false);
    }
  };

  const downloadIcs = () => {
    if (!ad || !confirmed) return;
    const ics = generateTicketIcs({
      bookingId: confirmed.booking_id,
      title: ad.title,
      description: ad.description,
      location: `${ad.venue}, ${ad.city}`,
      startsAt: confirmed.slot.starts_at,
      endsAt: confirmed.slot.ends_at,
      ticketCodes: confirmed.tickets.map((t) => t.ticket_code),
    });
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fanzone-ticket-${confirmed.booking_id.slice(0, 8)}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-56 w-full rounded-2xl" />
        <Skeleton className="h-44 w-full rounded-2xl" />
      </div>
    );
  }

  if (errorMsg || !ad) {
    return (
      <EmptyState
        title="Offer unavailable"
        description={errorMsg || "This listing could not be found."}
        action={
          <Link
            href="/store"
            className="inline-flex min-h-[44px] items-center rounded-2xl bg-[#c8102e] px-5 text-xs font-extrabold text-white"
          >
            Back to Tickets &amp; Products
          </Link>
        }
      />
    );
  }

  if (confirmed) {
    const primaryCode = confirmed.tickets[0]?.ticket_code || confirmed.booking_id;
    return (
      <div className="rounded-2xl border border-emerald-200 bg-white p-5 text-center space-y-4 shadow-xs">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 animate-bounce">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <div>
          <h1 className="text-xl font-black text-slate-900">Booking Confirmed!</h1>
          <p className="text-xs text-slate-500">
            Booking #{confirmed.booking_id.slice(0, 8).toUpperCase()} • {seats} seat(s)
          </p>
        </div>

        <div className="mx-auto inline-block rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <QRCodeSVG value={primaryCode} size={160} />
          <p className="mt-2 font-mono text-xs font-bold text-slate-800">{primaryCode}</p>
          {confirmed.tickets.length > 1 && (
            <p className="mt-1 text-[10px] text-slate-500">
              +{confirmed.tickets.length - 1} more ticket(s) in My Tickets
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-left text-xs space-y-1">
          <p className="font-black text-slate-900">{ad.title}</p>
          <p className="text-slate-600">
            {new Date(confirmed.slot.starts_at).toLocaleString()}
          </p>
          <p className="text-slate-500">
            {ad.venue}, {ad.city}
          </p>
          <p className="font-bold text-[#c8102e]">
            {confirmed.payment_status === "free"
              ? "Free Entry"
              : confirmed.payment_status === "pay_at_venue"
                ? `Pay at venue: ${formatINR(confirmed.amount)}`
                : `Paid via wallet: ${formatINR(confirmed.amount)}`}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={downloadIcs}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800"
          >
            <Download className="h-4 w-4" />
            Add to calendar
          </button>
          <Link
            href="/tickets"
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-[#c8102e] text-xs font-extrabold text-white"
          >
            <Ticket className="h-4 w-4" />
            View Tickets
          </Link>
        </div>
      </div>
    );
  }

  const images = ad.images?.length ? ad.images : ad.cover_url ? [ad.cover_url] : [];
  const isExpiredOrClosed =
    ad.status !== "approved" ||
    Boolean(nowMs > 0 && ad.ends_at && new Date(ad.ends_at).getTime() <= nowMs) ||
    Boolean(
      nowMs > 0 &&
        ad.registration_deadline &&
        new Date(ad.registration_deadline).getTime() <= nowMs
    );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Link
          href="/store"
          aria-label="Back"
          className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 shadow-xs"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(window.location.href).catch(() => null);
            showToast("Link copied!", "success");
          }}
          aria-label="Share"
          className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 shadow-xs"
        >
          <Share2 className="h-4 w-4" />
        </button>
      </div>

      {/* Cover Carousel */}
      {images.length > 0 && (
        <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
          <img src={images[imgIdx]} alt={ad.title} className="h-56 w-full object-cover" />
          {images.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Prev photo"
                onClick={() => setImgIdx((i) => (i - 1 + images.length) % images.length)}
                className="absolute left-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Next photo"
                onClick={() => setImgIdx((i) => (i + 1) % images.length)}
                className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      )}

      {/* Details Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-slate-600">
            {ad.category}
          </span>
          {ad.sport && (
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                getSportConfig(ad.sport).badgeClass
              }`}
            >
              {getSportConfig(ad.sport).label}
            </span>
          )}
        </div>

        <h1 className="text-xl font-black text-slate-900">{ad.title}</h1>

        <Link href={`/profile/${ad.poster_id}`} className="inline-flex items-center gap-2">
          <Avatar src={ad.poster?.avatar_url} name={ad.poster_name} size="xs" />
          <span className="text-xs font-bold text-slate-800">{ad.poster_name}</span>
          {ad.poster?.role && <RoleBadge role={ad.poster.role} />}
        </Link>

        <p className="text-xs leading-relaxed text-slate-600 whitespace-pre-line">
          {ad.description}
        </p>

        <div className="rounded-xl bg-slate-50 p-3 space-y-2 text-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="flex items-start gap-1.5 text-slate-700 font-semibold">
              <MapPin className="h-4 w-4 shrink-0 text-[#c8102e]" />
              {ad.venue}, {ad.city}
            </span>
            {ad.maps_url && (
              <a
                href={ad.maps_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#c8102e] shrink-0 hover:underline"
              >
                Open in Maps <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>

          {ad.kind === "offer" && (
            <p className="text-[11px] text-slate-500">
              Cancellation: {formatCancellationPolicy(ad.cancellation_policy)}
            </p>
          )}
        </div>

        {/* Contact Buttons */}
        {(ad.contact_phone || ad.contact_link) && (
          <div className="flex flex-wrap gap-2 pt-1">
            {ad.contact_phone && (
              <>
                <a
                  href={`tel:${ad.contact_phone}`}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-800"
                >
                  <Phone className="h-3.5 w-3.5 text-[#c8102e]" />
                  Call
                </a>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(ad.contact_phone || "");
                    showToast("Contact copied!", "success");
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-800"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy contact
                </button>
              </>
            )}
            {ad.contact_link && (
              <a
                href={ad.contact_link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white"
              >
                Visit / Contact <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        )}
      </div>

      {/* Poster View vs Booking Section */}
      {isPoster ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5 shadow-xs">
          <p className="text-xs font-bold text-slate-700">
            This is your listing (Status:{" "}
            <span className="uppercase text-[#c8102e]">{ad.status}</span>)
          </p>
          <Link
            href={`/ads/${ad.id}/insights`}
            className="flex w-full min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-[#c8102e] text-xs font-extrabold text-white"
          >
            <Settings className="h-4 w-4" />
            Manage Ad, Registrants &amp; Check-in
          </Link>
        </div>
      ) : ad.kind === "offer" ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4 shadow-xs">
          <h2 className="text-sm font-black text-slate-900">Select Slot &amp; Seats</h2>

          {isExpiredOrClosed ? (
            <div className="rounded-xl bg-slate-100 p-3 text-center text-xs font-bold text-slate-600">
              Registration closed or offer expired.
            </div>
          ) : (ad.slots || []).length === 0 ? (
            <div className="rounded-xl bg-slate-100 p-3 text-center text-xs font-bold text-slate-600">
              No available slots right now.
            </div>
          ) : (
            <>
              <div className="space-y-2">
                {(ad.slots || []).map((slot) => {
                  const left = Math.max(0, slot.seats_total - slot.seats_booked);
                  const past = nowMs > 0 && new Date(slot.starts_at).getTime() <= nowMs;
                  const disabled = slot.status !== "open" || left === 0 || past;
                  const active = selectedSlotId === slot.id;

                  return (
                    <button
                      key={slot.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        setSelectedSlotId(slot.id);
                        setSeats(1);
                      }}
                      className={`flex w-full items-center justify-between rounded-2xl border p-3 text-left transition ${
                        disabled
                          ? "border-slate-200 bg-slate-100 opacity-50 cursor-not-allowed"
                          : active
                            ? "border-[#c8102e] bg-red-50/50 ring-2 ring-[#c8102e]/20"
                            : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div>
                        <p className="text-xs font-black text-slate-900">
                          {new Date(slot.starts_at).toLocaleDateString("en-US", {
                            weekday: "short",
                            month: "short",
                            day: "numeric",
                          })}
                        </p>
                        <p className="text-[11px] text-slate-600">
                          {new Date(slot.starts_at).toLocaleTimeString("en-US", {
                            hour: "numeric",
                            minute: "2-digit",
                          })}{" "}
                          –{" "}
                          {new Date(slot.ends_at).toLocaleTimeString("en-US", {
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-black text-[#c8102e]">
                          {Number(ad.price_per_seat) === 0
                            ? "Free"
                            : formatINR(Number(ad.price_per_seat))}
                        </p>
                        <p className="text-[10px] font-bold text-slate-500">
                          {left === 0 ? "Sold out" : past ? "Started" : `${left} left`}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedSlot && maxSelectableSeats > 0 && (
                <>
                  <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-3.5 py-2.5">
                    <div>
                      <p className="text-xs font-bold text-slate-800">Number of seats</p>
                      <p className="text-[10px] text-slate-500">
                        Max {ad.per_person_limit} per person
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="Decrease seats"
                        onClick={() => setSeats((s) => Math.max(1, s - 1))}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-6 text-center text-sm font-black tabular-nums">
                        {seats}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase seats"
                        onClick={() =>
                          setSeats((s) => Math.min(maxSelectableSeats, s + 1))
                        }
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {isPaid && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-800">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                        Test mode: no real money is charged
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1 font-semibold">
                          <Wallet className="h-3.5 w-3.5 text-[#c8102e]" />
                          Wallet balance
                        </span>
                        <span className="font-black text-slate-900 tabular-nums">
                          {formatINR(walletBalance)}
                        </span>
                      </div>
                    </div>
                  )}

                  {shortfall > 0 ? (
                    <button
                      type="button"
                      onClick={() => setTopUpOpen(true)}
                      className="flex w-full min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#c8102e] text-sm font-extrabold text-white"
                    >
                      <Plus className="h-4 w-4" />
                      Add {formatINR(Math.max(10, Math.ceil(shortfall)))} and Pay
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={bookingBusy}
                      onClick={() => void handleBook()}
                      className="flex w-full min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#c8102e] text-sm font-extrabold text-white disabled:opacity-50"
                    >
                      {bookingBusy ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Confirming...
                        </>
                      ) : totalCost === 0 ? (
                        `Register Free (${seats} ${seats === 1 ? "seat" : "seats"})`
                      ) : payAtVenue ? (
                        `Register — Pay ${formatINR(totalCost)} at Venue`
                      ) : (
                        `Pay ${formatINR(totalCost)} and Register`
                      )}
                    </button>
                  )}
                </>
              )}
            </>
          )}
        </div>
      ) : null}

      <TopUpSheet
        open={topUpOpen}
        onClose={() => setTopUpOpen(false)}
        prefillAmount={Math.max(10, Math.ceil(shortfall))}
        currentBalance={walletBalance}
        onSuccess={async (newBalance) => {
          setWalletBalance(newBalance);
          setTopUpOpen(false);
          if (newBalance >= totalCost) {
            await handleBook();
          }
        }}
      />
    </div>
  );
}

export default function AdDetailPage() {
  return (
    <AppShell>
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-2xl" />}>
        <AdDetailContent />
      </Suspense>
    </AppShell>
  );
}
