"use client";

import { useMemo, useState } from "react";
import { ArrowLeftRight, Plus, Trash2 } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import { computeScoreFromEvents } from "@/components/schedule/match-detail/helpers";
import type { Match, MatchEvent, MatchEventType } from "@/lib/types";

interface TimelineTabProps {
  match: Match;
  events: MatchEvent[];
  isAdmin: boolean;
  onRefresh: () => Promise<void>;
}

interface TimelineRow {
  key: string;
  minute: number;
  kind: "event" | "sub" | "separator";
  label?: string;
  event?: MatchEvent;
  subOutEvent?: MatchEvent;
  assistName?: string | null;
  idsToDelete: string[];
  affectsScore: boolean;
}

export function TimelineTab({
  match,
  events,
  isAdmin,
  onRefresh,
}: TimelineTabProps) {
  const { showToast } = useToast();
  const supabase = createClient();

  const [addOpen, setAddOpen] = useState(false);
  const [minute, setMinute] = useState("45");
  const [type, setType] = useState<MatchEventType>("goal");
  const [teamId, setTeamId] = useState(match.home_team_id);
  const [playerName, setPlayerName] = useState("");
  const [relatedPlayerName, setRelatedPlayerName] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const rows = useMemo<TimelineRow[]>(() => {
    const sorted = [...events].sort((a, b) => a.minute - b.minute);
    const consumedIds = new Set<string>();
    const combined: TimelineRow[] = [];

    for (let i = 0; i < sorted.length; i++) {
      const ev = sorted[i];
      if (consumedIds.has(ev.id)) continue;

      // Skip standalone assist rows when paired with a goal at same minute & team
      if (ev.type === "assist") {
        const pairedGoal = sorted.find(
          (g) =>
            (g.type === "goal" || g.type === "penalty") &&
            g.team_id === ev.team_id &&
            g.minute === ev.minute
        );
        if (pairedGoal) {
          consumedIds.add(ev.id);
          continue;
        }
      }

      if (ev.type === "sub_in" || ev.type === "sub_out") {
        const partner = sorted.find(
          (other) =>
            other.id !== ev.id &&
            !consumedIds.has(other.id) &&
            other.team_id === ev.team_id &&
            other.minute === ev.minute &&
            other.type === (ev.type === "sub_in" ? "sub_out" : "sub_in")
        );
        consumedIds.add(ev.id);
        if (partner) consumedIds.add(partner.id);

        const inEv = ev.type === "sub_in" ? ev : partner;
        const outEv = ev.type === "sub_out" ? ev : partner;
        const primary = inEv ?? ev;
        const ids = partner ? [ev.id, partner.id] : [ev.id];

        combined.push({
          key: primary.id,
          minute: primary.minute,
          kind: "sub",
          event: primary,
          subOutEvent: outEv,
          idsToDelete: ids,
          affectsScore: false,
        });
        continue;
      }

      let assistName = ev.related_player_name ?? null;
      const idsToDelete = [ev.id];
      if (ev.type === "goal" || ev.type === "penalty") {
        const assistRow = sorted.find(
          (a) =>
            !consumedIds.has(a.id) &&
            a.type === "assist" &&
            a.team_id === ev.team_id &&
            a.minute === ev.minute
        );
        if (assistRow) {
          consumedIds.add(assistRow.id);
          assistName = assistName || assistRow.player_name;
          idsToDelete.push(assistRow.id);
        }
      }

      consumedIds.add(ev.id);
      combined.push({
        key: ev.id,
        minute: ev.minute,
        kind: "event",
        event: ev,
        assistName,
        idsToDelete,
        affectsScore:
          ev.type === "goal" || ev.type === "penalty" || ev.type === "own_goal",
      });
    }

    if (combined.length === 0) return [];

    const withSeparators: TimelineRow[] = [
      {
        key: "sep-kickoff",
        minute: 0,
        kind: "separator",
        label: "Kick off",
        idsToDelete: [],
        affectsScore: false,
      },
    ];

    let halfTimeInserted = false;
    for (const r of combined) {
      if (!halfTimeInserted && r.minute > 45) {
        withSeparators.push({
          key: "sep-halftime",
          minute: 45,
          kind: "separator",
          label: "Half time",
          idsToDelete: [],
          affectsScore: false,
        });
        halfTimeInserted = true;
      }
      withSeparators.push(r);
    }
    if (!halfTimeInserted) {
      withSeparators.push({
        key: "sep-halftime",
        minute: 45,
        kind: "separator",
        label: "Half time",
        idsToDelete: [],
        affectsScore: false,
      });
    }
    withSeparators.push({
      key: "sep-fulltime",
      minute: 90,
      kind: "separator",
      label: "Full time",
      idsToDelete: [],
      affectsScore: false,
    });

    return withSeparators;
  }, [events]);

  const syncMatchScore = async (updatedEvents: MatchEvent[]) => {
    const scores = computeScoreFromEvents(match, updatedEvents);
    await supabase
      .from("matches")
      .update({
        home_score: scores.home,
        away_score: scores.away,
      })
      .eq("id", match.id);
  };

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !playerName.trim()) return;
    setSaving(true);
    try {
      const minNum = Math.max(0, Math.min(130, Number(minute) || 0));
      const { data: inserted, error } = await supabase
        .from("match_events")
        .insert({
          match_id: match.id,
          minute: minNum,
          type,
          team_id: teamId,
          player_name: playerName.trim(),
          related_player_name: relatedPlayerName.trim() || null,
          note: note.trim() || null,
        })
        .select("*")
        .single();

      if (error || !inserted) {
        showToast(error?.message || "Could not add event", "error");
        return;
      }

      if (type === "goal" || type === "penalty" || type === "own_goal") {
        await syncMatchScore([...events, inserted as MatchEvent]);
      }

      showToast("Event recorded!", "success");
      setPlayerName("");
      setRelatedPlayerName("");
      setNote("");
      setAddOpen(false);
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRow = async (row: TimelineRow) => {
    if (!isAdmin || row.idsToDelete.length === 0) return;
    const { error } = await supabase
      .from("match_events")
      .delete()
      .in("id", row.idsToDelete);

    if (error) {
      showToast(error.message, "error");
      return;
    }

    if (row.affectsScore) {
      const remaining = events.filter((e) => !row.idsToDelete.includes(e.id));
      await syncMatchScore(remaining);
    }

    showToast("Event deleted.", "info");
    await onRefresh();
  };

  const getEventBadge = (ev: MatchEvent) => {
    switch (ev.type) {
      case "goal":
        return { icon: "⚽", label: "Goal", pill: "bg-emerald-50 text-emerald-700" };
      case "penalty":
        return { icon: "⚽", label: "Penalty", pill: "bg-emerald-50 text-emerald-700" };
      case "own_goal":
        return { icon: "⚽", label: "Own Goal", pill: "bg-rose-50 text-[#b72a32]" };
      case "yellow":
        return { icon: "🟨", label: "Yellow Card", pill: "bg-amber-50 text-amber-800" };
      case "red":
        return { icon: "🟥", label: "Red Card", pill: "bg-rose-50 text-[#b72a32]" };
      case "assist":
        return { icon: "🎯", label: "Assist", pill: "bg-sky-50 text-sky-700" };
      default:
        return { icon: "🔄", label: "Sub", pill: "bg-slate-100 text-slate-700" };
    }
  };

  return (
    <div className="space-y-4">
      {isAdmin && (
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="w-full min-h-[44px] rounded-2xl bg-[#b72a32] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm hover:bg-[#9e1128] transition"
        >
          <Plus className="w-4 h-4" />
          Add event
        </button>
      )}

      {rows.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-100 p-6">
          <EmptyState
            title="No events recorded yet."
            description="Goals, cards, and substitutions will appear here."
          />
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-100 p-4 shadow-sm space-y-3">
          {rows.map((row) => {
            if (row.kind === "separator") {
              return (
                <div key={row.key} className="flex items-center gap-3 py-1">
                  <div className="flex-1 h-px bg-slate-200" />
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                    {row.label}
                  </span>
                  <div className="flex-1 h-px bg-slate-200" />
                </div>
              );
            }

            const ev = row.event!;
            const isHome = ev.team_id === match.home_team_id;
            const teamName = isHome
              ? match.home_team?.name ?? "Home"
              : match.away_team?.name ?? "Away";

            if (row.kind === "sub") {
              const playerOn =
                ev.type === "sub_in"
                  ? ev.player_name
                  : ev.related_player_name ?? ev.player_name;
              const playerOff =
                row.subOutEvent?.player_name ??
                (ev.type === "sub_in" ? ev.related_player_name : ev.player_name);

              return (
                <div
                  key={row.key}
                  className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100"
                >
                  <span className="min-w-[36px] text-xs font-extrabold text-slate-600 tabular-nums pt-0.5">
                    {row.minute}&apos;
                  </span>
                  <div className="w-7 h-7 rounded-full bg-slate-200/80 flex items-center justify-center shrink-0">
                    <ArrowLeftRight className="w-3.5 h-3.5 text-slate-700" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                          isHome
                            ? "bg-rose-50 text-[#b72a32]"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {teamName}
                      </span>
                      <span className="text-[11px] font-bold text-slate-500">
                        Substitution
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-bold text-slate-900">
                      <span className="text-emerald-700">{playerOn}</span>
                      {playerOff ? (
                        <span className="text-slate-500 font-medium">
                          {" "}
                          on for <span className="text-slate-700">{playerOff}</span>
                        </span>
                      ) : null}
                    </p>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteRow(row)}
                      aria-label="Delete event"
                      className="min-h-[36px] min-w-[36px] rounded-lg text-slate-400 hover:text-[#b72a32] hover:bg-rose-50 flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            }

            const badge = getEventBadge(ev);

            return (
              <div
                key={row.key}
                className={`flex items-start gap-3 p-3 rounded-xl border ${
                  isHome
                    ? "bg-rose-50/30 border-rose-100"
                    : "bg-slate-50 border-slate-100"
                }`}
              >
                <span className="min-w-[36px] text-xs font-extrabold text-slate-700 tabular-nums pt-0.5">
                  {ev.minute}&apos;
                </span>
                <span className="text-base leading-none pt-0.5 shrink-0">
                  {badge.icon}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                        isHome
                          ? "bg-[#b72a32] text-white"
                          : "bg-slate-800 text-white"
                      }`}
                    >
                      {teamName}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${badge.pill}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-extrabold text-slate-900 truncate">
                    {ev.player_name}
                  </p>
                  {row.assistName && (
                    <p className="text-xs text-slate-600 mt-0.5">
                      Assist: <span className="font-semibold">{row.assistName}</span>
                    </p>
                  )}
                  {ev.note && (
                    <p className="text-xs text-slate-500 mt-0.5">{ev.note}</p>
                  )}
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteRow(row)}
                    aria-label="Delete event"
                    className="min-h-[36px] min-w-[36px] rounded-lg text-slate-400 hover:text-[#b72a32] hover:bg-rose-50 flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <BottomSheet open={addOpen} onClose={() => setAddOpen(false)} title="Add Match Event">
        <form onSubmit={handleAddEvent} className="space-y-3.5 pb-2">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Minute
              </label>
              <input
                type="number"
                min={0}
                max={130}
                required
                value={minute}
                onChange={(e) => setMinute(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-slate-50 border border-slate-200 px-3 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Type
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as MatchEventType)}
                className="w-full min-h-[44px] rounded-xl bg-slate-50 border border-slate-200 px-3 text-sm text-slate-900"
              >
                <option value="goal">Goal</option>
                <option value="penalty">Penalty</option>
                <option value="own_goal">Own Goal</option>
                <option value="yellow">Yellow Card</option>
                <option value="red">Red Card</option>
                <option value="sub_in">Substitution</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Team
            </label>
            <select
              value={teamId}
              onChange={(e) => setTeamId(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-slate-50 border border-slate-200 px-3 text-sm text-slate-900"
            >
              <option value={match.home_team_id}>
                {match.home_team?.name ?? "Home Team"}
              </option>
              <option value={match.away_team_id}>
                {match.away_team?.name ?? "Away Team"}
              </option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              {type === "sub_in" ? "Player Coming On" : "Player Name"}
            </label>
            <input
              type="text"
              required
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="e.g. Marcus Silva"
              className="w-full min-h-[44px] rounded-xl bg-slate-50 border border-slate-200 px-3 text-sm text-slate-900"
            />
          </div>

          {(type === "goal" || type === "penalty" || type === "sub_in") && (
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                {type === "sub_in" ? "Player Coming Off" : "Assist Player (optional)"}
              </label>
              <input
                type="text"
                value={relatedPlayerName}
                onChange={(e) => setRelatedPlayerName(e.target.value)}
                placeholder={type === "sub_in" ? "e.g. Devon Brooks" : "e.g. Leo Chen"}
                className="w-full min-h-[44px] rounded-xl bg-slate-50 border border-slate-200 px-3 text-sm text-slate-900"
              />
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Note (optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Curled into the top corner"
              className="w-full min-h-[44px] rounded-xl bg-slate-50 border border-slate-200 px-3 text-sm text-slate-900"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[48px] rounded-2xl bg-[#b72a32] text-white text-sm font-extrabold disabled:opacity-50"
          >
            {saving ? "Saving..." : "Add Event"}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
