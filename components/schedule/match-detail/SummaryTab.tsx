"use client";

import { useState } from "react";
import Link from "next/link";
import { Award, Calendar, Edit3, MapPin, Share2, Shield, Users } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import type { Match, PlayerStat, Profile } from "@/lib/types";

interface SummaryTabProps {
  match: Match;
  playerStats: PlayerStat[];
  candidates: Profile[];
  isAdmin: boolean;
  onRefresh: () => Promise<void>;
}

export function SummaryTab({
  match,
  playerStats,
  candidates,
  isAdmin,
  onRefresh,
}: SummaryTabProps) {
  const { showToast } = useToast();
  const supabase = createClient();

  const [sharing, setSharing] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [summaryText, setSummaryText] = useState(match.summary ?? "");
  const [pomId, setPomId] = useState(match.player_of_match_id ?? "");
  const [pomReason, setPomReason] = useState(match.pom_reason ?? "");
  const [referee, setReferee] = useState(match.referee ?? "");
  const [attendance, setAttendance] = useState(
    match.attendance !== null && match.attendance !== undefined
      ? String(match.attendance)
      : ""
  );
  const [saving, setSaving] = useState(false);

  const openEditSheet = () => {
    setSummaryText(match.summary ?? "");
    setPomId(match.player_of_match_id ?? "");
    setPomReason(match.pom_reason ?? "");
    setReferee(match.referee ?? "");
    setAttendance(
      match.attendance !== null && match.attendance !== undefined
        ? String(match.attendance)
        : ""
    );
    setEditOpen(true);
  };

  const handleShareToWall = async () => {
    setSharing(true);
    try {
      const res = await fetch(`/api/matches/${match.id}/share`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        showToast(json.error || "Could not share match to Wall", "error");
        return;
      }
      showToast("Match summary shared to the Wall!", "success");
    } catch {
      showToast("Network error sharing match", "error");
    } finally {
      setSharing(false);
    }
  };

  const handleSaveSummary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    try {
      const parsedAttendance =
        attendance.trim() !== "" && !Number.isNaN(Number(attendance))
          ? Math.max(0, Math.round(Number(attendance)))
          : null;

      const { error } = await supabase
        .from("matches")
        .update({
          summary: summaryText.trim() || null,
          player_of_match_id: pomId || null,
          pom_reason: pomReason.trim() || null,
          referee: referee.trim() || null,
          attendance: parsedAttendance,
        })
        .eq("id", match.id);

      if (error) {
        showToast(error.message, "error");
        return;
      }
      showToast("Match summary updated!", "success");
      setEditOpen(false);
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const pomProfile = match.player_of_match ?? null;
  const pomStat = pomProfile
    ? playerStats.find(
        (ps) =>
          ps.player_id === pomProfile.id ||
          ps.player_name.toLowerCase() === pomProfile.name.toLowerCase()
      )
    : null;
  const pomTeamName =
    pomStat?.team_id === match.home_team_id
      ? match.home_team?.name
      : pomStat?.team_id === match.away_team_id
      ? match.away_team?.name
      : pomProfile?.team_id === match.home_team_id
      ? match.home_team?.name
      : pomProfile?.team_id === match.away_team_id
      ? match.away_team?.name
      : null;

  const kickoffStr = new Date(match.starts_at).toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={sharing}
          onClick={handleShareToWall}
          className="min-h-[44px] flex-1 rounded-2xl bg-[#b72a32] text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm hover:bg-[#9e1128] transition disabled:opacity-50"
        >
          <Share2 className="w-4 h-4" />
          {sharing ? "Sharing..." : "Share to Wall"}
        </button>

        {isAdmin && (
          <button
            type="button"
            onClick={openEditSheet}
            className="min-h-[44px] px-4 rounded-2xl bg-white border border-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 hover:border-[#b72a32] transition"
          >
            <Edit3 className="w-4 h-4 text-[#b72a32]" />
            Edit summary
          </button>
        )}
      </div>

      {/* Match Recap */}
      <section className="bg-white rounded-2xl border border-slate-100 p-4 shadow-sm">
        <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-2">
          Match Summary
        </h3>
        {match.summary ? (
          <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
            {match.summary}
          </p>
        ) : (
          <EmptyState
            title="Summary coming soon"
            description="A coach or organizer can add the full-time report."
          />
        )}
      </section>

      {/* Player of the Match */}
      {pomProfile && (
        <section className="bg-gradient-to-br from-amber-50 via-white to-rose-50/40 rounded-2xl border border-amber-200/80 p-4 shadow-sm">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-700 mb-3">
            <Award className="w-4 h-4 text-amber-600" />
            Player of the Match
          </div>
          {match.player_of_match_id ? (
            <Link
              href={`/profile/${pomProfile.id}`}
              className="flex items-center gap-3 min-h-[44px]"
            >
              <Avatar src={pomProfile.avatar_url} name={pomProfile.name} size="lg" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-base font-extrabold text-slate-900 truncate">
                    {pomProfile.name}
                  </p>
                  {pomStat?.position && (
                    <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                      {pomStat.position}
                    </span>
                  )}
                </div>
                {pomTeamName && (
                  <p className="text-xs font-semibold text-slate-500 truncate">
                    {pomTeamName}
                  </p>
                )}
                {match.pom_reason && (
                  <p className="mt-1 text-xs text-slate-700 leading-snug">
                    &ldquo;{match.pom_reason}&rdquo;
                  </p>
                )}
              </div>
            </Link>
          ) : (
            <div className="flex items-center gap-3 min-h-[44px]">
              <Avatar src={pomProfile.avatar_url} name={pomProfile.name} size="lg" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-base font-extrabold text-slate-900 truncate">
                    {pomProfile.name}
                  </p>
                  {(pomStat?.position || pomProfile.position) && (
                    <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                      {pomStat?.position || pomProfile.position}
                    </span>
                  )}
                </div>
                {pomTeamName && (
                  <p className="text-xs font-semibold text-slate-500 truncate">
                    {pomTeamName}
                  </p>
                )}
                {match.pom_reason && (
                  <p className="mt-1 text-xs text-slate-700 leading-snug">
                    &ldquo;{match.pom_reason}&rdquo;
                  </p>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Match Info Card (hiding null fields) */}
      <section className="bg-white rounded-2xl border border-slate-100 p-4 shadow-sm">
        <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-3">
          Match Info
        </h3>
        <div className="divide-y divide-slate-100 text-xs">
          {match.referee && (
            <div className="py-2.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-slate-500 font-medium">
                <Shield className="w-4 h-4 text-slate-400" />
                Referee
              </span>
              <span className="font-bold text-slate-900">{match.referee}</span>
            </div>
          )}
          {match.attendance !== null && match.attendance !== undefined && (
            <div className="py-2.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-slate-500 font-medium">
                <Users className="w-4 h-4 text-slate-400" />
                Attendance
              </span>
              <span className="font-bold text-slate-900 tabular-nums">
                {match.attendance.toLocaleString()}
              </span>
            </div>
          )}
          {match.venue && (
            <div className="py-2.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-slate-500 font-medium">
                <MapPin className="w-4 h-4 text-slate-400" />
                Venue
              </span>
              <span className="font-bold text-slate-900 text-right">{match.venue}</span>
            </div>
          )}
          <div className="py-2.5 flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-slate-500 font-medium">
              <Calendar className="w-4 h-4 text-slate-400" />
              Kickoff
            </span>
            <span className="font-bold text-slate-900">{kickoffStr}</span>
          </div>
        </div>
      </section>

      <BottomSheet open={editOpen} onClose={() => setEditOpen(false)} title="Edit Match Summary">
        <form onSubmit={handleSaveSummary} className="space-y-3.5 pb-2">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Match Report (3–5 sentences)
            </label>
            <textarea
              rows={4}
              value={summaryText}
              onChange={(e) => setSummaryText(e.target.value)}
              placeholder="Write the match recap..."
              className="w-full rounded-xl bg-slate-50 border border-slate-200 p-3 text-sm text-slate-900 focus:outline-none focus:border-[#b72a32]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Player of the Match
            </label>
            <select
              value={pomId}
              onChange={(e) => setPomId(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-slate-50 border border-slate-200 px-3 text-sm text-slate-900"
            >
              <option value="">None selected</option>
              {candidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.role})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Player of the Match Reason
            </label>
            <input
              type="text"
              value={pomReason}
              onChange={(e) => setPomReason(e.target.value)}
              placeholder="e.g. Two clinical goals and relentless pressing"
              className="w-full min-h-[44px] rounded-xl bg-slate-50 border border-slate-200 px-3 text-sm text-slate-900"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Referee
              </label>
              <input
                type="text"
                value={referee}
                onChange={(e) => setReferee(e.target.value)}
                placeholder="e.g. C. Bennett"
                className="w-full min-h-[44px] rounded-xl bg-slate-50 border border-slate-200 px-3 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Attendance
              </label>
              <input
                type="number"
                min={0}
                value={attendance}
                onChange={(e) => setAttendance(e.target.value)}
                placeholder="e.g. 1420"
                className="w-full min-h-[44px] rounded-xl bg-slate-50 border border-slate-200 px-3 text-sm text-slate-900"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[48px] rounded-2xl bg-[#b72a32] text-white text-sm font-extrabold disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Summary"}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
