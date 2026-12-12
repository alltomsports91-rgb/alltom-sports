"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Calendar, Dumbbell, MapPin, Plus, User } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { MatchCard } from "@/components/schedule/MatchCard";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import type { Match, Team, Training } from "@/lib/types";
import { isAdminRole, isSupabaseConfigured } from "@/lib/utils";

type MatchFilter = "all" | "my_team" | "upcoming" | "completed";

export default function SchedulePage() {
  const { user, profile } = useApp();
  const { showToast } = useToast();
  const supabase = createClient();

  const [tab, setTab] = useState<"matches" | "training">("matches");
  const [filter, setFilter] = useState<MatchFilter>("all");
  const [matches, setMatches] = useState<Match[]>([]);
  const [trainings, setTrainings] = useState<Training[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [reminders, setReminders] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  const [selectedTraining, setSelectedTraining] = useState<Training | null>(null);
  const [adminAddOpen, setAdminAddOpen] = useState(false);
  const [addKind, setAddKind] = useState<"match" | "training">("match");

  // Admin Match Form
  const [homeTeamId, setHomeTeamId] = useState("");
  const [awayTeamId, setAwayTeamId] = useState("");
  const [matchStartsAt, setMatchStartsAt] = useState("");
  const [matchVenue, setMatchVenue] = useState("Apex Arena");

  // Admin Training Form
  const [trTeamId, setTrTeamId] = useState("");
  const [trTitle, setTrTitle] = useState("");
  const [trStartsAt, setTrStartsAt] = useState("");
  const [trVenue, setTrVenue] = useState("Apex Training Pitch B");
  const [trCoachInput, setTrCoachInput] = useState<string | null>(null);
  const trCoach = trCoachInput ?? profile?.name ?? "";
  const [trNotes, setTrNotes] = useState("");
  const [trExercises, setTrExercises] = useState(
    "15 min Warmup\n20 min Passing Rondo\n25 min Scrimmage"
  );
  const [saving, setSaving] = useState(false);

  const isAdmin = isAdminRole(profile?.role);

  useEffect(() => {
    const t = setTimeout(() => {
      const nextDay = new Date(Date.now() + 86400000).toISOString().slice(0, 16);
      setMatchStartsAt(nextDay);
      setTrStartsAt(nextDay);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const loadSchedule = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [
        { data: matchRows },
        { data: trainingRows },
        { data: teamRows },
        { data: reminderRows },
      ] = await Promise.all([
        supabase
          .from("matches")
          .select(
            "*, home_team:teams!matches_home_team_id_fkey(*), away_team:teams!matches_away_team_id_fkey(*)"
          )
          .order("starts_at", { ascending: true }),
        supabase
          .from("trainings")
          .select("*, team:teams(*)")
          .order("starts_at", { ascending: true }),
        supabase.from("teams").select("*").order("name"),
        user
          ? supabase
              .from("match_reminders")
              .select("match_id")
              .eq("user_id", user.id)
          : Promise.resolve({ data: [] }),
      ]);

      setMatches((matchRows as Match[]) || []);
      setTrainings((trainingRows as Training[]) || []);
      const tList = (teamRows as Team[]) || [];
      setTeams(tList);
      if (tList.length >= 2 && !homeTeamId) {
        setHomeTeamId(tList[0].id);
        setAwayTeamId(tList[1].id);
        setTrTeamId(tList[0].id);
      }
      setReminders(
        new Set(((reminderRows as { match_id: string }[]) || []).map((r) => r.match_id))
      );
    } finally {
      setLoading(false);
    }
  }, [homeTeamId, supabase, user]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadSchedule();
    }, 0);
    return () => clearTimeout(t);
  }, [loadSchedule]);

  const handleToggleReminder = async (matchId: string) => {
    if (!user) return;
    const isSet = reminders.has(matchId);
    const next = new Set(reminders);
    if (isSet) next.delete(matchId);
    else next.add(matchId);
    setReminders(next);

    if (isSet) {
      await supabase
        .from("match_reminders")
        .delete()
        .eq("user_id", user.id)
        .eq("match_id", matchId);
      showToast("Reminder removed", "info");
    } else {
      await supabase
        .from("match_reminders")
        .insert({ user_id: user.id, match_id: matchId });
      showToast("Reminder saved! We'll keep it flagged for you.", "success");
    }
  };

  const handleAdminCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    try {
      if (addKind === "match") {
        if (homeTeamId === awayTeamId) {
          showToast("Home and away teams must be different.", "error");
          return;
        }
        const { data, error } = await supabase
          .from("matches")
          .insert({
            home_team_id: homeTeamId,
            away_team_id: awayTeamId,
            starts_at: new Date(matchStartsAt).toISOString(),
            venue: matchVenue.trim(),
            status: "upcoming",
          })
          .select("id")
          .single();

        if (error) {
          showToast(error.message, "error");
          return;
        }

        const homeName = teams.find((t) => t.id === homeTeamId)?.name || "Home";
        const awayName = teams.find((t) => t.id === awayTeamId)?.name || "Away";
        await fetch("/api/admin/notify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: `New match scheduled: ${homeName} vs ${awayName} at ${matchVenue}`,
            link: `/schedule/${data.id}`,
          }),
        });
        showToast("Match scheduled & members notified!", "success");
      } else {
        const exercisesArr = trExercises
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean);
        const { error } = await supabase.from("trainings").insert({
          team_id: trTeamId,
          title: trTitle.trim(),
          starts_at: new Date(trStartsAt).toISOString(),
          venue: trVenue.trim(),
          coach_name: trCoach.trim() || "Coach",
          notes: trNotes.trim(),
          exercises: exercisesArr,
        });
        if (error) {
          showToast(error.message, "error");
          return;
        }
        await fetch("/api/admin/notify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: `New training added: ${trTitle.trim()} at ${trVenue}`,
            link: "/schedule",
          }),
        });
        showToast("Training session added!", "success");
      }
      setAdminAddOpen(false);
      setTrTitle("");
      setTrNotes("");
      await loadSchedule();
    } finally {
      setSaving(false);
    }
  };

  const filteredMatches = useMemo(() => {
    return matches.filter((m) => {
      if (filter === "upcoming") return m.status === "upcoming";
      if (filter === "completed") return m.status === "completed";
      if (filter === "my_team" && profile?.team_id) {
        return (
          m.home_team_id === profile.team_id ||
          m.away_team_id === profile.team_id
        );
      }
      return true;
    });
  }, [filter, matches, profile]);

  const groupedMatches = useMemo(() => {
    const groups: Record<string, Match[]> = {};
    for (const m of filteredMatches) {
      const dateKey = new Date(m.starts_at).toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
      });
      if (!groups[dateKey]) groups[dateKey] = [];
      groups[dateKey].push(m);
    }
    return Object.entries(groups);
  }, [filteredMatches]);

  return (
    <AppShell>
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-white">
              Schedule
            </h1>
            <p className="text-xs text-slate-400">
              Fixtures, match stats & training drills
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setAdminAddOpen(true)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl bg-orange-500 px-3.5 text-xs font-extrabold text-slate-950 hover:bg-orange-400"
            >
              <Plus className="h-4 w-4" />
              Add
            </button>
          )}
        </div>

        {/* Tabs: Matches | Training */}
        <div className="grid grid-cols-2 rounded-2xl border border-slate-800 bg-[#101726] p-1">
          <button
            type="button"
            onClick={() => setTab("matches")}
            className={`min-h-[42px] rounded-xl text-xs font-bold transition ${
              tab === "matches"
                ? "bg-emerald-500 text-slate-950"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Matches
          </button>
          <button
            type="button"
            onClick={() => setTab("training")}
            className={`min-h-[42px] rounded-xl text-xs font-bold transition ${
              tab === "training"
                ? "bg-emerald-500 text-slate-950"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Training
          </button>
        </div>

        {tab === "matches" ? (
          <>
            {/* Filter Chips */}
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "my_team", label: "My team" },
                  { id: "upcoming", label: "Upcoming" },
                  { id: "completed", label: "Completed" },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setFilter(chip.id)}
                  className={`min-h-[38px] shrink-0 rounded-full border px-4 text-xs font-bold transition ${
                    filter === chip.id
                      ? "border-emerald-400 bg-emerald-500 text-slate-950"
                      : "border-slate-800 bg-[#101726] text-slate-300"
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            {loading ? (
              <CardListSkeleton count={4} />
            ) : groupedMatches.length === 0 ? (
              <EmptyState
                icon={<Calendar className="h-6 w-6" />}
                title="No matches found"
                description="Try switching filter chips or check back soon."
              />
            ) : (
              <div className="space-y-5">
                {groupedMatches.map(([dateLabel, dayMatches]) => (
                  <section key={dateLabel} className="space-y-2.5">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      {dateLabel}
                    </h2>
                    <div className="space-y-3">
                      {dayMatches.map((m) => (
                        <MatchCard
                          key={m.id}
                          match={m}
                          reminded={reminders.has(m.id)}
                          onToggleReminder={handleToggleReminder}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </>
        ) : loading ? (
          <CardListSkeleton count={3} />
        ) : trainings.length === 0 ? (
          <EmptyState
            icon={<Dumbbell className="h-6 w-6" />}
            title="No training sessions"
            description="Training programs posted by coaches will appear here."
          />
        ) : (
          <div className="space-y-3">
            {trainings.map((tr) => (
              <button
                key={tr.id}
                type="button"
                onClick={() => setSelectedTraining(tr)}
                className="w-full rounded-3xl border border-slate-800 bg-[#101726] p-4 text-left transition hover:border-emerald-500/40"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                    {tr.team?.name || "Squad"}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {new Date(tr.starts_at).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
                <h3 className="mt-2 text-base font-bold text-white">{tr.title}</h3>
                <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-400">
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-slate-500" />
                    {tr.venue}
                  </span>
                  <span className="flex items-center gap-1">
                    <User className="h-3.5 w-3.5 text-slate-500" />
                    {tr.coach_name}
                  </span>
                </div>
                {tr.notes && (
                  <p className="mt-2 line-clamp-2 text-xs text-slate-300">
                    {tr.notes}
                  </p>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Training Program Detail Sheet */}
      <BottomSheet
        open={Boolean(selectedTraining)}
        onClose={() => setSelectedTraining(null)}
        title={selectedTraining?.title || "Training Program"}
      >
        {selectedTraining && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-800 bg-[#070b14] p-3.5 text-xs space-y-1">
              <p className="font-bold text-emerald-400">
                {selectedTraining.team?.name}
              </p>
              <p className="text-slate-300">
                {new Date(selectedTraining.starts_at).toLocaleString()} •{" "}
                {selectedTraining.venue}
              </p>
              <p className="text-slate-400">Coach: {selectedTraining.coach_name}</p>
            </div>

            {selectedTraining.notes && (
              <p className="text-xs leading-relaxed text-slate-300">
                {selectedTraining.notes}
              </p>
            )}

            <div>
              <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                Exercises & Drills
              </h2>
              <ul className="space-y-2">
                {(selectedTraining.exercises || []).map((ex, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2.5 rounded-2xl border border-slate-800 bg-[#172136]/60 px-3.5 py-2.5 text-xs text-slate-100"
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-[10px] font-bold text-emerald-300">
                      {i + 1}
                    </span>
                    <span>{ex}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Admin Add Match / Training Sheet */}
      <BottomSheet
        open={adminAddOpen}
        onClose={() => setAdminAddOpen(false)}
        title="Schedule New Event"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 rounded-2xl border border-slate-800 bg-[#070b14] p-1">
            <button
              type="button"
              onClick={() => setAddKind("match")}
              className={`min-h-[40px] rounded-xl text-xs font-bold ${
                addKind === "match"
                  ? "bg-orange-500 text-slate-950"
                  : "text-slate-400"
              }`}
            >
              Add Match
            </button>
            <button
              type="button"
              onClick={() => setAddKind("training")}
              className={`min-h-[40px] rounded-xl text-xs font-bold ${
                addKind === "training"
                  ? "bg-orange-500 text-slate-950"
                  : "text-slate-400"
              }`}
            >
              Add Training
            </button>
          </div>

          <form onSubmit={handleAdminCreate} className="space-y-3">
            {addKind === "match" ? (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Home Team</label>
                    <select
                      value={homeTeamId}
                      onChange={(e) => setHomeTeamId(e.target.value)}
                      className="w-full min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-2.5 text-xs text-white"
                    >
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Away Team</label>
                    <select
                      value={awayTeamId}
                      onChange={(e) => setAwayTeamId(e.target.value)}
                      className="w-full min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-2.5 text-xs text-white"
                    >
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Kickoff</label>
                  <input
                    type="datetime-local"
                    required
                    value={matchStartsAt}
                    onChange={(e) => setMatchStartsAt(e.target.value)}
                    className="w-full min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-3 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Venue</label>
                  <input
                    type="text"
                    required
                    value={matchVenue}
                    onChange={(e) => setMatchVenue(e.target.value)}
                    className="w-full min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-3 text-xs text-white"
                  />
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Team</label>
                  <select
                    value={trTeamId}
                    onChange={(e) => setTrTeamId(e.target.value)}
                    className="w-full min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-3 text-xs text-white"
                  >
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Session Title</label>
                  <input
                    type="text"
                    required
                    placeholder="Tactical Pressing Session"
                    value={trTitle}
                    onChange={(e) => setTrTitle(e.target.value)}
                    className="w-full min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-3 text-xs text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Date & Time</label>
                    <input
                      type="datetime-local"
                      required
                      value={trStartsAt}
                      onChange={(e) => setTrStartsAt(e.target.value)}
                      className="w-full min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-2.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Venue</label>
                    <input
                      type="text"
                      required
                      value={trVenue}
                      onChange={(e) => setTrVenue(e.target.value)}
                      className="w-full min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-3 text-xs text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Coach Name</label>
                  <input
                    type="text"
                    required
                    value={trCoach}
                    onChange={(e) => setTrCoachInput(e.target.value)}
                    className="w-full min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-3 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Notes</label>
                  <input
                    type="text"
                    value={trNotes}
                    onChange={(e) => setTrNotes(e.target.value)}
                    className="w-full min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-3 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">
                    Exercises (one per line)
                  </label>
                  <textarea
                    rows={3}
                    value={trExercises}
                    onChange={(e) => setTrExercises(e.target.value)}
                    className="w-full rounded-2xl border border-slate-700 bg-[#070b14] p-3 text-xs text-white"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[48px] rounded-2xl bg-emerald-500 text-xs font-extrabold text-slate-950 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save & Notify Members"}
            </button>
          </form>
        </div>
      </BottomSheet>
    </AppShell>
  );
}
