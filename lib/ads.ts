import { CONFIGURABLE_PROFANITY_LIST } from "@/lib/chatPermissions";
import type { AdCancellationPolicy } from "@/lib/types";

export const AD_CATEGORIES = [
  "Gym & fitness",
  "Training & coaching",
  "Tournament & event",
  "Equipment & gear",
  "Venue & facility",
  "Other",
] as const;

export const AD_REPORT_REASONS = [
  "Scam",
  "Misleading",
  "Inappropriate",
  "Other",
] as const;

export const AD_REJECTION_REASONS = [
  "Incomplete event or venue details",
  "Misleading pricing or availability",
  "Duplicate listing",
  "Inappropriate or off-topic content",
  "Invalid schedule or past dates",
] as const;

export const AD_DURATIONS = [7, 14, 30] as const;

export function hasAdProfanity(text: string): string | null {
  const clean = text || "";
  for (const word of CONFIGURABLE_PROFANITY_LIST) {
    const regex = new RegExp(`\\b${word}\\b`, "i");
    if (regex.test(clean)) {
      return word;
    }
  }
  return null;
}

export function formatCancellationPolicy(policy: AdCancellationPolicy | string): string {
  if (policy === "none") return "No cancellation";
  if (policy === "2h") return "Free cancellation until 2h before start";
  return "Free cancellation until 24h before start";
}

export function getCancelEligibility(
  policy: AdCancellationPolicy | string,
  slotStartsAt: string
): { allowed: boolean; reason: string | null } {
  const now = Date.now();
  const startMs = new Date(slotStartsAt).getTime();
  if (now >= startMs) {
    return { allowed: false, reason: "Event has already started" };
  }
  if (policy === "none") {
    return { allowed: false, reason: "Non-refundable offer (no cancellation)" };
  }
  const cutoffHours = policy === "2h" ? 2 : 24;
  const cutoffMs = startMs - cutoffHours * 3600_000;
  if (now > cutoffMs) {
    return {
      allowed: false,
      reason: `Free cancellation closed ${cutoffHours}h before start`,
    };
  }
  return { allowed: true, reason: null };
}

export function isAdsPayAtVenueEnabled(): boolean {
  return process.env.ADS_PAY_AT_VENUE === "true";
}

function formatIcsDate(isoStr: string): string {
  return new Date(isoStr)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

export function generateTicketIcs(params: {
  bookingId: string;
  title: string;
  description: string;
  location: string;
  startsAt: string;
  endsAt: string;
  ticketCodes: string[];
}): string {
  const escape = (s: string) =>
    s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");

  const desc = `${params.description}\nTicket codes: ${params.ticketCodes.join(", ")}`;
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//FanZone Sports//Tickets//EN",
    "BEGIN:VEVENT",
    `UID:${params.bookingId}@fanzone.sports`,
    `DTSTAMP:${formatIcsDate(new Date().toISOString())}`,
    `DTSTART:${formatIcsDate(params.startsAt)}`,
    `DTEND:${formatIcsDate(params.endsAt)}`,
    `SUMMARY:${escape(params.title)}`,
    `LOCATION:${escape(params.location)}`,
    `DESCRIPTION:${escape(desc)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}
