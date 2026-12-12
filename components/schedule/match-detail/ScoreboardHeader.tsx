"use client";

import Link from "next/link";
import { ArrowLeft, Calendar, MapPin, Trophy } from "lucide-react";
import { deriveTeamScorers } from "@/components/schedule/match-detail/helpers";
import type { Match, MatchEvent } from "@/lib/types";

interface ScoreboardHeaderProps {
  match: Match;
  events: MatchEvent[];
}

export function ScoreboardHeader({ match, events }: ScoreboardHeaderProps) {
  const isCompleted = match.status === "completed";
  const dt = new Date(match.starts_at);
  const dateStr = dt.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const timeStr = dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const homeScorers = isCompleted ? deriveTeamScorers(match, events, "home") : [];
  const awayScorers = isCompleted ? deriveTeamScorers(match, events, "away") : [];

  return (
    <div className="bg-gradient-to-br from-[#9e1128] via-[#b72a32] to-[#c8102e] text-white px-4 pt-3 pb-4 shadow-md">
      <div className="flex items-center justify-between gap-2 mb-3">
        <Link
          href="/schedule"
          className="min-h-[44px] min-w-[44px] -ml-2 px-2 rounded-full inline-flex items-center gap-1.5 text-xs font-bold text-white/95 hover:bg-white/10 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Schedule</span>
        </Link>

        <div className="flex items-center gap-2 min-w-0">
          {match.competition && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-white/90 bg-white/15 px-2.5 py-1 rounded-full truncate max-w-[160px]">
              <Trophy className="w-3 h-3 shrink-0" />
              <span className="truncate">{match.competition}</span>
            </span>
          )}
          <span
            className={`text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full shrink-0 ${
              isCompleted
                ? "bg-white text-[#b72a32]"
                : "bg-black/25 text-white border border-white/25"
            }`}
          >
            {isCompleted ? "Full Time" : "Upcoming"}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5">
        <div className="flex flex-col items-center text-center min-w-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={match.home_team?.logo_url ?? "https://picsum.photos/seed/home/96/96"}
            alt={match.home_team?.name ?? "Home"}
            className="w-12 h-12 rounded-full object-cover bg-white border-2 border-white/80 shadow-sm"
          />
          <p className="mt-1.5 text-xs font-extrabold leading-tight line-clamp-2">
            {match.home_team?.name ?? "Home"}
          </p>
        </div>

        <div className="px-3.5 py-2 rounded-2xl bg-black/20 backdrop-blur-xs border border-white/15 text-center min-w-[84px]">
          {isCompleted ? (
            <p className="text-2xl font-black tracking-tight tabular-nums leading-none">
              {match.home_score ?? 0} - {match.away_score ?? 0}
            </p>
          ) : (
            <p className="text-sm font-black uppercase tracking-widest text-white/90">
              vs
            </p>
          )}
          <p className="mt-1 text-[10px] font-semibold text-white/75 uppercase">
            {isCompleted ? "FT" : timeStr}
          </p>
        </div>

        <div className="flex flex-col items-center text-center min-w-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={match.away_team?.logo_url ?? "https://picsum.photos/seed/away/96/96"}
            alt={match.away_team?.name ?? "Away"}
            className="w-12 h-12 rounded-full object-cover bg-white border-2 border-white/80 shadow-sm"
          />
          <p className="mt-1.5 text-xs font-extrabold leading-tight line-clamp-2">
            {match.away_team?.name ?? "Away"}
          </p>
        </div>
      </div>

      {isCompleted && (homeScorers.length > 0 || awayScorers.length > 0) && (
        <div className="mt-3 pt-2.5 border-t border-white/15 grid grid-cols-2 gap-3 text-[11px] text-white/90">
          <div className="space-y-0.5 text-left">
            {homeScorers.map((s) => (
              <p key={s.playerName} className="truncate tabular-nums">
                ⚽ {s.playerName}{" "}
                <span className="text-white/75">{s.minutes.join(", ")}</span>
              </p>
            ))}
          </div>
          <div className="space-y-0.5 text-right">
            {awayScorers.map((s) => (
              <p key={s.playerName} className="truncate tabular-nums">
                {s.playerName}{" "}
                <span className="text-white/75">{s.minutes.join(", ")}</span> ⚽
              </p>
            ))}
          </div>
        </div>
      )}

      <div className="mt-3 flex items-center justify-center gap-3 text-[11px] text-white/85 flex-wrap">
        <span className="inline-flex items-center gap-1">
          <Calendar className="w-3 h-3" />
          {dateStr} • {timeStr}
        </span>
        <span className="inline-flex items-center gap-1">
          <MapPin className="w-3 h-3" />
          {match.venue}
        </span>
      </div>
    </div>
  );
}
