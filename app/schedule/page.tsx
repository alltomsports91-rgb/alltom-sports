"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Calendar, Dumbbell, MapPin, Plus, User } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { MatchCard } from "@/components/schedule/MatchCard";
import {
  buildTeamAvailabilityGroups,
  NotPlayingReasonSheet,
  SquadAvailabilitySheet,
} from "@/components/schedule/AvailabilityControls";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import {
  canCreateMatch,
  canEditTeamData,
  canSeeAvailability,
  canSetAvailability,
} from "@/lib/permissions";
import type {
  Match,
  MatchAvailability,
  Profile,
  Team,
  Training,
} from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/utils";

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
  const [players, setPlayers] = useState<Profile[]>([]);
  const [availabilityRows, setAvailabilityRows] = useState<MatchAvailability[]>([]);
  const [availabilitySavingId, setAvailabilitySavingId] = useState<string | null>(null);
  const [reasonSheetMatch, setReasonSheetMatch] = useState<Match | null>(null);
  const [rosterSheetState, setRosterSheetState] = useState<{
    match: Match;
    teamId?: string;
  } | null>(null);
  const [reminders, setReminders] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState<number | null>(null);

  const [selectedTraining, setSelectedTraining] = useState<Training | null>(null);
  const [adminAddOpen, setAdminAddOpen] = useState(false);
  const [editingMatch, setEditingMatch] = useState<Match | null>(null);
  const [addKind, setAddKind] = useState<"match" | "training">("match");

  const [homeTeamId, setHomeTeamId] = useState("");
  const [awayTeamId, setAwayTeamId] = useState("");
  const [matchStartsAt, setMatchStartsAt] = useState("");
  const [matchVenue, setMatchVenue] = useState("Apex Arena");
  const [matchCompetition, setMatchCompetition] = useState("Premier Cup");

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

  const allowCreateMatch = canCreateMatch(profile?.role);
  const allowEditTeamData = canEditTeamData(profile?.role);
  const allowAnyManage = allowCreateMatch || allowEditTeamData;

  useEffect(() => {
    const t = setTimeout(() => {
      const current = Date.now();
      setNowMs(current);
      const nextDay = new Date(current + 86400000).toISOString().slice(0, 16);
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
      const canQueryAvailability =
        canSeeAvailability(profile?.role) || canSetAvailability(profile?.role);

      const [
        { data: matchRows },
        { data: trainingRows },
        { data: teamRows },
        { data: reminderRows },
        { data: availRows },
        { data: playerRows },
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
        canQueryAvailability
          ? supabase
              .from("match_availability")
              .select("*, player:profiles!match_availability_player_id_fkey(*)")
          : Promise.resolve({ data: [] }),
        canSeeAvailability(profile?.role)
          ? supabase
              .from("profiles")
              .select("*")
              .eq("role", "player")
              .order("shirt_number", { ascending: true, nullsFirst: false })
              .order("name")
          : Promise.resolve({ data: [] }),
      ]);

      setMatches((matchRows as Match[]) || []);
      setTrainings((trainingRows as Training[]) || []);
      setAvailabilityRows((availRows as MatchAvailability[]) || []);
      setPlayers((playerRows as Profile[]) || []);
      const tList = (teamRows as Team[]) || [];
      setTeams(tList);
      if (tList.length >= 2 && !homeTeamId) {
        setHomeTeamId(tList[0].id);
        setAwayTeamId(tList[1].id);
        setTrTeamId(profile?.team_id || tList[0].id);
      }
      setReminders(
        new Set(((reminderRows as { match_id: string }[]) || []).map((r) => r.match_id))
      );
    } finally {
      setLoading(false);
    }
  }, [homeTeamId, profile?.role, profile?.team_id, supabase, user]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadSchedule();
    }, 0);
    return () => clearTimeout(t);
  }, [loadSchedule]);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const channel = supabase
      .channel("schedule_availability_live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "match_availability" },
        () => {
          void loadSchedule();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [loadSchedule, supabase]);

  const handleSetAvailability = async (
    match: Match,
    status: "playing" | "not_playing",
    reason?: string
  ) => {
    if (!user) return;
    const prevSnapshot = availabilityRows;
    const optimisticRow: MatchAvailability = {
      match_id: match.id,
      player_id: user.id,
      status,
      reason: status === "not_playing" ? reason || null : null,
      responded_at: new Date().toISOString(),
    };

    // Optimistic UI update
    setAvailabilityRows((prev) => {
      const filtered = prev.filter(
        (row) => !(row.match_id === match.id && row.player_id === user.id)
      );
      return [...filtered, optimisticRow];
    });
    setAvailabilitySavingId(match.id);

    try {
      const res = await fetch(`/api/matches/${match.id}/availability`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, reason }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setAvailabilityRows(prevSnapshot);
        showToast(json.error || "Could not save response", "error");
        return;
      }

      if (json.availability) {
        setAvailabilityRows((prev) => {
          const filtered = prev.filter(
            (row) => !(row.match_id === match.id && row.player_id === user.id)
          );
          return [...filtered, json.availability as MatchAvailability];
        });
      }

      showToast("Response saved", "success");
      setReasonSheetMatch(null);
    } catch {
      setAvailabilityRows(prevSnapshot);
      showToast("Network error saving response", "error");
    } finally {
      setAvailabilitySavingId(null);
    }
  };

  const groupsByMatch = useMemo(() => {
    const map = new Map<string, ReturnType<typeof buildTeamAvailabilityGroups>>();
    for (const m of matches) {
      map.set(m.id, buildTeamAvailabilityGroups(m, availabilityRows, players, profile));
    }
    return map;
  }, [availabilityRows, matches, players, profile]);

  const myAvailabilityByMatch = useMemo(() => {
    const map = new Map<string, MatchAvailability>();
    if (!user) return map;
    for (const r of availabilityRows) {
      if (r.player_id === user.id) map.set(r.match_id, r);
    }
    return map;
  }, [availabilityRows, user]);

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

  const handleOpenAddModal = () => {
    setEditingMatch(null);
    setAddKind(allowCreateMatch ? "match" : "training");
    setAdminAddOpen(true);
  };

  const handleOpenEditMatch = (m: Match) => {
    if (!allowCreateMatch) return;
    setEditingMatch(m);
    setAddKind("match");
    setHomeTeamId(m.home_team_id);
    setAwayTeamId(m.away_team_id);
    setMatchStartsAt(new Date(m.starts_at).toISOString().slice(0, 16));
    setMatchVenue(m.venue);
    setMatchCompetition(m.competition || "Premier Cup");
    setAdminAddOpen(true);
  };

  const handleDeleteMatch = async (m: Match) => {
    if (!allowCreateMatch) return;
    const { error } = await supabase.from("matches").delete().eq("id", m.id);
    if (error) {
      showToast(error.message, "error");
      return;
    }
    showToast("Match deleted.", "info");
    await loadSchedule();
  };

  const handleAdminCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allowAnyManage) return;
    setSaving(true);
    try {
      if (addKind === "match") {
        if (!allowCreateMatch) {
          showToast("Only organizers can create or edit matches.", "error");
          return;
        }
        if (homeTeamId === awayTeamId) {
          showToast("Home and away teams must be different.", "error");
          return;
        }

        if (editingMatch) {
          const { error } = await supabase
            .from("matches")
            .update({
              home_team_id: homeTeamId,
              away_team_id: awayTeamId,
              starts_at: new Date(matchStartsAt).toISOString(),
              venue: matchVenue.trim(),
              competition: matchCompetition.trim() || null,
            })
            .eq("id", editingMatch.id);

          if (error) {
            showToast(error.message, "error");
            return;
          }
          showToast("Match updated!", "success");
        } else {
          const { data, error } = await supabase
            .from("matches")
            .insert({
              home_team_id: homeTeamId,
              away_team_id: awayTeamId,
              starts_at: new Date(matchStartsAt).toISOString(),
              venue: matchVenue.trim(),
              competition: matchCompetition.trim() || null,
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
        }
      } else {
        if (!allowEditTeamData) {
          showToast("Only coaches can create training sessions.", "error");
          return;
        }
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
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-black uppercase tracking-tight text-slate-900">
              Schedule
            </h1>
            <p className="text-xs text-slate-500">
              Fixtures, match stats & training drills
            </p>
          </div>
          {allowAnyManage && (
            <button
              type="button"
              onClick={handleOpenAddModal}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl bg-[#c8102e] px-3.5 text-xs font-extrabold text-white hover:bg-[#a50d26]"
            >
              <Plus className="h-4 w-4" />
              {allowCreateMatch ? "Add Match" : "Add Training"}
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 rounded-2xl border border-slate-200 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setTab("matches")}
            className={`min-h-[42px] rounded-xl text-xs font-bold transition ${
              tab === "matches"
                ? "bg-[#c8102e] text-white"
                : "text-slate-500 hover:text-slate-900"
            }`}
          >
            Matches
          </button>
          <button
            type="button"
            onClick={() => setTab("training")}
            className={`min-h-[42px] rounded-xl text-xs font-bold transition ${
              tab === "training"
                ? "bg-[#c8102e] text-white"
                : "text-slate-500 hover:text-slate-900"
            }`}
          >
            Training
          </button>
        </div>

        {tab === "matches" ? (
          <>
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
                      ? "border-[#c8102e] bg-[#c8102e] text-white"
                      : "border-slate-200 bg-white text-slate-600"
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
                    <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      {dateLabel}
                    </h2>
                    <div className="space-y-3">
                      {dayMatches.map((m) => (
                        <MatchCard
                          key={m.id}
                          match={m}
                          reminded={reminders.has(m.id)}
                          onToggleReminder={handleToggleReminder}
                          profile={profile}
                          myAvailability={myAvailabilityByMatch.get(m.id) ?? null}
                          availabilityGroups={groupsByMatch.get(m.id) ?? []}
                          isFutureKickoff={
                            nowMs !== null
                              ? new Date(m.starts_at).getTime() > nowMs
                              : true
                          }
                          availabilitySaving={availabilitySavingId === m.id}
                          onSetAvailability={handleSetAvailability}
                          onOpenReasonSheet={setReasonSheetMatch}
                          onOpenRosterSheet={(targetMatch, teamId) =>
                            setRosterSheetState({ match: targetMatch, teamId })
                          }
                          canManageMatch={allowCreateMatch}
                          onEditMatch={handleOpenEditMatch}
                          onDeleteMatch={(targetMatch) =>
                            void handleDeleteMatch(targetMatch)
                          }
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
                className="w-full rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition hover:border-[#c8102e]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 text-[10px] font-bold text-[#c8102e]">
                    {tr.team?.name || "Squad"}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {new Date(tr.starts_at).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
                <h3 className="mt-2 text-base font-bold text-slate-900">{tr.title}</h3>
                <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-500">
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    {tr.venue}
                  </span>
                  <span className="flex items-center gap-1">
                    <User className="h-3.5 w-3.5 text-slate-400" />
                    {tr.coach_name}
                  </span>
                </div>
                {tr.notes && (
                  <p className="mt-2 line-clamp-2 text-xs text-slate-600">
                    {tr.notes}
                  </p>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      <BottomSheet
        open={Boolean(selectedTraining)}
        onClose={() => setSelectedTraining(null)}
        title={selectedTraining?.title || "Training Program"}
      >
        {selectedTraining && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1">
              <p className="font-bold text-[#c8102e]">
                {selectedTraining.team?.name}
              </p>
              <p className="text-slate-700">
                {new Date(selectedTraining.starts_at).toLocaleString()} •{" "}
                {selectedTraining.venue}
              </p>
              <p className="text-slate-500">Coach: {selectedTraining.coach_name}</p>
            </div>

            {selectedTraining.notes && (
              <p className="text-xs leading-relaxed text-slate-600">
                {selectedTraining.notes}
              </p>
            )}

            <div>
              <h2 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Exercises & Drills
              </h2>
              <ul className="space-y-2">
                {(selectedTraining.exercises || []).map((ex, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-800"
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-100 text-[10px] font-bold text-[#c8102e]">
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

      <BottomSheet
        open={adminAddOpen}
        onClose={() => {
          setAdminAddOpen(false);
          setEditingMatch(null);
        }}
        title={
          editingMatch
            ? "Edit Match Fixture"
            : addKind === "match"
            ? "Schedule Match Fixture"
            : "Add Training Session"
        }
      >
        <div className="space-y-4">
          {allowCreateMatch && allowEditTeamData && (
            <div className="grid grid-cols-2 rounded-2xl border border-slate-200 bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setAddKind("match")}
                className={`min-h-[40px] rounded-xl text-xs font-bold ${
                  addKind === "match"
                    ? "bg-[#c8102e] text-white"
                    : "text-slate-600"
                }`}
              >
                Add Match
              </button>
              <button
                type="button"
                onClick={() => setAddKind("training")}
                className={`min-h-[40px] rounded-xl text-xs font-bold ${
                  addKind === "training"
                    ? "bg-[#c8102e] text-white"
                    : "text-slate-600"
                }`}
              >
                Add Training
              </button>
            </div>
          )}

          <form onSubmit={handleAdminCreate} className="space-y-3">
            {addKind === "match" ? (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Home Team</label>
                    <select
                      value={homeTeamId}
                      onChange={(e) => setHomeTeamId(e.target.value)}
                      className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900"
                    >
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Away Team</label>
                    <select
                      value={awayTeamId}
                      onChange={(e) => setAwayTeamId(e.target.value)}
                      className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900"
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
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Kickoff</label>
                  <input
                    type="datetime-local"
                    required
                    value={matchStartsAt}
                    onChange={(e) => setMatchStartsAt(e.target.value)}
                    className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Venue</label>
                  <input
                    type="text"
                    required
                    value={matchVenue}
                    onChange={(e) => setMatchVenue(e.target.value)}
                    className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Competition</label>
                  <input
                    type="text"
                    value={matchCompetition}
                    onChange={(e) => setMatchCompetition(e.target.value)}
                    placeholder="e.g. Premier Cup"
                    className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900"
                  />
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Team</label>
                  <select
                    value={trTeamId}
                    onChange={(e) => setTrTeamId(e.target.value)}
                    className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900"
                  >
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Session Title</label>
                  <input
                    type="text"
                    required
                    placeholder="Tactical Pressing Session"
                    value={trTitle}
                    onChange={(e) => setTrTitle(e.target.value)}
                    className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Date & Time</label>
                    <input
                      type="datetime-local"
                      required
                      value={trStartsAt}
                      onChange={(e) => setTrStartsAt(e.target.value)}
                      className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Venue</label>
                    <input
                      type="text"
                      required
                      value={trVenue}
                      onChange={(e) => setTrVenue(e.target.value)}
                      className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Coach Name</label>
                  <input
                    type="text"
                    required
                    value={trCoach}
                    onChange={(e) => setTrCoachInput(e.target.value)}
                    className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Notes</label>
                  <input
                    type="text"
                    value={trNotes}
                    onChange={(e) => setTrNotes(e.target.value)}
                    className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Exercises (one per line)
                  </label>
                  <textarea
                    rows={3}
                    value={trExercises}
                    onChange={(e) => setTrExercises(e.target.value)}
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-900"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[48px] rounded-2xl bg-[#c8102e] text-xs font-extrabold text-white disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save & Notify Members"}
            </button>
          </form>
        </div>
      </BottomSheet>

      <NotPlayingReasonSheet
        match={reasonSheetMatch}
        open={Boolean(reasonSheetMatch)}
        saving={Boolean(reasonSheetMatch && availabilitySavingId === reasonSheetMatch.id)}
        onClose={() => setReasonSheetMatch(null)}
        onConfirm={(reason) => {
          if (reasonSheetMatch) {
            void handleSetAvailability(reasonSheetMatch, "not_playing", reason);
          }
        }}
      />

      <SquadAvailabilitySheet
        match={rosterSheetState?.match ?? null}
        initialTeamId={rosterSheetState?.teamId}
        viewerRole={profile?.role}
        open={Boolean(rosterSheetState)}
        onClose={() => setRosterSheetState(null)}
        onNudgeSent={(msg) => showToast(msg, "success")}
        onNudgeError={(msg) => showToast(msg, "error")}
      />
    </AppShell>
  );
}
