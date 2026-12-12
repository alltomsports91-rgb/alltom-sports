"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, Camera, Search, Shield, UserCheck, Users } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Avatar } from "@/components/ui/Avatar";
import { RoleBadge } from "@/components/ui/RoleBadge";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import { uploadMediaWithFallback } from "@/lib/upload";
import {
  ALL_SPORTS,
  getSportPositions,
  getSportStaffRoles,
  normalizeSportKey,
  TEAM_DESIGNATIONS,
} from "@/lib/sports";
import type {
  Organization,
  Team,
  TeamDesignation,
  TeamMemberType,
  TeamRosterMember,
  UserRole,
} from "@/lib/types";

interface SearchUserRow {
  id: string;
  name: string;
  avatar_url: string | null;
  role: UserRole;
}

export function TeamFormSheet({
  open,
  onClose,
  mode,
  initialTeam,
  organizations,
  viewerRole,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  mode: "create" | "edit";
  initialTeam?: Team | null;
  organizations: Organization[];
  viewerRole: UserRole;
  onSaved: (teamId?: string) => void | Promise<void>;
}) {
  const { showToast } = useToast();
  const supabase = createClient();

  const [name, setName] = useState("");
  const [sport, setSport] = useState("football");
  const [orgId, setOrgId] = useState("");
  const [newOrgName, setNewOrgName] = useState("");
  const [description, setDescription] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [coachQuery, setCoachQuery] = useState("");
  const [coachResults, setCoachResults] = useState<SearchUserRow[]>([]);
  const [selectedCoach, setSelectedCoach] = useState<SearchUserRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      setErrorMsg(null);
      setLogoFile(null);
      setNewOrgName("");
      setCoachQuery("");
      setCoachResults([]);
      setSelectedCoach(null);
      if (mode === "edit" && initialTeam) {
        setName(initialTeam.name || "");
        setSport(normalizeSportKey(initialTeam.sport));
        setOrgId(initialTeam.organization_id || organizations[0]?.id || "");
        setDescription(initialTeam.description || "");
        setLogoUrl(initialTeam.logo_url || "");
      } else {
        setName("");
        setSport("football");
        setOrgId(organizations[0]?.id || "");
        setDescription("");
        setLogoUrl("");
      }
    }, 0);
    return () => clearTimeout(t);
  }, [initialTeam, mode, open, organizations]);

  useEffect(() => {
    if (!open || mode !== "create" || viewerRole !== "organizer") return;
    if (coachQuery.trim().length < 2) {
      const t = setTimeout(() => setCoachResults([]), 0);
      return () => clearTimeout(t);
    }
    const timer = setTimeout(async () => {
      const res = await fetch(
        `/api/users/search?q=${encodeURIComponent(coachQuery.trim())}&role=coach`
      ).catch(() => null);
      if (res?.ok) {
        const json = await res.json().catch(() => null);
        setCoachResults((json?.users as SearchUserRow[]) || []);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [coachQuery, mode, open, viewerRole]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!name.trim()) {
      setErrorMsg("Team name is required.");
      return;
    }

    setSaving(true);
    try {
      let finalLogoUrl = logoUrl.trim();
      if (logoFile) {
        if (logoFile.size > 5 * 1024 * 1024) {
          setErrorMsg("Logo image must be under 5 MB.");
          return;
        }
        const ext = logoFile.name.split(".").pop() || "png";
        const path = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
        const { url, error: upErr } = await uploadMediaWithFallback(supabase, {
          bucket: "teams",
          path,
          file: logoFile,
          upsert: true,
        });
        if (upErr || !url) {
          setErrorMsg(`Logo upload failed: ${upErr || "Unknown error"}`);
          return;
        }
        finalLogoUrl = url;
      }

      const payload: Record<string, unknown> = {
        name: name.trim(),
        sport,
        description: description.trim() || null,
        logo_url: finalLogoUrl || null,
      };

      if (viewerRole === "organizer" && orgId === "__new__") {
        if (!newOrgName.trim()) {
          setErrorMsg("Enter the new organization name.");
          return;
        }
        payload.new_organization_name = newOrgName.trim();
      } else if (orgId && orgId !== "__new__") {
        payload.organization_id = orgId;
      }

      if (mode === "create" && viewerRole === "organizer" && selectedCoach) {
        payload.coach_user_id = selectedCoach.id;
      }

      const url =
        mode === "edit" && initialTeam ? `/api/teams/${initialTeam.id}` : "/api/teams";
      const method = mode === "edit" ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setErrorMsg(json?.error || "Could not save team.");
        return;
      }

      showToast(mode === "edit" ? "Team updated!" : "Team created!", "success");
      onClose();
      await onSaved(json.team?.id);
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={mode === "edit" ? "Edit Team" : "Create New Team"}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
            {logoFile ? (
              <img
                src={URL.createObjectURL(logoFile)}
                alt="Team preview"
                className="h-full w-full object-cover"
              />
            ) : logoUrl ? (
              <img src={logoUrl} alt="Team logo" className="h-full w-full object-contain" />
            ) : (
              <Shield className="h-6 w-6 text-[#c8102e]" />
            )}
          </div>
          <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-100">
            <Camera className="h-4 w-4 text-[#c8102e]" />
            Upload Team Logo
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setLogoFile(e.target.files?.[0] || null)}
              className="sr-only"
            />
          </label>
        </div>

        <div>
          <label htmlFor="team-name" className="mb-1 block text-xs font-bold text-slate-700">
            Team Name *
          </label>
          <input
            id="team-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Apex Thunder XI"
            className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="team-sport" className="mb-1 block text-xs font-bold text-slate-700">
              Sport *
            </label>
            <select
              id="team-sport"
              value={sport}
              onChange={(e) => setSport(e.target.value)}
              className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
            >
              {ALL_SPORTS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="team-org" className="mb-1 block text-xs font-bold text-slate-700">
              Organization
            </label>
            <select
              id="team-org"
              value={orgId}
              onChange={(e) => setOrgId(e.target.value)}
              className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
            >
              {organizations.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
              {viewerRole === "organizer" && (
                <option value="__new__">+ New organization...</option>
              )}
            </select>
          </div>
        </div>

        {viewerRole === "organizer" && orgId === "__new__" && (
          <div>
            <label htmlFor="new-org" className="mb-1 block text-xs font-bold text-slate-700">
              New Organization Name
            </label>
            <input
              id="new-org"
              type="text"
              required
              value={newOrgName}
              onChange={(e) => setNewOrgName(e.target.value)}
              placeholder="e.g. City Sports League"
              className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
            />
          </div>
        )}

        {mode === "create" && viewerRole === "organizer" && (
          <div className="space-y-1.5">
            <label htmlFor="assign-coach" className="block text-xs font-bold text-slate-700">
              Assign Coach (Optional)
            </label>
            {selectedCoach ? (
              <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs">
                <span className="font-bold text-emerald-900">{selectedCoach.name}</span>
                <button
                  type="button"
                  onClick={() => setSelectedCoach(null)}
                  className="font-bold text-[#c8102e]"
                >
                  Change
                </button>
              </div>
            ) : (
              <>
                <input
                  id="assign-coach"
                  type="text"
                  value={coachQuery}
                  onChange={(e) => setCoachQuery(e.target.value)}
                  placeholder="Type coach name (min 2 chars)..."
                  className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
                />
                {coachResults.length > 0 && (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white max-h-36 overflow-y-auto">
                    {coachResults.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setSelectedCoach(c);
                          setCoachQuery("");
                          setCoachResults([]);
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-slate-50"
                      >
                        <Avatar src={c.avatar_url} name={c.name} size="xs" />
                        <span className="font-bold text-slate-800">{c.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        <div>
          <label htmlFor="team-desc" className="mb-1 block text-xs font-bold text-slate-700">
            Description (Optional)
          </label>
          <textarea
            id="team-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Club division, home ground, or training focus"
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
          />
        </div>

        {errorMsg && (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
            {errorMsg}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full min-h-[48px] rounded-2xl bg-[#c8102e] text-sm font-extrabold text-white hover:bg-[#a50d26] disabled:opacity-50"
        >
          {saving ? "Saving..." : mode === "edit" ? "Save Team Changes" : "Create Team"}
        </button>
      </form>
    </BottomSheet>
  );
}

export function MemberFormSheet({
  open,
  onClose,
  teamId,
  teamSport,
  editingMember,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  teamId: string;
  teamSport: string;
  editingMember?: TeamRosterMember | null;
  onSaved: () => void | Promise<void>;
}) {
  const { showToast } = useToast();
  const isEdit = Boolean(editingMember);

  const [sourceKind, setSourceKind] = useState<"registered" | "guest">("registered");
  const [userQuery, setUserQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchUserRow[]>([]);
  const [selectedUser, setSelectedUser] = useState<SearchUserRow | null>(null);
  const [guestName, setGuestName] = useState("");

  const [memberType, setMemberType] = useState<TeamMemberType>("player");
  const [jerseyNumber, setJerseyNumber] = useState("");
  const [position, setPosition] = useState("");
  const [designation, setDesignation] = useState<TeamDesignation | "">("");

  const [replaceConfirmHolder, setReplaceConfirmHolder] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const sportPositions = getSportPositions(teamSport);
  const sportStaff = getSportStaffRoles(teamSport);
  const roleOptions = memberType === "player" ? sportPositions : sportStaff;

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      setErrorMsg(null);
      setReplaceConfirmHolder(null);
      setUserQuery("");
      setSearchResults([]);
      if (editingMember) {
        setMemberType(editingMember.member_type);
        setJerseyNumber(
          editingMember.jersey_number !== null && editingMember.jersey_number !== undefined
            ? String(editingMember.jersey_number)
            : ""
        );
        setPosition(
          editingMember.position ||
            (editingMember.member_type === "player"
              ? getSportPositions(teamSport)[0]
              : getSportStaffRoles(teamSport)[0]) ||
            ""
        );
        setDesignation(editingMember.designation || "");
      } else {
        setSourceKind("registered");
        setSelectedUser(null);
        setGuestName("");
        setMemberType("player");
        setJerseyNumber("");
        setPosition(getSportPositions(teamSport)[0] || "");
        setDesignation("");
      }
    }, 0);
    return () => clearTimeout(t);
  }, [editingMember, open, teamSport]);

  useEffect(() => {
    if (!open || isEdit || sourceKind !== "registered") return;
    if (userQuery.trim().length < 2) {
      const t = setTimeout(() => setSearchResults([]), 0);
      return () => clearTimeout(t);
    }
    const timer = setTimeout(async () => {
      const roleParam = memberType === "coach" ? "coach" : memberType === "player" ? "player" : "";
      const params = new URLSearchParams({
        q: userQuery.trim(),
        exclude_team: teamId,
      });
      if (roleParam) params.set("role", roleParam);

      const res = await fetch(`/api/users/search?${params.toString()}`).catch(() => null);
      if (res?.ok) {
        const json = await res.json().catch(() => null);
        setSearchResults((json?.users as SearchUserRow[]) || []);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [isEdit, memberType, open, sourceKind, teamId, userQuery]);

  const handleMemberTypeChange = (nextType: TeamMemberType) => {
    setMemberType(nextType);
    const nextList = nextType === "player" ? sportPositions : sportStaff;
    setPosition(nextList[0] || "");
    if (nextType !== "player") {
      setJerseyNumber("");
      setDesignation("");
    }
  };

  const submitForm = async (replaceDesignation = false) => {
    setErrorMsg(null);
    if (!isEdit) {
      if (sourceKind === "registered" && !selectedUser) {
        setErrorMsg("Search and select a registered user first.");
        return;
      }
      if (sourceKind === "guest" && !guestName.trim()) {
        setErrorMsg("Enter the guest player's full name.");
        return;
      }
    }

    if (memberType === "player") {
      const n = Number(jerseyNumber);
      if (jerseyNumber.trim() === "" || !Number.isInteger(n) || n < 0 || n > 99) {
        setErrorMsg("Enter a valid jersey number between 0 and 99.");
        return;
      }
    }

    setSaving(true);
    try {
      const url = isEdit
        ? `/api/teams/${teamId}/members/${editingMember!.id}`
        : `/api/teams/${teamId}/members`;
      const method = isEdit ? "PATCH" : "POST";

      const payload: Record<string, unknown> = {
        member_type: memberType,
        jersey_number: memberType === "player" ? Number(jerseyNumber) : null,
        position,
        designation: memberType === "player" ? designation || null : null,
        replace_designation: replaceDesignation,
      };
      if (!isEdit) {
        if (sourceKind === "registered" && selectedUser) {
          payload.user_id = selectedUser.id;
        } else {
          payload.guest_name = guestName.trim();
        }
      }

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);

      if (res.status === 409 && json?.code === "DESIGNATION_EXISTS") {
        setReplaceConfirmHolder(json.holderName || "Current holder");
        return;
      }

      if (!res.ok || !json?.ok) {
        setErrorMsg(json?.error || "Could not save team member.");
        return;
      }

      showToast(isEdit ? "Roster member updated!" : "Added to team roster!", "success");
      onClose();
      await onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={isEdit ? `Edit ${editingMember?.full_name}` : "Add Member to Team"}
    >
      <div className="space-y-4">
        {!isEdit && (
          <div className="grid grid-cols-2 rounded-2xl border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setSourceKind("registered")}
              className={`min-h-[40px] rounded-xl text-xs font-extrabold transition ${
                sourceKind === "registered"
                  ? "bg-white text-[#c8102e] shadow-xs"
                  : "text-slate-600"
              }`}
            >
              Registered user
            </button>
            <button
              type="button"
              onClick={() => setSourceKind("guest")}
              className={`min-h-[40px] rounded-xl text-xs font-extrabold transition ${
                sourceKind === "guest"
                  ? "bg-white text-[#c8102e] shadow-xs"
                  : "text-slate-600"
              }`}
            >
              Guest player
            </button>
          </div>
        )}

        <div>
          <p className="mb-1.5 text-xs font-bold text-slate-700">Member Type</p>
          <div className="grid grid-cols-3 gap-2">
            {(["player", "coach", "staff"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => handleMemberTypeChange(t)}
                className={`min-h-[42px] rounded-xl border text-xs font-bold capitalize transition ${
                  memberType === t
                    ? "border-[#c8102e] bg-red-50 text-[#c8102e]"
                    : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {!isEdit && sourceKind === "registered" && (
          <div className="space-y-2">
            <label htmlFor="member-user-search" className="block text-xs font-bold text-slate-700">
              Search Registered {memberType === "coach" ? "Coaches" : "Players"}
            </label>
            {selectedUser ? (
              <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <Avatar src={selectedUser.avatar_url} name={selectedUser.name} size="sm" />
                  <div>
                    <p className="text-xs font-bold text-slate-900">{selectedUser.name}</p>
                    <RoleBadge role={selectedUser.role} />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedUser(null)}
                  className="text-xs font-bold text-[#c8102e]"
                >
                  Change
                </button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="member-user-search"
                    type="text"
                    value={userQuery}
                    onChange={(e) => setUserQuery(e.target.value)}
                    placeholder="Type at least 2 characters..."
                    className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 pl-10 pr-3.5 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
                  />
                </div>
                {userQuery.trim().length >= 2 && (
                  <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white max-h-44 overflow-y-auto">
                    {searchResults.length === 0 ? (
                      <p className="px-3 py-3 text-center text-xs text-slate-500">
                        No eligible users found.
                      </p>
                    ) : (
                      searchResults.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => {
                            setSelectedUser(u);
                            setUserQuery("");
                          }}
                          className="flex w-full min-h-[48px] items-center gap-2.5 px-3 py-2 text-left hover:bg-slate-50"
                        >
                          <Avatar src={u.avatar_url} name={u.name} size="sm" />
                          <span className="text-xs font-bold text-slate-900 flex-1 truncate">
                            {u.name}
                          </span>
                          <RoleBadge role={u.role} />
                        </button>
                      ))
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {!isEdit && sourceKind === "guest" && (
          <div>
            <label htmlFor="guest-name" className="mb-1 block text-xs font-bold text-slate-700">
              Full Name (Guest) *
            </label>
            <input
              id="guest-name"
              type="text"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="e.g. Vikram Rao"
              className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
            />
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          {memberType === "player" && (
            <div>
              <label htmlFor="jersey-num" className="mb-1 block text-xs font-bold text-slate-700">
                Jersey # (0–99) *
              </label>
              <input
                id="jersey-num"
                type="number"
                min={0}
                max={99}
                value={jerseyNumber}
                onChange={(e) => setJerseyNumber(e.target.value)}
                placeholder="e.g. 10"
                className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-bold text-slate-900 tabular-nums focus:border-[#c8102e] focus:outline-none"
              />
            </div>
          )}

          <div className={memberType === "player" ? "" : "col-span-2"}>
            <label htmlFor="member-pos" className="mb-1 block text-xs font-bold text-slate-700">
              {memberType === "player" ? "Position *" : "Staff Role *"}
            </label>
            <select
              id="member-pos"
              value={position}
              onChange={(e) => setPosition(e.target.value)}
              className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
            >
              {roleOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        </div>

        {memberType === "player" && (
          <div>
            <label htmlFor="member-desig" className="mb-1 block text-xs font-bold text-slate-700">
              Designation
            </label>
            <select
              id="member-desig"
              value={designation}
              onChange={(e) => setDesignation(e.target.value as TeamDesignation | "")}
              className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
            >
              {TEAM_DESIGNATIONS.map((d) => (
                <option key={d.label} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {replaceConfirmHolder && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 space-y-2.5 text-xs text-amber-900">
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
              <p>
                <span className="font-bold">{replaceConfirmHolder}</span> already holds this
                designation. Replace them?
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setReplaceConfirmHolder(null)}
                className="flex-1 min-h-[38px] rounded-xl border border-amber-300 bg-white font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void submitForm(true)}
                className="flex-1 min-h-[38px] rounded-xl bg-[#c8102e] font-bold text-white"
              >
                Replace &amp; Save
              </button>
            </div>
          </div>
        )}

        {errorMsg && (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
            {errorMsg}
          </p>
        )}

        {!replaceConfirmHolder && (
          <button
            type="button"
            disabled={saving}
            onClick={() => void submitForm(false)}
            className="flex w-full min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#c8102e] text-sm font-extrabold text-white hover:bg-[#a50d26] disabled:opacity-50"
          >
            {isEdit ? <UserCheck className="h-4 w-4" /> : <Users className="h-4 w-4" />}
            {saving ? "Saving..." : isEdit ? "Save Changes" : "Add to Roster"}
          </button>
        )}
      </div>
    </BottomSheet>
  );
}
