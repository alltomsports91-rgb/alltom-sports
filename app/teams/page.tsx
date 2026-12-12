"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Building2, Clock, Plus, RefreshCw, Search, Shield, UserPlus, Users } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { MemberFormSheet, TeamFormSheet } from "@/components/teams/TeamModals";
import { useApp } from "@/components/AuthProvider";
import { canCreateTeam, normalizeRole } from "@/lib/permissions";
import { formatDesignationLabel, getSportConfig } from "@/lib/sports";
import type { Organization, TeamListItem } from "@/lib/types";
import { formatTimeAgo, isSupabaseConfigured } from "@/lib/utils";

function TeamInitials({ name }: { name: string }) {
  const words = name.trim().split(/\s+/);
  const initials =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : name.slice(0, 2).toUpperCase();
  return (
    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#c8102e] text-sm font-black text-white shadow-xs">
      {initials || "FZ"}
    </div>
  );
}

export default function TeamsPage() {
  const { user, profile } = useApp();
  const role = normalizeRole(profile?.role);
  const canCreate = canCreateTeam(role);

  const [teams, setTeams] = useState<TeamListItem[]>([]);
  const [sports, setSports] = useState<string[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedSport, setSelectedSport] = useState("all");
  const [search, setSearch] = useState("");

  const [actionMenuOpen, setActionMenuOpen] = useState(false);
  const [newTeamOpen, setNewTeamOpen] = useState(false);
  const [pickTeamForPlayerOpen, setPickTeamForPlayerOpen] = useState(false);
  const [memberTargetTeam, setMemberTargetTeam] = useState<TeamListItem | null>(null);

  const loadTeams = useCallback(async () => {
    if (!user || !isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/teams", { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setErrorMsg(json?.error || "Could not load teams.");
        return;
      }
      setTeams((json.teams as TeamListItem[]) || []);
      setSports((json.allUserSports as string[]) || []);
      setOrganizations((json.organizations as Organization[]) || []);
    } catch {
      setErrorMsg("Network error loading teams.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadTeams();
    }, 0);
    return () => clearTimeout(t);
  }, [loadTeams]);

  const manageableTeams = useMemo(
    () => teams.filter((t) => t.can_manage),
    [teams]
  );

  const filteredTeams = useMemo(() => {
    return teams.filter((t) => {
      const sportOk =
        selectedSport === "all" || t.sport.toLowerCase() === selectedSport;
      const q = search.trim().toLowerCase();
      const queryOk =
        !q ||
        t.name.toLowerCase().includes(q) ||
        (t.organization_name || "").toLowerCase().includes(q);
      return sportOk && queryOk;
    });
  }, [search, selectedSport, teams]);

  const myRoleChip = (t: TeamListItem) => {
    if (!t.my_member_type) return null;
    if (t.my_member_type === "coach") return "Coach";
    if (t.my_member_type === "staff") return t.my_position || "Staff";
    const pos = t.my_position || "Player";
    const num =
      t.my_jersey_number !== null && t.my_jersey_number !== undefined
        ? ` #${t.my_jersey_number}`
        : "";
    const desig = formatDesignationLabel(t.my_designation);
    return `You: ${pos}${num}${desig ? ` • ${desig}` : ""}`;
  };

  return (
    <AppShell>
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-black uppercase tracking-tight text-slate-900">
              {role === "fan" ? "Teams I follow" : "Teams"}
            </h1>
            <p className="text-xs text-slate-500">
              {teams.length} {teams.length === 1 ? "team" : "teams"}
            </p>
          </div>

          {canCreate && (
            <button
              type="button"
              onClick={() => setActionMenuOpen(true)}
              aria-label="Add team or player"
              className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#c8102e] text-white shadow hover:bg-[#a50d26]"
            >
              <Plus className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Sport Category Filter Chips (built dynamically from user's teams) */}
        {sports.length > 0 && (
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedSport("all")}
              className={`min-h-[38px] shrink-0 rounded-full border px-4 text-xs font-bold transition ${
                selectedSport === "all"
                  ? "border-[#c8102e] bg-[#c8102e] text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:text-slate-900"
              }`}
            >
              All
            </button>
            {sports.map((sportKey) => {
              const cfg = getSportConfig(sportKey);
              const active = selectedSport === sportKey;
              return (
                <button
                  key={sportKey}
                  type="button"
                  onClick={() => setSelectedSport(sportKey)}
                  className={`min-h-[38px] shrink-0 rounded-full border px-4 text-xs font-bold transition ${
                    active
                      ? "border-[#c8102e] bg-[#c8102e] text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {cfg.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Team Search Bar */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by team name or organization..."
            aria-label="Search teams"
            className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#c8102e] focus:outline-none"
          />
        </div>

        {/* Team Cards List */}
        {loading ? (
          <CardListSkeleton count={3} />
        ) : errorMsg ? (
          <EmptyState
            icon={<Shield className="h-6 w-6 text-[#c8102e]" />}
            title="Could not load teams"
            description={errorMsg}
            action={
              <button
                type="button"
                onClick={() => void loadTeams()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-[#c8102e] px-5 text-xs font-bold text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
            }
          />
        ) : teams.length === 0 ? (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title={
              role === "fan"
                ? "Follow a team to see it here."
                : "You're not part of any team yet."
            }
            description={
              role === "fan"
                ? "Search for any team on Home and tap Follow."
                : role === "coach" || role === "organizer"
                  ? "Create a new team or join a squad to manage its roster."
                  : "Ask your coach to add you to your squad roster."
            }
            action={
              canCreate ? (
                <button
                  type="button"
                  onClick={() => setNewTeamOpen(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-[#c8102e] px-5 text-xs font-extrabold text-white"
                >
                  <Plus className="h-4 w-4" />
                  Create a team
                </button>
              ) : undefined
            }
          />
        ) : filteredTeams.length === 0 ? (
          <EmptyState
            icon={<Shield className="h-6 w-6" />}
            title={
              selectedSport !== "all"
                ? `No ${getSportConfig(selectedSport).label} teams.`
                : "No matching teams."
            }
            description="Try selecting All sports or clearing your search."
          />
        ) : (
          <div className="space-y-3">
            {filteredTeams.map((team) => {
              const sportCfg = getSportConfig(team.sport);
              const myLabel = myRoleChip(team);
              return (
                <Link
                  key={team.id}
                  href={`/teams/${team.id}`}
                  className="block rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-[#c8102e] active:scale-[0.99]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {team.logo_url ? (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-1.5">
                          <img
                            src={team.logo_url}
                            alt={team.name}
                            className="h-full w-full object-contain"
                          />
                        </div>
                      ) : (
                        <TeamInitials name={team.name} />
                      )}

                      <div className="min-w-0">
                        <h2 className="truncate text-base font-black text-slate-900">
                          {team.name}
                        </h2>
                        <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-slate-500 truncate">
                          <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="truncate">
                            {team.organization_name || "Apex Sports Club"}
                          </span>
                        </p>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${sportCfg.badgeClass}`}
                    >
                      {sportCfg.label}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1 font-bold text-slate-700 tabular-nums">
                        <Users className="h-3.5 w-3.5 text-[#c8102e]" />
                        {team.player_count} {team.player_count === 1 ? "player" : "players"}
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-400">
                        <Clock className="h-3 w-3" />
                        Updated {formatTimeAgo(team.updated_at || team.created_at || new Date().toISOString())} ago
                      </span>
                    </div>

                    {myLabel && (
                      <span className="rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 text-[10px] font-extrabold text-[#c8102e]">
                        {myLabel}
                      </span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* Coach / Organizer "+" Menu */}
      <BottomSheet
        open={actionMenuOpen}
        onClose={() => setActionMenuOpen(false)}
        title="Team Management"
      >
        <div className="space-y-2.5 pb-1">
          <button
            type="button"
            onClick={() => {
              setActionMenuOpen(false);
              setNewTeamOpen(true);
            }}
            className="flex w-full min-h-[56px] items-center gap-3.5 rounded-2xl border border-slate-200 bg-slate-50 px-4 text-left hover:border-[#c8102e] hover:bg-red-50/40"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#c8102e] text-white">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold text-slate-900">New team</p>
              <p className="text-xs text-slate-500">Create a squad in any sport</p>
            </div>
          </button>

          <button
            type="button"
            disabled={manageableTeams.length === 0}
            onClick={() => {
              setActionMenuOpen(false);
              if (manageableTeams.length === 1) {
                setMemberTargetTeam(manageableTeams[0]);
              } else {
                setPickTeamForPlayerOpen(true);
              }
            }}
            className="flex w-full min-h-[56px] items-center gap-3.5 rounded-2xl border border-slate-200 bg-slate-50 px-4 text-left hover:border-[#c8102e] hover:bg-red-50/40 disabled:opacity-50"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold text-slate-900">Add player</p>
              <p className="text-xs text-slate-500">
                Assign jersey number &amp; role on a team
              </p>
            </div>
          </button>
        </div>
      </BottomSheet>

      {/* Pick Team Step before Add Player */}
      <BottomSheet
        open={pickTeamForPlayerOpen}
        onClose={() => setPickTeamForPlayerOpen(false)}
        title="Select Team"
      >
        <div className="space-y-2 pb-1">
          {manageableTeams.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setPickTeamForPlayerOpen(false);
                setMemberTargetTeam(t);
              }}
              className="flex w-full min-h-[52px] items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 text-left hover:border-[#c8102e]"
            >
              <div>
                <p className="text-sm font-bold text-slate-900">{t.name}</p>
                <p className="text-[11px] text-slate-500">
                  {getSportConfig(t.sport).label} • {t.organization_name}
                </p>
              </div>
              <Plus className="h-4 w-4 text-[#c8102e]" />
            </button>
          ))}
        </div>
      </BottomSheet>

      <TeamFormSheet
        open={newTeamOpen}
        onClose={() => setNewTeamOpen(false)}
        mode="create"
        organizations={organizations}
        viewerRole={role}
        onSaved={async () => {
          await loadTeams();
        }}
      />

      {memberTargetTeam && (
        <MemberFormSheet
          open={Boolean(memberTargetTeam)}
          onClose={() => setMemberTargetTeam(null)}
          teamId={memberTargetTeam.id}
          teamSport={memberTargetTeam.sport}
          onSaved={async () => {
            await loadTeams();
          }}
        />
      )}
    </AppShell>
  );
}
