"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Clock, Search, Shield, Users, X } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { RoleBadge } from "@/components/ui/RoleBadge";
import { Skeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/AuthProvider";
import { createClient } from "@/lib/supabase/client";
import type { Profile, Team } from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/utils";

type SearchTab = "all" | "people" | "teams";

interface RecentSearchItem {
  kind: "person" | "team";
  id: string;
  name: string;
  subtitle?: string | null;
  avatar_url?: string | null;
  role?: Profile["role"];
}

const RECENT_KEY = "fanzone_recent_searches";

function loadRecent(): RecentSearchItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch {
    return [];
  }
}

function saveRecentList(list: RecentSearchItem[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 8)));
  } catch {
    // Ignore storage quota errors
  }
}

export function HomeHeaderSearch() {
  const router = useRouter();
  const { user } = useApp();
  const supabase = createClient();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<SearchTab>("all");
  const [loading, setLoading] = useState(false);
  const [people, setPeople] = useState<Profile[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [recent, setRecent] = useState<RecentSearchItem[]>([]);

  const inputRef = useRef<HTMLInputElement>(null);

  const runSearch = useCallback(
    async (q: string) => {
      if (!isSupabaseConfigured()) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const clean = q.trim();
        let profQuery = supabase
          .from("profiles")
          .select("*, team:teams!profiles_team_id_fkey(id, name, logo_url, sport)")
          .order("name")
          .limit(clean ? 20 : 10);

        let teamQuery = supabase.from("teams").select("*").order("name").limit(12);

        if (clean) {
          profQuery = profQuery.ilike("name", `%${clean}%`);
          teamQuery = teamQuery.or(`name.ilike.%${clean}%,sport.ilike.%${clean}%`);
        }

        const [{ data: profRows }, { data: teamRows }] = await Promise.all([
          profQuery,
          teamQuery,
        ]);

        setPeople(((profRows as Profile[]) || []).filter((p) => p.id !== user?.id));
        setTeams((teamRows as Team[]) || []);
      } finally {
        setLoading(false);
      }
    },
    [supabase, user?.id]
  );

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      setRecent(loadRecent());
      inputRef.current?.focus();
    }, 20);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      void runSearch(query);
    }, 180);
    return () => clearTimeout(timer);
  }, [open, query, runSearch]);

  const recordRecent = (item: RecentSearchItem) => {
    const next = [
      item,
      ...recent.filter((r) => !(r.kind === item.kind && r.id === item.id)),
    ].slice(0, 8);
    setRecent(next);
    saveRecentList(next);
  };

  const removeRecent = (item: RecentSearchItem) => {
    const next = recent.filter((r) => !(r.kind === item.kind && r.id === item.id));
    setRecent(next);
    saveRecentList(next);
  };

  const navigatePerson = (p: Pick<Profile, "id" | "name" | "avatar_url" | "role"> & { team?: Team | null }) => {
    recordRecent({
      kind: "person",
      id: p.id,
      name: p.name,
      subtitle: p.team?.name || null,
      avatar_url: p.avatar_url,
      role: p.role,
    });
    setOpen(false);
    setQuery("");
    router.push(`/profile/${p.id}`);
  };

  const navigateTeam = (t: Pick<Team, "id" | "name" | "logo_url" | "sport">) => {
    recordRecent({
      kind: "team",
      id: t.id,
      name: t.name,
      subtitle: t.sport,
      avatar_url: t.logo_url,
    });
    setOpen(false);
    setQuery("");
    router.push(`/teams/${t.id}`);
  };

  const showTeams = tab === "all" || tab === "teams";
  const showPeople = tab === "all" || tab === "people";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search players and teams"
        className="mt-2.5 flex w-full min-h-[38px] items-center gap-2.5 rounded-xl bg-white/15 px-3 text-left text-xs font-medium text-white/85 backdrop-blur transition hover:bg-white/20"
      >
        <Search className="h-4 w-4 shrink-0 text-white/80" />
        <span className="truncate">Search players, teams, fans...</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Search players and teams"
          className="fixed inset-0 z-50 mx-auto flex max-w-[430px] flex-col bg-[#f5f6f8] text-slate-900 shadow-2xl"
        >
          {/* Instagram-style Top Search Input Header */}
          <div className="bg-[#c8102e] px-3 py-2.5 pt-safe text-white shadow-md">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setQuery("");
                }}
                aria-label="Close search"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white hover:bg-white/15"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>

              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  ref={inputRef}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search players, fans, coaches, teams..."
                  className="w-full min-h-[40px] rounded-xl bg-white pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Filter Pills */}
            <div className="mt-2.5 flex gap-2">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "people", label: "Players & Members" },
                  { id: "teams", label: "Teams" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`min-h-[32px] rounded-full px-3.5 text-xs font-bold transition ${
                    tab === item.id
                      ? "bg-white text-[#c8102e]"
                      : "bg-white/15 text-white hover:bg-white/25"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Search Body */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-5">
            {/* Recent Searches (when query is empty) */}
            {!query.trim() && recent.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    Recent
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setRecent([]);
                      saveRecentList([]);
                    }}
                    className="text-xs font-bold text-[#c8102e] hover:underline"
                  >
                    Clear all
                  </button>
                </div>

                <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white overflow-hidden">
                  {recent.map((item) => (
                    <div
                      key={`${item.kind}-${item.id}`}
                      className="flex items-center justify-between gap-2 px-3 py-2"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          router.push(
                            item.kind === "team" ? `/teams/${item.id}` : `/profile/${item.id}`
                          );
                        }}
                        className="flex min-h-[44px] flex-1 items-center gap-3 text-left min-w-0"
                      >
                        {item.kind === "team" ? (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-50">
                            {item.avatar_url ? (
                              <img
                                src={item.avatar_url}
                                alt={item.name}
                                className="h-8 w-8 object-contain"
                              />
                            ) : (
                              <Shield className="h-5 w-5 text-[#c8102e]" />
                            )}
                          </div>
                        ) : (
                          <Avatar src={item.avatar_url} name={item.name} size="sm" />
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-bold text-slate-900">
                              {item.name}
                            </span>
                            {item.role && <RoleBadge role={item.role} />}
                          </div>
                          <p className="truncate text-[11px] text-slate-500">
                            {item.kind === "team"
                              ? `Team • ${item.subtitle || "Sports"}`
                              : item.subtitle || "Member"}
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => removeRecent(item)}
                        aria-label={`Remove ${item.name} from recent`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {loading ? (
              <div className="space-y-2.5">
                <Skeleton className="h-14 w-full rounded-2xl" />
                <Skeleton className="h-14 w-full rounded-2xl" />
                <Skeleton className="h-14 w-full rounded-2xl" />
              </div>
            ) : (
              <>
                {/* Teams Results */}
                {showTeams && (
                  <section className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      <Shield className="h-3.5 w-3.5 text-[#c8102e]" />
                      <span>{query.trim() ? "Teams" : "Teams Directory"}</span>
                    </div>

                    {teams.length === 0 ? (
                      <div className="rounded-2xl border border-slate-200 bg-white px-4 py-4 text-center text-xs text-slate-500">
                        No teams found matching &ldquo;{query}&rdquo;.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white overflow-hidden">
                        {teams.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => navigateTeam(t)}
                            className="flex w-full min-h-[54px] items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-slate-50"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-50">
                                {t.logo_url ? (
                                  <img
                                    src={t.logo_url}
                                    alt={t.name}
                                    className="h-8 w-8 object-contain"
                                  />
                                ) : (
                                  <Shield className="h-5 w-5 text-[#c8102e]" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-bold text-slate-900">
                                  {t.name}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {t.sport} • Team Profile
                                </p>
                              </div>
                            </div>
                            <span className="rounded-full bg-red-50 px-2.5 py-1 text-[10px] font-bold text-[#c8102e] shrink-0">
                              View Team
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* Players & Members Results */}
                {showPeople && (
                  <section className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      {query.trim() ? (
                        <Users className="h-3.5 w-3.5 text-[#c8102e]" />
                      ) : (
                        <Clock className="h-3.5 w-3.5 text-[#c8102e]" />
                      )}
                      <span>
                        {query.trim() ? "Players & Members" : "Suggested Profiles"}
                      </span>
                    </div>

                    {people.length === 0 ? (
                      <div className="rounded-2xl border border-slate-200 bg-white px-4 py-4 text-center text-xs text-slate-500">
                        No profiles found matching &ldquo;{query}&rdquo;.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white overflow-hidden">
                        {people.map((person) => (
                          <button
                            key={person.id}
                            type="button"
                            onClick={() => navigatePerson(person)}
                            className="flex w-full min-h-[56px] items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-slate-50"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <Avatar
                                src={person.avatar_url}
                                name={person.name}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="truncate text-sm font-bold text-slate-900">
                                    {person.name}
                                  </span>
                                  <RoleBadge role={person.role} />
                                </div>
                                <p className="truncate text-[11px] text-slate-500">
                                  {[
                                    person.team?.name,
                                    person.position,
                                    person.shirt_number ? `#${person.shirt_number}` : null,
                                  ]
                                    .filter(Boolean)
                                    .join(" • ") || "FanZone Community"}
                                </p>
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </section>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
