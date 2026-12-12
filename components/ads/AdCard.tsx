"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Flag,
  MapPin,
  MoreHorizontal,
  Ticket,
} from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { RoleBadge } from "@/components/ui/RoleBadge";
import { useToast } from "@/components/ToastProvider";
import { AD_REPORT_REASONS } from "@/lib/ads";
import type { AdItem } from "@/lib/types";
import { formatINR } from "@/lib/utils";

function getSessionKey() {
  if (typeof window === "undefined") return "ssr";
  let key = window.sessionStorage.getItem("fanzone_ad_session");
  if (!key) {
    key = Math.random().toString(36).slice(2, 12);
    window.sessionStorage.setItem("fanzone_ad_session", key);
  }
  return key;
}

export function AdCard({
  ad,
  onHidden,
}: {
  ad: AdItem;
  onHidden?: (adId: string) => void;
}) {
  const { showToast } = useToast();
  const cardRef = useRef<HTMLElement>(null);
  const impressedRef = useRef(false);

  const images = ad.images?.length ? ad.images : ad.cover_url ? [ad.cover_url] : [];
  const [imgIdx, setImgIdx] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<string>(AD_REPORT_REASONS[0]);
  const [reporting, setReporting] = useState(false);
  const [nowMs, setNowMs] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setNowMs(Date.now()), 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const el = cardRef.current;
    if (!el || impressedRef.current) return;

    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.5 && !impressedRef.current) {
            impressedRef.current = true;
            fetch(`/api/ads/${ad.id}/event`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ kind: "impression", session_id: getSessionKey() }),
            }).catch(() => null);
            obs.disconnect();
          }
        }
      },
      { threshold: 0.5 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [ad.id]);

  const trackClick = () => {
    fetch(`/api/ads/${ad.id}/event`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "click", session_id: getSessionKey() }),
    }).catch(() => null);
  };

  const handleHide = async () => {
    setMenuOpen(false);
    await fetch(`/api/ads/${ad.id}/hide`, { method: "POST" }).catch(() => null);
    showToast("Ad hidden from your feed.", "info");
    onHidden?.(ad.id);
  };

  const handleReport = async () => {
    setReporting(true);
    try {
      const res = await fetch(`/api/ads/${ad.id}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reportReason }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        showToast(json?.error || "Could not submit report.", "error");
        return;
      }
      showToast("Ad reported to organizers.", "info");
      setReportOpen(false);
      onHidden?.(ad.id);
    } finally {
      setReporting(false);
    }
  };

  const futureSlots = (ad.slots || []).filter(
    (s) =>
      s.status === "open" &&
      (nowMs === 0 || new Date(s.ends_at).getTime() > nowMs)
  );
  const nextSlot = futureSlots[0];
  const seatsLeft = futureSlots.reduce(
    (sum, s) => sum + Math.max(0, s.seats_total - s.seats_booked),
    0
  );

  const summaryLine =
    ad.kind === "offer" && nextSlot
      ? `${new Date(nextSlot.starts_at).toLocaleDateString("en-US", {
          weekday: "short",
          day: "numeric",
          month: "short",
        })} • ${new Date(nextSlot.starts_at).toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
        })} • ${
          Number(ad.price_per_seat) === 0 ? "Free" : formatINR(Number(ad.price_per_seat))
        } • ${seatsLeft} seats left`
      : `${ad.category} • ${ad.city}`;

  return (
    <article
      ref={cardRef}
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-slate-300"
    >
      {/* Header Row */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-slate-600">
              Ad
            </span>
            {ad.is_featured && (
              <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                Featured
              </span>
            )}
            <span className="text-[11px] font-medium text-slate-400">
              Sponsored by community
            </span>
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
            <Link
              href={`/profile/${ad.poster_id}`}
              className="text-xs font-bold text-slate-800 hover:underline truncate"
            >
              Posted by {ad.poster_name}
            </Link>
            {ad.poster?.role && <RoleBadge role={ad.poster.role} />}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Ad options"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </div>

      {/* Image Carousel */}
      {images.length > 0 && (
        <div className="relative mt-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
          <img
            src={images[imgIdx]}
            alt={ad.title}
            className="h-52 w-full object-cover"
            loading="lazy"
          />
          {images.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous image"
                onClick={() => setImgIdx((i) => (i - 1 + images.length) % images.length)}
                className="absolute left-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Next image"
                onClick={() => setImgIdx((i) => (i + 1) % images.length)}
                className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </>
          )}
          <span
            className={`absolute left-2.5 top-2.5 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold shadow-xs ${
              ad.kind === "offer" && Number(ad.price_per_seat) === 0
                ? "bg-emerald-600 text-white"
                : ad.kind === "offer"
                  ? "bg-[#c8102e] text-white"
                  : "bg-slate-900/85 text-white"
            }`}
          >
            {ad.kind === "offer"
              ? Number(ad.price_per_seat) === 0
                ? "FREE OFFER"
                : formatINR(Number(ad.price_per_seat))
              : ad.category}
          </span>
        </div>
      )}

      {/* Content + CTA */}
      <div className="mt-3 space-y-2">
        <h3 className="text-sm font-black text-slate-900 leading-snug">{ad.title}</h3>
        <p className="text-xs font-semibold text-slate-600">{summaryLine}</p>
        <p className="flex items-center gap-1 text-[11px] text-slate-500">
          <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
          <span className="truncate">
            {ad.venue}, {ad.city}
          </span>
        </p>

        <Link
          href={`/ads/${ad.id}`}
          onClick={trackClick}
          className="mt-2 flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#c8102e] px-4 text-xs font-extrabold text-white hover:bg-[#a50d26]"
        >
          {ad.kind === "offer" && <Ticket className="h-4 w-4" />}
          <span>{ad.kind === "offer" ? "Register / View details" : "Learn more"}</span>
        </Link>
      </div>

      {/* Menu Sheet */}
      <BottomSheet open={menuOpen} onClose={() => setMenuOpen(false)} title="Ad Options">
        <div className="space-y-2 pb-1">
          <button
            type="button"
            onClick={() => void handleHide()}
            className="flex w-full min-h-[48px] items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-800"
          >
            <EyeOff className="h-4 w-4 text-slate-500" />
            Hide this ad
          </button>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setReportOpen(true);
            }}
            className="flex w-full min-h-[48px] items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 text-sm font-bold text-rose-700"
          >
            <Flag className="h-4 w-4" />
            Report ad
          </button>
        </div>
      </BottomSheet>

      {/* Report Sheet */}
      <BottomSheet open={reportOpen} onClose={() => setReportOpen(false)} title="Report Ad">
        <div className="space-y-3 pb-1">
          <div className="space-y-1.5">
            {AD_REPORT_REASONS.map((reason) => (
              <label
                key={reason}
                className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-3.5 text-xs font-bold text-slate-800"
              >
                <input
                  type="radio"
                  name={`report-${ad.id}`}
                  checked={reportReason === reason}
                  onChange={() => setReportReason(reason)}
                  className="accent-[#c8102e]"
                />
                <span>{reason}</span>
              </label>
            ))}
          </div>
          <button
            type="button"
            disabled={reporting}
            onClick={() => void handleReport()}
            className="w-full min-h-[46px] rounded-2xl bg-[#c8102e] text-xs font-extrabold text-white"
          >
            {reporting ? "Submitting..." : "Submit Report"}
          </button>
        </div>
      </BottomSheet>
    </article>
  );
}
