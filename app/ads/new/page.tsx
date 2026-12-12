"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Camera,
  CheckCircle2,
  Info,
  Loader2,
  MapPin,
  Plus,
  ShieldCheck,
  Ticket,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Skeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import { uploadMediaWithFallback } from "@/lib/upload";
import { AD_CATEGORIES, AD_DURATIONS } from "@/lib/ads";
import { ALL_SPORTS } from "@/lib/sports";
import type { AdCancellationPolicy, AdItem, AdKind } from "@/lib/types";
import { formatINR } from "@/lib/utils";

interface SlotDraft {
  id?: string;
  date: string;
  startTime: string;
  endTime: string;
  seatsTotal: string;
}

const DRAFT_STORAGE_KEY = "fanzone_ad_wizard_draft_v1";

function PostAdWizardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams?.get("edit");
  const duplicateId = searchParams?.get("duplicate");

  const { user, profile } = useApp();
  const { showToast } = useToast();
  const supabase = createClient();

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [loadingInit, setLoadingInit] = useState(Boolean(editId || duplicateId));

  const [kind, setKind] = useState<AdKind>("offer");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<string>(AD_CATEGORIES[0]);
  const [description, setDescription] = useState("");
  const [sport, setSport] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);

  const [posterName, setPosterName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactLink, setContactLink] = useState("");
  const [city, setCity] = useState("");
  const [venue, setVenue] = useState("");
  const [mapsUrl, setMapsUrl] = useState("");

  const [slots, setSlots] = useState<SlotDraft[]>([
    { date: "", startTime: "13:00", endTime: "15:00", seatsTotal: "20" },
  ]);
  const [pricePerSeat, setPricePerSeat] = useState("0");
  const [perPersonLimit, setPerPersonLimit] = useState("4");
  const [cancellationPolicy, setCancellationPolicy] =
    useState<AdCancellationPolicy>("24h");
  const [registrationDeadline, setRegistrationDeadline] = useState("");

  const [durationDays, setDurationDays] = useState<7 | 14 | 30>(14);
  const [confirmedRules, setConfirmedRules] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);

  // Set default poster name & tomorrow default slot date
  useEffect(() => {
    const t = setTimeout(() => {
      if (!posterName && profile?.name) {
        setPosterName(profile.name);
      }
      setSlots((prev) =>
        prev.map((s) => {
          if (s.date) return s;
          const d = new Date(Date.now() + 86400_000 * 2);
          return { ...s, date: d.toISOString().slice(0, 10) };
        })
      );
    }, 0);
    return () => clearTimeout(t);
  }, [posterName, profile?.name]);

  // Load existing ad if editing/duplicating, or restore localStorage draft
  useEffect(() => {
    const targetId = editId || duplicateId;
    if (!targetId) {
      try {
        const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
        if (raw) {
          const d = JSON.parse(raw);
          const t = setTimeout(() => {
            if (d.kind) setKind(d.kind);
            if (d.title) setTitle(d.title);
            if (d.category) setCategory(d.category);
            if (d.description) setDescription(d.description);
            if (d.sport) setSport(d.sport);
            if (Array.isArray(d.images)) setImages(d.images);
            if (d.city) setCity(d.city);
            if (d.venue) setVenue(d.venue);
            if (d.pricePerSeat !== undefined) setPricePerSeat(String(d.pricePerSeat));
          }, 0);
          return () => clearTimeout(t);
        }
      } catch {
        // Ignore corrupt draft
      }
      return;
    }

    let active = true;
    fetch(`/api/ads/${targetId}`)
      .then((r) => r.json())
      .then((json) => {
        if (!active || !json?.ok || !json.ad) return;
        const ad = json.ad as AdItem;
        setKind(ad.kind);
        setTitle(duplicateId ? `${ad.title} (Copy)` : ad.title);
        setCategory(ad.category);
        setDescription(ad.description);
        setSport(ad.sport || "");
        setImages(ad.images || (ad.cover_url ? [ad.cover_url] : []));
        setPosterName(ad.poster_name || "");
        setContactPhone(ad.contact_phone || "");
        setContactLink(ad.contact_link || "");
        setCity(ad.city || "");
        setVenue(ad.venue || "");
        setMapsUrl(ad.maps_url || "");
        setPricePerSeat(String(ad.price_per_seat ?? 0));
        setPerPersonLimit(String(ad.per_person_limit ?? 4));
        setCancellationPolicy(ad.cancellation_policy || "24h");
        setDurationDays(
          ad.duration_days === 7 || ad.duration_days === 30 ? ad.duration_days : 14
        );
        if (ad.slots && ad.slots.length > 0 && !duplicateId) {
          setSlots(
            ad.slots.map((s) => ({
              id: s.id,
              date: new Date(s.starts_at).toISOString().slice(0, 10),
              startTime: new Date(s.starts_at).toTimeString().slice(0, 5),
              endTime: new Date(s.ends_at).toTimeString().slice(0, 5),
              seatsTotal: String(s.seats_total),
            }))
          );
        }
        setStep(2);
      })
      .finally(() => {
        if (active) setLoadingInit(false);
      });
    return () => {
      active = false;
    };
  }, [duplicateId, editId]);

  // Autosave draft locally on changes
  useEffect(() => {
    if (editId || duplicateId) return;
    const t = setTimeout(() => {
      try {
        window.localStorage.setItem(
          DRAFT_STORAGE_KEY,
          JSON.stringify({
            kind,
            title,
            category,
            description,
            sport,
            images,
            city,
            venue,
            pricePerSeat,
          })
        );
      } catch {
        // Ignore quota errors
      }
    }, 300);
    return () => clearTimeout(t);
  }, [category, city, description, duplicateId, editId, images, kind, pricePerSeat, sport, title, venue]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length || !user) return;
    if (images.length + files.length > 5) {
      showToast("Maximum 5 photos per ad.", "error");
      return;
    }

    setUploadingPhotos(true);
    try {
      const uploaded: string[] = [];
      for (const file of files) {
        if (file.size > 5 * 1024 * 1024) {
          showToast(`${file.name} exceeds 5 MB limit.`, "error");
          continue;
        }
        const ext = file.name.split(".").pop() || "jpg";
        const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
        const { url, error: upErr } = await uploadMediaWithFallback(supabase, {
          bucket: "ads",
          path,
          file,
        });
        if (upErr || !url) {
          showToast(`Upload failed: ${upErr || "Unknown error"}`, "error");
          continue;
        }
        uploaded.push(url);
      }
      if (uploaded.length > 0) {
        setImages((prev) => [...prev, ...uploaded].slice(0, 5));
      }
    } finally {
      setUploadingPhotos(false);
    }
  };

  const builtSlots = useMemo(
    () =>
      slots.map((s) => {
        const startsIso =
          s.date && s.startTime
            ? new Date(`${s.date}T${s.startTime}:00`).toISOString()
            : "";
        const endsIso =
          s.date && s.endTime
            ? new Date(`${s.date}T${s.endTime}:00`).toISOString()
            : "";
        return {
          ...(s.id ? { id: s.id } : {}),
          starts_at: startsIso,
          ends_at: endsIso,
          seats_total: Math.max(1, Math.min(500, Math.round(Number(s.seatsTotal || 20)))),
        };
      }),
    [slots]
  );

  const validateStep = (s: number): string | null => {
    if (s === 2) {
      if (!title.trim() || title.trim().length > 80) {
        return "Title is required (max 80 characters).";
      }
      if (!description.trim() || description.trim().length > 1000) {
        return "Description is required (max 1000 characters).";
      }
      if (!city.trim() || !venue.trim()) {
        return "City and venue address are required.";
      }
      if (images.length === 0) {
        return "Please upload at least 1 photo (up to 5).";
      }
    }
    if (s === 3 && kind === "offer") {
      const p = Number(pricePerSeat || 0);
      if (!Number.isFinite(p) || p < 0 || p > 10000) {
        return "Price per seat must be between ₹0 and ₹10,000.";
      }
      if (slots.length === 0) return "Add at least one time slot.";
      const nowMs = Date.now();
      for (const slot of builtSlots) {
        if (!slot.starts_at || !slot.ends_at) return "Complete date, start, and end times.";
        if (new Date(slot.starts_at).getTime() <= nowMs) {
          return "All slots must be scheduled in the future.";
        }
        if (new Date(slot.ends_at).getTime() <= new Date(slot.starts_at).getTime()) {
          return "Slot end time must be after start time.";
        }
      }
    }
    return null;
  };

  const goNext = () => {
    const err = validateStep(step);
    if (err) {
      setInlineError(err);
      return;
    }
    setInlineError(null);
    if (step === 2 && kind === "info") setStep(4);
    else if (step < 5) setStep((step + 1) as 1 | 2 | 3 | 4 | 5);
  };

  const goBack = () => {
    setInlineError(null);
    if (step === 4 && kind === "info") setStep(2);
    else if (step > 1) setStep((step - 1) as 1 | 2 | 3 | 4 | 5);
  };

  const handleSubmit = async (asDraft = false) => {
    setInlineError(null);
    if (!asDraft) {
      const e2 = validateStep(2);
      const e3 = kind === "offer" ? validateStep(3) : null;
      if (e2 || e3) {
        setInlineError(e2 || e3);
        return;
      }
      if (!confirmedRules) {
        setInlineError("Please confirm the FanZone guidelines checkbox.");
        return;
      }
    }

    setSubmitting(true);
    try {
      const payload = {
        draft: asDraft,
        resubmit: Boolean(editId && !asDraft),
        kind,
        title: title.trim(),
        category,
        description: description.trim(),
        sport: sport || null,
        images,
        poster_name: posterName.trim() || profile?.name || "Member",
        contact_phone: contactPhone.trim() || null,
        contact_link: contactLink.trim() || null,
        city: city.trim(),
        venue: venue.trim(),
        maps_url: mapsUrl.trim() || null,
        price_per_seat: kind === "info" ? 0 : Number(pricePerSeat || 0),
        per_person_limit: Number(perPersonLimit || 4),
        cancellation_policy: cancellationPolicy,
        registration_deadline: registrationDeadline
          ? new Date(registrationDeadline).toISOString()
          : null,
        duration_days: durationDays,
        slots: kind === "offer" ? builtSlots : [],
      };

      const res = await fetch(editId ? `/api/ads/${editId}` : "/api/ads", {
        method: editId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setInlineError(json?.error || "Could not submit ad.");
        return;
      }

      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      showToast(
        asDraft
          ? "Saved as draft!"
          : json.ad?.status === "approved"
            ? "Ad approved & published live!"
            : "Submitted for organizer review!",
        "success"
      );
      const targetTab = asDraft
        ? "drafts"
        : json.ad?.status === "approved"
          ? "live"
          : "pending";
      router.push(`/ads/mine?tab=${targetTab}`);
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingInit) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Link
          href="/ads/mine"
          aria-label="Back to My Ads"
          className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 shadow-xs"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <h1 className="text-xl font-black uppercase tracking-tight text-slate-900">
            {editId ? "Edit Ad" : "Post an Ad"}
          </h1>
          <p className="text-xs text-slate-500">Step {step} of 5</p>
        </div>
      </div>

      {/* Organizer Review Notice */}
      <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
        <Info className="h-4 w-4 shrink-0 text-amber-600" />
        <span className="font-semibold">
          Ads are reviewed by an organizer before going live.
        </span>
      </div>

      {/* Progress Bar */}
      <div className="grid grid-cols-5 gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <div
            key={n}
            className={`h-1.5 rounded-full transition ${
              n <= step ? "bg-[#c8102e]" : "bg-slate-200"
            }`}
          />
        ))}
      </div>

      {/* Step 1: Ad Kind */}
      {step === 1 && (
        <div className="space-y-3">
          <h2 className="text-sm font-extrabold text-slate-900">Choose Ad Type</h2>
          <button
            type="button"
            onClick={() => setKind("offer")}
            className={`flex w-full items-start gap-3.5 rounded-2xl border p-4 text-left transition ${
              kind === "offer"
                ? "border-[#c8102e] bg-red-50/50 ring-2 ring-[#c8102e]/20"
                : "border-slate-200 bg-white"
            }`}
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#c8102e] text-white">
              <Ticket className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-black text-slate-900">Bookable Offer</p>
              <p className="mt-0.5 text-xs text-slate-600">
                Slots, limited seats, free or paid registration with QR check-in tickets.
                Great for open gyms, camps &amp; coaching clinics.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setKind("info")}
            className={`flex w-full items-start gap-3.5 rounded-2xl border p-4 text-left transition ${
              kind === "info"
                ? "border-[#c8102e] bg-red-50/50 ring-2 ring-[#c8102e]/20"
                : "border-slate-200 bg-white"
            }`}
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Info className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-black text-slate-900">Info Ad</p>
              <p className="mt-0.5 text-xs text-slate-600">
                No booking slots — promote an academy, clinic, gear shop, or community
                announcement with contact/visit actions.
              </p>
            </div>
          </button>
        </div>
      )}

      {/* Step 2: Basics */}
      {step === 2 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3.5 shadow-xs">
          <div>
            <label htmlFor="ad-title" className="mb-1 block text-xs font-bold text-slate-700">
              Title * ({title.length}/80)
            </label>
            <input
              id="ad-title"
              type="text"
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Sunday Open Gym — Free Community Session"
              className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ad-cat" className="mb-1 block text-xs font-bold text-slate-700">
                Category *
              </label>
              <select
                id="ad-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
              >
                {AD_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ad-sport" className="mb-1 block text-xs font-bold text-slate-700">
                Sport (Optional)
              </label>
              <select
                id="ad-sport"
                value={sport}
                onChange={(e) => setSport(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
              >
                <option value="">Any Sport</option>
                {ALL_SPORTS.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="ad-desc" className="mb-1 block text-xs font-bold text-slate-700">
              Description * ({description.length}/1000)
            </label>
            <textarea
              id="ad-desc"
              rows={3}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What's included, equipment needed, age group, etc."
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
            />
          </div>

          <div>
            <p className="mb-1.5 text-xs font-bold text-slate-700">
              Photos * (1–5 images, max 5 MB each)
            </p>
            <div className="flex flex-wrap gap-2">
              {images.map((img, i) => (
                <div key={img} className="relative h-18 w-18 overflow-hidden rounded-xl border border-slate-200">
                  <img src={img} alt="Ad upload" className="h-full w-full object-cover" />
                  <button
                    type="button"
                    aria-label="Remove photo"
                    onClick={() => setImages((prev) => prev.filter((_, idx) => idx !== i))}
                    className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-[10px] font-bold text-white"
                  >
                    ×
                  </button>
                </div>
              ))}
              {images.length < 5 && (
                <label className="flex h-18 w-18 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-[10px] font-bold text-slate-500 hover:border-[#c8102e] hover:text-[#c8102e]">
                  {uploadingPhotos ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Camera className="h-4 w-4" />
                  )}
                  <span>Add</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={uploadingPhotos}
                    onChange={handlePhotoUpload}
                    className="sr-only"
                  />
                </label>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ad-poster" className="mb-1 block text-xs font-bold text-slate-700">
                Poster / Business Name
              </label>
              <input
                id="ad-poster"
                type="text"
                value={posterName}
                onChange={(e) => setPosterName(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="ad-phone" className="mb-1 block text-xs font-bold text-slate-700">
                Phone (Optional)
              </label>
              <input
                id="ad-phone"
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ad-city" className="mb-1 block text-xs font-bold text-slate-700">
                City *
              </label>
              <input
                id="ad-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Bengaluru"
                className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="ad-venue" className="mb-1 block text-xs font-bold text-slate-700">
                Venue Address *
              </label>
              <input
                id="ad-venue"
                type="text"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="Apex Arena Gate 2"
                className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ad-link" className="mb-1 block text-xs font-bold text-slate-700">
                WhatsApp / Website Link
              </label>
              <input
                id="ad-link"
                type="url"
                value={contactLink}
                onChange={(e) => setContactLink(e.target.value)}
                placeholder="https://wa.me/..."
                className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-[#c8102e] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="ad-maps" className="mb-1 block text-xs font-bold text-slate-700">
                Google Maps Link
              </label>
              <input
                id="ad-maps"
                type="url"
                value={mapsUrl}
                onChange={(e) => setMapsUrl(e.target.value)}
                placeholder="https://maps.google.com/..."
                className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-[#c8102e] focus:outline-none"
              />
            </div>
          </div>
        </div>
      )}

      {/* Step 3: Schedule & Seats (Offers only) */}
      {step === 3 && kind === "offer" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-slate-900">Time Slots &amp; Seats</h2>
            <button
              type="button"
              onClick={() =>
                setSlots((prev) => [
                  ...prev,
                  {
                    date: prev[prev.length - 1]?.date || "",
                    startTime: "15:00",
                    endTime: "17:00",
                    seatsTotal: "20",
                  },
                ])
              }
              className="inline-flex items-center gap-1 rounded-xl bg-red-50 px-3 py-1.5 text-xs font-bold text-[#c8102e]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add slot
            </button>
          </div>

          <div className="space-y-3">
            {slots.map((s, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">Slot #{idx + 1}</span>
                  {slots.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setSlots((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-xs font-bold text-rose-600 inline-flex items-center gap-1"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={s.date}
                    onChange={(e) =>
                      setSlots((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, date: e.target.value } : row))
                      )
                    }
                    className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-900"
                  />
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={s.seatsTotal}
                    onChange={(e) =>
                      setSlots((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, seatsTotal: e.target.value } : row
                        )
                      )
                    }
                    placeholder="Seats (1-500)"
                    className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-900 tabular-nums"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="time"
                    value={s.startTime}
                    onChange={(e) =>
                      setSlots((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, startTime: e.target.value } : row
                        )
                      )
                    }
                    className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-900"
                  />
                  <input
                    type="time"
                    value={s.endTime}
                    onChange={(e) =>
                      setSlots((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, endTime: e.target.value } : row
                        )
                      )
                    }
                    className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-900"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ad-price" className="mb-1 block text-xs font-bold text-slate-700">
                Price / Seat (₹, 0 = Free)
              </label>
              <input
                id="ad-price"
                type="number"
                min={0}
                max={10000}
                value={pricePerSeat}
                onChange={(e) => setPricePerSeat(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-sm font-bold text-slate-900 tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="ad-limit" className="mb-1 block text-xs font-bold text-slate-700">
                Max Seats / Person (1–10)
              </label>
              <input
                id="ad-limit"
                type="number"
                min={1}
                max={10}
                value={perPersonLimit}
                onChange={(e) => setPerPersonLimit(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-sm font-bold text-slate-900 tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ad-policy" className="mb-1 block text-xs font-bold text-slate-700">
                Cancellation Policy
              </label>
              <select
                id="ad-policy"
                value={cancellationPolicy}
                onChange={(e) =>
                  setCancellationPolicy(e.target.value as AdCancellationPolicy)
                }
                className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900"
              >
                <option value="24h">Free until 24h before</option>
                <option value="2h">Free until 2h before</option>
                <option value="none">No cancellation</option>
              </select>
            </div>
            <div>
              <label htmlFor="ad-deadline" className="mb-1 block text-xs font-bold text-slate-700">
                Reg. Deadline (Optional)
              </label>
              <input
                id="ad-deadline"
                type="datetime-local"
                value={registrationDeadline}
                onChange={(e) => setRegistrationDeadline(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900"
              />
            </div>
          </div>
        </div>
      )}

      {/* Step 4: Visibility Duration */}
      {step === 4 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs">
          <h2 className="text-sm font-extrabold text-slate-900">Run Duration</h2>
          <p className="text-xs text-slate-500">
            How long should this ad stay live after organizer approval?
          </p>
          <div className="grid grid-cols-3 gap-2.5">
            {AD_DURATIONS.map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setDurationDays(days)}
                className={`min-h-[54px] rounded-2xl border text-sm font-extrabold transition ${
                  durationDays === days
                    ? "border-[#c8102e] bg-red-50 text-[#c8102e]"
                    : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
              >
                {days} days
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Step 5: Preview & Submit */}
      {step === 5 && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-slate-600">
                Ad Preview
              </span>
              <span className="text-[11px] text-slate-400">Wall &amp; Offers Card</span>
            </div>
            {images[0] && (
              <img
                src={images[0]}
                alt={title}
                className="h-44 w-full rounded-xl object-cover bg-slate-100"
              />
            )}
            <h3 className="text-base font-black text-slate-900">{title}</h3>
            <p className="text-xs text-slate-600 line-clamp-3">{description}</p>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-[#c8102e]" />
                {venue}, {city}
              </span>
              {kind === "offer" && (
                <span className="inline-flex items-center gap-1 font-bold text-slate-800">
                  <Calendar className="h-3.5 w-3.5 text-[#c8102e]" />
                  {slots.length} slot(s) •{" "}
                  {Number(pricePerSeat) === 0 ? "Free" : formatINR(Number(pricePerSeat))}
                </span>
              )}
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={confirmedRules}
              onChange={(e) => setConfirmedRules(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#c8102e]"
            />
            <span>I confirm this offer is genuine and follows FanZone rules.</span>
          </label>
        </div>
      )}

      {inlineError && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
          {inlineError}
        </div>
      )}

      {/* Navigation Footer */}
      <div className="flex gap-2.5 pt-1">
        {step > 1 && (
          <button
            type="button"
            onClick={goBack}
            className="min-h-[48px] rounded-2xl border border-slate-200 bg-white px-5 text-xs font-bold text-slate-700"
          >
            Back
          </button>
        )}

        {step >= 2 && step < 5 && !editId && (
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSubmit(true)}
            className="min-h-[48px] rounded-2xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700"
          >
            Save Draft
          </button>
        )}

        {step < 5 ? (
          <button
            type="button"
            onClick={goNext}
            className="flex-1 min-h-[48px] rounded-2xl bg-[#c8102e] text-sm font-extrabold text-white hover:bg-[#a50d26]"
          >
            Continue
          </button>
        ) : (
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSubmit(false)}
            className="flex flex-1 min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#c8102e] text-sm font-extrabold text-white hover:bg-[#a50d26] disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Submitting...
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" />
                Submit for Approval
              </>
            )}
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
        <span>Drafts auto-save locally while you fill out the form.</span>
      </div>
    </div>
  );
}

export default function NewAdPage() {
  return (
    <AppShell>
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-2xl" />}>
        <PostAdWizardContent />
      </Suspense>
    </AppShell>
  );
}
