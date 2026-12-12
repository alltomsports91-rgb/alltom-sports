"use client";

import Link from "next/link";
import { Bell, BellOff, Calendar, MapPin, Pencil, Trash2 } from "lucide-react";
import {
  AvailabilityBar,
  type TeamAvailabilityGroup,
} from "@/components/schedule/AvailabilityControls";
import type { Match, MatchAvailability, Profile } from "@/lib/types";

interface MatchCardProps {
  match: Match;
  reminded: boolean;
  onToggleReminder: (matchId: string) => void;
  profile?: Profile | null;
  myAvailability?: MatchAvailability | null;
  availabilityGroups?: TeamAvailabilityGroup[];
  isFutureKickoff?: boolean;
  availabilitySaving?: boolean;
  onSetAvailability?: (
    match: Match,
    status: "playing" | "not_playing",
    reason?: string
  ) => void;
  onOpenReasonSheet?: (match: Match) => void;
  onOpenRosterSheet?: (match: Match, teamId?: string) => void;
  canManageMatch?: boolean;
  onEditMatch?: (match: Match) => void;
  onDeleteMatch?: (match: Match) => void;
}

export function MatchCard({
  match,
  reminded,
  onToggleReminder,
  profile = null,
  myAvailability = null,
  availabilityGroups = [],
  isFutureKickoff = true,
  availabilitySaving = false,
  onSetAvailability,
  onOpenReasonSheet,
  onOpenRosterSheet,
  canManageMatch = false,
  onEditMatch,
  onDeleteMatch,
}: MatchCardProps) {
  const isCompleted = match.status === "completed";
  const dt = new Date(match.starts_at);
  const timeStr = dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  return (
    <div className="bg-white rounded-2xl border border-slate-100 p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-1.5 text-xs text-slate-500 min-w-0">
          <Calendar className="w-3.5 h-3.5 text-[#c8102e] shrink-0" />
          <span className="truncate font-semibold">
            {timeStr}
            {match.competition ? ` • ${match.competition}` : ""}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {canManageMatch && onEditMatch && onDeleteMatch && (
            <>
              <button
                type="button"
                onClick={() => onEditMatch(match)}
                aria-label="Edit match"
                className="min-h-[32px] min-w-[32px] rounded-full bg-purple-50 text-purple-700 hover:bg-purple-100 flex items-center justify-center"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDeleteMatch(match)}
                aria-label="Delete match"
                className="min-h-[32px] min-w-[32px] rounded-full bg-rose-50 text-[#c8102e] hover:bg-rose-100 flex items-center justify-center"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          <span
            className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
              isCompleted
                ? "bg-slate-900 text-white"
                : "bg-rose-50 text-[#c8102e] border border-rose-200"
            }`}
          >
            {isCompleted ? "Full Time" : "Upcoming"}
          </span>
        </div>
      </div>

      <Link
        href={`/schedule/${match.id}`}
        className="flex items-center justify-between gap-3 py-2 rounded-xl hover:bg-slate-50/70 transition"
      >
        <div className="flex-1 flex items-center gap-2.5 min-w-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={match.home_team?.logo_url ?? "https://picsum.photos/seed/home/80/80"}
            alt={match.home_team?.name ?? "Home"}
            className="w-10 h-10 rounded-full object-cover bg-slate-100 border border-slate-200 shrink-0"
          />
          <span className="text-sm font-bold text-slate-900 truncate">
            {match.home_team?.name ?? "Home"}
          </span>
        </div>

        <div className="px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-center shrink-0 min-w-[68px]">
          {isCompleted ? (
            <span className="text-base font-extrabold text-slate-900 tracking-tight tabular-nums">
              {match.home_score ?? 0} - {match.away_score ?? 0}
            </span>
          ) : (
            <span className="text-xs font-extrabold text-slate-500 uppercase">vs</span>
          )}
        </div>

        <div className="flex-1 flex items-center justify-end gap-2.5 min-w-0 text-right">
          <span className="text-sm font-bold text-slate-900 truncate">
            {match.away_team?.name ?? "Away"}
          </span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={match.away_team?.logo_url ?? "https://picsum.photos/seed/away/80/80"}
            alt={match.away_team?.name ?? "Away"}
            className="w-10 h-10 rounded-full object-cover bg-slate-100 border border-slate-200 shrink-0"
          />
        </div>
      </Link>

      <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-100 gap-2">
        <div className="flex items-center gap-1 text-xs text-slate-500 min-w-0">
          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="truncate">{match.venue}</span>
        </div>

        {!isCompleted ? (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onToggleReminder(match.id)}
              className={`min-h-[36px] px-3 rounded-full text-xs font-bold flex items-center gap-1 transition ${
                reminded
                  ? "bg-amber-50 text-amber-700 border border-amber-200"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {reminded ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
              {reminded ? "Reminded" : "Remind me"}
            </button>
            <Link
              href={`/schedule/${match.id}`}
              className="min-h-[36px] px-3 rounded-full text-xs font-bold text-[#c8102e] bg-rose-50 hover:bg-rose-100 flex items-center"
            >
              Match info →
            </Link>
          </div>
        ) : (
          <Link
            href={`/schedule/${match.id}`}
            className="min-h-[36px] px-3 rounded-full text-xs font-bold text-[#c8102e] bg-rose-50 hover:bg-rose-100 flex items-center shrink-0"
          >
            View stats &amp; summary →
          </Link>
        )}
      </div>

      {onSetAvailability && onOpenReasonSheet && onOpenRosterSheet && (
        <AvailabilityBar
          match={match}
          profile={profile}
          myRow={myAvailability}
          groups={availabilityGroups}
          isFutureKickoff={isFutureKickoff}
          saving={availabilitySaving}
          onSetStatus={onSetAvailability}
          onOpenReasonSheet={onOpenReasonSheet}
          onOpenRosterSheet={onOpenRosterSheet}
        />
      )}
    </div>
  );
}
