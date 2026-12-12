"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  ClipboardList,
  Clock,
  Edit3,
  MapPin,
  MoreHorizontal,
  MoreVertical,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Avatar } from "@/components/ui/Avatar";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { RoleBadge } from "@/components/ui/RoleBadge";
import { CardListSkeleton, Skeleton } from "@/components/ui/Skeleton";
import { MemberFormSheet, TeamFormSheet } from "@/components/teams/TeamModals";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { normalizeRole } from "@/lib/permissions";
import {
  formatDesignationLabel,
  getSportConfig,
  getSportFilterChips,
} from "@/lib/sports";
import type { Match, Organization, Team, TeamRosterMember } from "@/lib/types";
import { formatTimeAgo, isSupabaseConfigured } from "@/lib/utils";

function TeamDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const teamId = params?.id;
  const { user, profile } = useApp();
  const { showToast } = useToast();
  const viewerRole = normalizeRole(profile?.role);

  const [team, setTeam] = useState<Team | null>(null);
  const [roster, setRoster] = useState<TeamRosterMember[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [isFollowing, setIsFollowing] = useState(false);
  const [canManage, setCanManage] = useState(false);
  const [canDelete, setCanDelete] = useState(false);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [followPending, setFollowPending] = useState(false);

  const [posFilter, setPosFilter] = useState("All");
  const [rosterSearch, setRosterSearch] = useState("");

  const [guestModal, setGuestModal] = useState<TeamRosterMember | null>(null);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<TeamRosterMember | null>(null);
  const [rowMenuMember, setRowMenuMember] = useState<TeamRosterMember | null>(null);
  const [removeConfirmMember, setRemoveConfirmMember] =
    useState<TeamRosterMember | null>(null);

  const [teamMenuOpen, setTeamMenuOpen] = useState(false);
  const [editTeamOpen, setEditTeamOpen] = useState(false);
  const [deleteTeamConfirmOpen, setDeleteTeamConfirmOpen] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  const loadTeam = useCallback(async () => {
    if (!teamId || !isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/teams/${teamId}`, { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setErrorMsg(json?.error || "Could not load team.");
        return;
      }
      setTeam((json.team as Team) || null);
      setRoster((json.roster as TeamRosterMember[]) || []);
      setMatches((json.matches as Match[]) || []);
      setOrganizations((json.organizations as Organization[]) || []);
      setIsFollowing(Boolean(json.isFollowing));
      setCanManage(Boolean(json.canManage));
      setCanDelete(Boolean(json.canDelete));
    } catch {
      setErrorMsg("Network error loading team.");
    } finally {
      setLoading(false);
    }
  }, [teamId]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadTeam();
    }, 0);
    return () => clearTimeout(t);
  }, [loadTeam]);

  const handleToggleFollow = async () => {
    if (!teamId) return;
    setFollowPending(true);
    const next = !isFollowing;
    setIsFollowing(next);
    try {
      const res = await fetch(`/api/teams/${teamId}/follow`, {
        method: next ? "POST" : "DELETE",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setIsFollowing(!next);
        showToast(json?.error || "Could not update follow", "error");
        return;
      }
      showToast(
        next ? `Following ${team?.name || "team"}` : `Unfollowed ${team?.name || "team"}`,
        "success"
      );
    } finally {
      setFollowPending(false);
    }
  };

  const handleRemoveMember = async () => {
    if (!teamId || !removeConfirmMember) return;
    setBusyAction(true);
    try {
      const res = await fetch(
        `/api/teams/${teamId}/members/${removeConfirmMember.id}`,
        { method: "DELETE" }
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        showToast(json?.error || "Could not remove member", "error");
        return;
      }
      showToast(`${removeConfirmMember.full_name} removed from team`, "info");
      setRemoveConfirmMember(null);
      await loadTeam();
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteTeam = async () => {
    if (!teamId) return;
    setBusyAction(true);
    try {
      const res = await fetch(`/api/teams/${teamId}`, { method: "DELETE" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        showToast(json?.error || "Could not delete team", "error");
        return;
      }
      showToast("Team deleted", "info");
      router.push("/teams");
    } finally {
      setBusyAction(false);
    }
  };

  const sportCfg = getSportConfig(team?.sport);
  const filterChips = getSportFilterChips(team?.sport);

  const playerCount = useMemo(
    () => roster.filter((m) => m.member_type === "player").length,
    [roster]
  );

  const coachNames = useMemo(
    () =>
      roster
        .filter((m) => m.member_type === "coach")
        .map((m) => m.full_name),
    [roster]
  );

  const filteredRoster = useMemo(() => {
    return roster.filter((m) => {
      const posOk =
        posFilter === "All"
          ? true
          : posFilter === "Staff"
            ? m.member_type === "coach" || m.member_type === "staff"
            : m.member_type === "player" &&
              m.position.toLowerCase() === posFilter.toLowerCase();

      const q = rosterSearch.trim().toLowerCase();
      const qOk =
        !q ||
        m.full_name.toLowerCase().includes(q) ||
        (m.jersey_number !== null && String(m.jersey_number).includes(q)) ||
        m.position.toLowerCase().includes(q);

      return posOk && qOk;
    });
  }, [posFilter, roster, rosterSearch]);

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/teams"
            aria-label="Back to Teams"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 shadow-xs"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-black uppercase tracking-tight text-slate-900">
              {team?.name || "Team Profile"}
            </h1>
            <p className="text-xs text-slate-500">Roster, roles &amp; schedule</p>
          </div>
        </div>

        {canManage && team && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setAddMemberOpen(true)}
              aria-label="Add player or staff"
              className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#c8102e] text-white shadow hover:bg-[#a50d26]"
            >
              <Plus className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setTeamMenuOpen(true)}
              aria-label="Team options"
              className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 shadow-xs"
            >
              <MoreHorizontal className="h-5 w-5" />
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-44 w-full rounded-2xl" />
          <CardListSkeleton count={4} />
        </div>
      ) : errorMsg ? (
        <EmptyState
          icon={<Shield className="h-6 w-6 text-[#c8102e]" />}
          title="Could not load team"
          description={errorMsg}
          action={
            <button
              type="button"
              onClick={() => void loadTeam()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-[#c8102e] px-5 text-xs font-bold text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          }
        />
      ) : !team ? (
        <EmptyState
          icon={<Shield className="h-6 w-6" />}
          title="Team not found"
          description="This team may have been removed."
        />
      ) : (
        <div className="space-y-5">
          {/* Team Info Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3.5 shadow-xs">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-2">
                  {team.logo_url ? (
                    <img
                      src={team.logo_url}
                      alt={team.name}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <Shield className="h-8 w-8 text-[#c8102e]" />
                  )}
                </div>
                <div className="min-w-0 space-y-1">
                  <span
                    className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${sportCfg.badgeClass}`}
                  >
                    {sportCfg.label}
                  </span>
                  <p className="flex items-center gap-1 text-xs font-semibold text-slate-600">
                    <Building2 className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">
                      {team.organization_name || "Apex Sports Club"}
                    </span>
                  </p>
                </div>
              </div>

              {viewerRole === "fan" && (
                <button
                  type="button"
                  disabled={followPending}
                  onClick={() => void handleToggleFollow()}
                  className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl px-4 text-xs font-extrabold transition shrink-0 ${
                    isFollowing
                      ? "border border-slate-200 bg-slate-100 text-slate-800"
                      : "bg-[#c8102e] text-white hover:bg-[#a50d26]"
                  }`}
                >
                  {isFollowing ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-600" />
                      Following
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-4 w-4" />
                      Follow
                    </>
                  )}
                </button>
              )}
            </div>

            {team.description && (
              <p className="text-xs leading-relaxed text-slate-600">{team.description}</p>
            )}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1 font-bold text-slate-800 tabular-nums">
                <Users className="h-3.5 w-3.5 text-[#c8102e]" />
                {playerCount} {playerCount === 1 ? "player" : "players"}
              </span>
              {coachNames.length > 0 && (
                <span className="truncate font-semibold text-slate-700">
                  Coach: {coachNames.join(", ")}
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-slate-400">
                <Clock className="h-3 w-3" />
                Updated {formatTimeAgo(team.updated_at || team.created_at || new Date().toISOString())} ago
              </span>
            </div>
          </div>

          {/* Roster Section */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                Players &amp; staff ({roster.length})
              </h2>
              {canManage && (
                <button
                  type="button"
                  onClick={() => setAddMemberOpen(true)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#c8102e] hover:underline"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add player
                </button>
              )}
            </div>

            {/* Position Filter Chips */}
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {filterChips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setPosFilter(chip)}
                  className={`min-h-[36px] shrink-0 rounded-full border px-3.5 text-xs font-bold transition ${
                    posFilter === chip
                      ? "border-[#c8102e] bg-[#c8102e] text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {chip}
                </button>
              ))}
            </div>

            {/* Roster Search */}
            {roster.length > 4 && (
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={rosterSearch}
                  onChange={(e) => setRosterSearch(e.target.value)}
                  placeholder="Search roster by name, # or role..."
                  aria-label="Search roster"
                  className="w-full min-h-[42px] rounded-2xl border border-slate-200 bg-white pl-10 pr-4 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#c8102e] focus:outline-none"
                />
              </div>
            )}

            {roster.length === 0 ? (
              <EmptyState
                icon={<Users className="h-6 w-6" />}
                title="No players yet"
                description="Add players or coaching staff to build this roster."
                action={
                  canManage ? (
                    <button
                      type="button"
                      onClick={() => setAddMemberOpen(true)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-[#c8102e] px-5 text-xs font-extrabold text-white"
                    >
                      <Plus className="h-4 w-4" />
                      Add player
                    </button>
                  ) : undefined
                }
              />
            ) : filteredRoster.length === 0 ? (
              <EmptyState
                title="No matching members"
                description="Try another position chip or search query."
              />
            ) : (
              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
                {filteredRoster.map((member) => {
                  const isStaff =
                    member.member_type === "coach" || member.member_type === "staff";
                  const desigLabel = formatDesignationLabel(member.designation);

                  const rowContent = (
                    <div className="flex flex-1 items-center gap-3 min-w-0">
                      {/* Jersey Number Circle or Coach/Staff Icon */}
                      {isStaff ? (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white">
                          <ClipboardList className="h-4 w-4" />
                        </div>
                      ) : (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#c8102e] text-xs font-black text-white tabular-nums shadow-xs">
                          {member.jersey_number !== null &&
                          member.jersey_number !== undefined
                            ? `#${member.jersey_number}`
                            : "—"}
                        </div>
                      )}

                      <Avatar
                        src={member.avatar_url}
                        name={member.full_name}
                        size="sm"
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="truncate text-sm font-bold text-slate-900">
                            {member.full_name}
                          </span>
                          {!member.is_guest && member.user_role ? (
                            <RoleBadge role={member.user_role} />
                          ) : (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                              Guest
                            </span>
                          )}
                        </div>

                        <div className="mt-0.5 flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-semibold text-slate-600">
                            {member.position || member.member_type}
                          </span>
                          {desigLabel && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                                member.designation === "captain"
                                  ? "bg-amber-100 text-amber-800 border border-amber-300"
                                  : "bg-slate-100 text-slate-700 border border-slate-200"
                              }`}
                            >
                              {desigLabel}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );

                  return (
                    <div
                      key={member.id}
                      className={`flex items-center justify-between gap-2 px-3.5 py-2.5 ${
                        isStaff ? "bg-slate-50/70" : "bg-white"
                      }`}
                    >
                      {!member.is_guest && member.user_id ? (
                        <Link
                          href={`/profile/${member.user_id}`}
                          className="flex min-h-[48px] flex-1 items-center min-w-0"
                        >
                          {rowContent}
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setGuestModal(member)}
                          className="flex min-h-[48px] flex-1 items-center text-left min-w-0"
                        >
                          {rowContent}
                        </button>
                      )}

                      {canManage && (
                        <button
                          type="button"
                          onClick={() => setRowMenuMember(member)}
                          aria-label={`Manage ${member.full_name}`}
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Team Matches */}
          {matches.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                <Calendar className="h-3.5 w-3.5 text-[#c8102e]" />
                <span>Team Matches ({matches.length})</span>
              </div>
              <div className="space-y-2">
                {matches.map((m) => (
                  <Link
                    key={m.id}
                    href={`/schedule/${m.id}`}
                    className="block rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs hover:border-[#c8102e]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          m.status === "completed"
                            ? "bg-slate-100 text-slate-700"
                            : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {m.status === "completed" ? "Full Time" : "Upcoming"}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {new Date(m.starts_at).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-sm font-black text-slate-900">
                      <span className="truncate">
                        {m.home_team?.name || "Home"} vs {m.away_team?.name || "Away"}
                      </span>
                      {m.status === "completed" && (
                        <span className="text-[#c8102e] tabular-nums shrink-0 ml-2">
                          {m.home_score ?? 0} - {m.away_score ?? 0}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                      <MapPin className="h-3 w-3 shrink-0" />
                      {m.venue}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Guest Player Info Bottom Sheet */}
      <BottomSheet
        open={Boolean(guestModal)}
        onClose={() => setGuestModal(null)}
        title="Guest Player"
      >
        {guestModal && (
          <div className="space-y-3 pb-1">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#c8102e] text-sm font-black text-white tabular-nums">
                {guestModal.jersey_number !== null &&
                guestModal.jersey_number !== undefined
                  ? `#${guestModal.jersey_number}`
                  : "—"}
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900">
                  {guestModal.full_name}
                </h3>
                <p className="text-xs text-slate-500">Guest squad member (no account)</p>
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Position</span>
                <span className="font-bold text-slate-900">
                  {guestModal.position || "Player"}
                </span>
              </div>
              {guestModal.designation && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Designation</span>
                  <span className="font-bold text-amber-700">
                    {formatDesignationLabel(guestModal.designation)}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Row Action Menu (Edit / Remove) */}
      <BottomSheet
        open={Boolean(rowMenuMember)}
        onClose={() => setRowMenuMember(null)}
        title={rowMenuMember?.full_name || "Member Actions"}
      >
        {rowMenuMember && (
          <div className="space-y-2 pb-1">
            <button
              type="button"
              onClick={() => {
                const target = rowMenuMember;
                setRowMenuMember(null);
                setEditingMember(target);
              }}
              className="flex w-full min-h-[48px] items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50"
            >
              <Edit3 className="h-4 w-4 text-[#c8102e]" />
              Edit role / jersey
            </button>

            {!(
              viewerRole === "coach" &&
              rowMenuMember.user_id === user?.id &&
              rowMenuMember.member_type === "coach"
            ) && (
              <button
                type="button"
                onClick={() => {
                  const target = rowMenuMember;
                  setRowMenuMember(null);
                  setRemoveConfirmMember(target);
                }}
                className="flex w-full min-h-[48px] items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 text-sm font-bold text-rose-700 hover:bg-rose-100"
              >
                <Trash2 className="h-4 w-4" />
                Remove from team
              </button>
            )}
          </div>
        )}
      </BottomSheet>

      {/* Confirm Remove Member */}
      <BottomSheet
        open={Boolean(removeConfirmMember)}
        onClose={() => setRemoveConfirmMember(null)}
        title="Remove from team?"
      >
        {removeConfirmMember && (
          <div className="space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">
              Remove <span className="font-bold text-slate-900">{removeConfirmMember.full_name}</span>{" "}
              from <span className="font-bold text-slate-900">{team?.name}</span>? They will also
              lose access to this team&apos;s locker chat.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRemoveConfirmMember(null)}
                className="flex-1 min-h-[46px] rounded-2xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleRemoveMember()}
                className="flex-1 min-h-[46px] rounded-2xl bg-[#c8102e] text-xs font-extrabold text-white"
              >
                {busyAction ? "Removing..." : "Remove"}
              </button>
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Team Options Sheet (Edit / Organizer Delete) */}
      <BottomSheet
        open={teamMenuOpen}
        onClose={() => setTeamMenuOpen(false)}
        title="Team Options"
      >
        <div className="space-y-2 pb-1">
          <button
            type="button"
            onClick={() => {
              setTeamMenuOpen(false);
              setEditTeamOpen(true);
            }}
            className="flex w-full min-h-[48px] items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-800"
          >
            <Edit3 className="h-4 w-4 text-[#c8102e]" />
            Edit team
          </button>

          {canDelete && (
            <button
              type="button"
              onClick={() => {
                setTeamMenuOpen(false);
                setDeleteTeamConfirmOpen(true);
              }}
              className="flex w-full min-h-[48px] items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 text-sm font-bold text-rose-700"
            >
              <Trash2 className="h-4 w-4" />
              Delete team
            </button>
          )}
        </div>
      </BottomSheet>

      <BottomSheet
        open={deleteTeamConfirmOpen}
        onClose={() => setDeleteTeamConfirmOpen(false)}
        title={`Delete ${team?.name || "team"}?`}
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600">
            This permanently deletes the team and all of its roster assignments.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setDeleteTeamConfirmOpen(false)}
              className="flex-1 min-h-[46px] rounded-2xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busyAction}
              onClick={() => void handleDeleteTeam()}
              className="flex-1 min-h-[46px] rounded-2xl bg-[#c8102e] text-xs font-extrabold text-white"
            >
              {busyAction ? "Deleting..." : "Delete Team"}
            </button>
          </div>
        </div>
      </BottomSheet>

      {team && (
        <>
          <TeamFormSheet
            open={editTeamOpen}
            onClose={() => setEditTeamOpen(false)}
            mode="edit"
            initialTeam={team}
            organizations={organizations}
            viewerRole={viewerRole}
            onSaved={async () => {
              await loadTeam();
            }}
          />

          <MemberFormSheet
            open={addMemberOpen || Boolean(editingMember)}
            onClose={() => {
              setAddMemberOpen(false);
              setEditingMember(null);
            }}
            teamId={team.id}
            teamSport={team.sport}
            editingMember={editingMember}
            onSaved={async () => {
              await loadTeam();
            }}
          />
        </>
      )}
    </div>
  );
}

export default function TeamDetailPage() {
  return (
    <AppShell>
      <Suspense fallback={<CardListSkeleton count={3} />}>
        <TeamDetailContent />
      </Suspense>
    </AppShell>
  );
}
