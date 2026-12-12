"use client";

import React from "react";
import Link from "next/link";
import { Bell, BellRing, MapPin } from "lucide-react";
import type { Match } from "@/lib/types";

interface MatchCardProps {
  match: Match;
  reminded: boolean;
  onToggleReminder: (matchId: string) => void;
}

export function MatchCard({ match, reminded, onToggleReminder }: MatchCardProps) {
  const isCompleted = match.status === "completed";
  const timeLabel = new Date(match.starts_at).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });

  return (
    <div className="rounded-3xl border border-slate-800/80 bg-[#101726] p-4 shadow-lg transition hover:border-emerald-500/30">
      <div className="mb-3 flex items-center justify-between gap-2">
        <span
          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
            isCompleted
              ? "bg-slate-800 text-slate-300"
              : "bg-emerald-500/15 text-emerald-300 border border-emerald-400/30"
          }`}
        >
          {isCompleted ? "Completed" : `Upcoming • ${timeLabel}`}
        </span>
        <span className="flex items-center gap-1 text-[11px] text-slate-400">
          <MapPin className="h-3 w-3 text-slate-500" />
          {match.venue}
        </span>
      </div>

      <Link href={`/schedule/${match.id}`} className="block">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          {/* Home Team */}
          <div className="flex flex-col items-center text-center">
            <img
              src={
                match.home_team?.logo_url ||
                "https://picsum.photos/seed/home-team/100/100"
              }
              alt={match.home_team?.name || "Home Team"}
              className="h-11 w-11 rounded-full border border-slate-700 object-cover bg-slate-900"
            />
            <span className="mt-1.5 text-xs font-bold text-white leading-tight">
              {match.home_team?.name || "Home"}
            </span>
          </div>

          {/* Score / VS */}
          <div className="px-2 text-center">
            {isCompleted ? (
              <div className="rounded-2xl border border-slate-700 bg-[#070b14] px-3.5 py-1.5 font-mono text-lg font-black text-emerald-400">
                {match.home_score ?? 0} - {match.away_score ?? 0}
              </div>
            ) : (
              <span className="rounded-full bg-slate-800 px-3 py-1 text-xs font-black text-slate-300">
                VS
              </span>
            )}
          </div>

          {/* Away Team */}
          <div className="flex flex-col items-center text-center">
            <img
              src={
                match.away_team?.logo_url ||
                "https://picsum.photos/seed/away-team/100/100"
              }
              alt={match.away_team?.name || "Away Team"}
              className="h-11 w-11 rounded-full border border-slate-700 object-cover bg-slate-900"
            />
            <span className="mt-1.5 text-xs font-bold text-white leading-tight">
              {match.away_team?.name || "Away"}
            </span>
          </div>
        </div>
      </Link>

      <div className="mt-3 flex items-center justify-between border-t border-slate-800/80 pt-2.5">
        <Link
          href={`/schedule/${match.id}`}
          className="text-xs font-bold text-emerald-400 hover:underline"
        >
          {isCompleted ? "View stats & summary →" : "Match info →"}
        </Link>

        {!isCompleted && (
          <button
            type="button"
            onClick={() => onToggleReminder(match.id)}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
              reminded
                ? "border-orange-400/40 bg-orange-500/20 text-orange-300"
                : "border-slate-700 bg-slate-800/80 text-slate-300 hover:text-white"
            }`}
          >
            {reminded ? (
              <>
                <BellRing className="h-3.5 w-3.5" />
                Reminded
              </>
            ) : (
              <>
                <Bell className="h-3.5 w-3.5" />
                Remind me
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
