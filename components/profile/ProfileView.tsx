"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Award,
  Ban,
  Bookmark,
  Camera,
  Edit3,
  Film,
  Grid3X3,
  LogOut,
  Megaphone,
  MessageCircle,
  MoreHorizontal,
  Package,
  QrCode,
  ShieldCheck,
  Ticket,
  UserCheck,
  UserPlus,
  Wallet,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Avatar } from "@/components/ui/Avatar";
import { RoleBadge } from "@/components/ui/RoleBadge";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { useSavedPosts } from "@/hooks/useSavedPosts";
import { createClient } from "@/lib/supabase/client";
import { uploadMediaWithFallback } from "@/lib/upload";
import type { Post, Profile, Team } from "@/lib/types";
import { canGenerateQR, canManageStore, normalizeRole } from "@/lib/permissions";
import {
  formatTimeAgo,
  getPointsLevel,
  isSupabaseConfigured,
} from "@/lib/utils";

export function ProfileView({ profileId }: { profileId?: string }) {
  const router = useRouter();
  const { user, profile: ownProfile, refreshProfile, setWalletOpen } = useApp();
  const { showToast } = useToast();
  const { savedIds, savedPosts, toggleSave } = useSavedPosts();
  const supabase = createClient();

  const targetId = profileId || user?.id;
  const isOwn = Boolean(user && targetId === user.id);

  const [viewedProfile, setViewedProfile] = useState<Profile | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [gridTab, setGridTab] = useState<"posts" | "saved">("posts");
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followsBack, setFollowsBack] = useState(false);
  const [blockedByMe, setBlockedByMe] = useState(false);
  const [blockedByPeer, setBlockedByPeer] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmBlockOpen, setConfirmBlockOpen] = useState(false);
  const [blockPending, setBlockPending] = useState(false);
  const [openingDm, setOpeningDm] = useState(false);
  const [loading, setLoading] = useState(true);

  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [teams, setTeams] = useState<Team[]>([]);
  const [editName, setEditName] = useState("");
  const [editBio, setEditBio] = useState("");
  const [editTeamId, setEditTeamId] = useState("");
  const [editPosition, setEditPosition] = useState("MID");
  const [editShirtNumber, setEditShirtNumber] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const loadProfileData = useCallback(async () => {
    if (!targetId || !isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [
        { data: prof },
        { data: postRows },
        { count: followers },
        { count: following },
        { data: teamRows },
      ] = await Promise.all([
        supabase.from("profiles").select("*, team:teams!profiles_team_id_fkey(*)").eq("id", targetId).single(),
        supabase
          .from("posts")
          .select("*")
          .eq("author_id", targetId)
          .order("created_at", { ascending: false }),
        supabase
          .from("follows")
          .select("*", { count: "exact", head: true })
          .eq("following_id", targetId),
        supabase
          .from("follows")
          .select("*", { count: "exact", head: true })
          .eq("follower_id", targetId),
        supabase.from("teams").select("*").order("name"),
      ]);

      if (prof) {
        const p = prof as Profile;
        setViewedProfile(p);
        setEditName(p.name || "");
        setEditBio(p.bio || "");
        setEditTeamId(p.team_id || "");
        setEditPosition(p.position || "MID");
        setEditShirtNumber(
          p.shirt_number !== null && p.shirt_number !== undefined
            ? String(p.shirt_number)
            : ""
        );
      }
      setPosts((postRows as Post[]) || []);
      setFollowersCount(followers ?? 0);
      setFollowingCount(following ?? 0);
      setTeams((teamRows as Team[]) || []);

      if (user && targetId !== user.id) {
        const [{ data: followRow }, { data: followBackRow }, blockRes] =
          await Promise.all([
            supabase
              .from("follows")
              .select("follower_id")
              .eq("follower_id", user.id)
              .eq("following_id", targetId)
              .maybeSingle(),
            supabase
              .from("follows")
              .select("follower_id")
              .eq("follower_id", targetId)
              .eq("following_id", user.id)
              .maybeSingle(),
            fetch(`/api/users/${targetId}/block`).catch(() => null),
          ]);
        setIsFollowing(Boolean(followRow));
        setFollowsBack(Boolean(followBackRow));
        if (blockRes && blockRes.ok) {
          const bJson = await blockRes.json().catch(() => null);
          if (bJson?.ok) {
            setBlockedByMe(Boolean(bJson.blockedByMe));
            setBlockedByPeer(Boolean(bJson.blockedByPeer));
          }
        }
      }
    } finally {
      setLoading(false);
    }
  }, [supabase, targetId, user]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadProfileData();
    }, 0);
    return () => clearTimeout(t);
  }, [loadProfileData]);

  const handleToggleFollow = async () => {
    if (!user || !targetId || isOwn) return;
    const nextState = !isFollowing;
    setIsFollowing(nextState);
    setFollowersCount((c) => Math.max(0, c + (nextState ? 1 : -1)));

    if (nextState) {
      const { error } = await supabase.from("follows").insert({
        follower_id: user.id,
        following_id: targetId,
      });
      if (error) {
        showToast(error.message, "error");
        setIsFollowing(false);
        setFollowersCount((c) => Math.max(0, c - 1));
      } else {
        showToast(`Following ${viewedProfile?.name}`, "success");
      }
    } else {
      const { error } = await supabase
        .from("follows")
        .delete()
        .eq("follower_id", user.id)
        .eq("following_id", targetId);
      if (error) {
        showToast(error.message, "error");
        setIsFollowing(true);
        setFollowersCount((c) => c + 1);
      }
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      let avatarUrl = viewedProfile?.avatar_url || null;
      if (avatarFile) {
        if (avatarFile.size > 5 * 1024 * 1024) {
          showToast("Avatar must be under 5 MB.", "error");
          return;
        }
        const ext = avatarFile.name.split(".").pop() || "jpg";
        const path = `${user.id}/${Date.now()}.${ext}`;
        const { url, error: upErr } = await uploadMediaWithFallback(supabase, {
          bucket: "avatars",
          path,
          file: avatarFile,
          upsert: true,
        });
        if (upErr || !url) {
          showToast(upErr || "Avatar upload failed.", "error");
          return;
        }
        avatarUrl = url;
      }

      const isPlayerRole = normalizeRole(viewedProfile?.role) === "player";
      const parsedShirt =
        isPlayerRole && editShirtNumber.trim()
          ? Math.max(1, Math.min(99, Number(editShirtNumber) || 0))
          : null;

      const { error } = await supabase
        .from("profiles")
        .update({
          name: editName.trim() || "FanZone Member",
          bio: editBio.trim(),
          team_id: editTeamId || null,
          avatar_url: avatarUrl,
          ...(isPlayerRole
            ? {
                position: editPosition || "MID",
                shirt_number: parsedShirt,
              }
            : {}),
        })
        .eq("id", user.id);

      if (error) {
        showToast(error.message, "error");
        return;
      }

      showToast("Profile updated!", "success");
      setEditOpen(false);
      setAvatarFile(null);
      await Promise.all([refreshProfile(), loadProfileData()]);
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    showToast("Logged out", "info");
    router.push("/login");
    router.refresh();
  };

  const activeProfile = isOwn ? viewedProfile || ownProfile : viewedProfile;
  const level = getPointsLevel(activeProfile?.lifetime_points ?? 0);

  return (
    <AppShell>
      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-44 w-full rounded-2xl" />
          <div className="grid grid-cols-3 gap-2">
            <Skeleton className="aspect-square w-full" />
            <Skeleton className="aspect-square w-full" />
            <Skeleton className="aspect-square w-full" />
          </div>
        </div>
      ) : !activeProfile ? (
        <EmptyState
          title="Profile not found"
          description="This member profile could not be loaded."
        />
      ) : (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 shadow-xs">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <Avatar
                  src={activeProfile.avatar_url}
                  name={activeProfile.name}
                  size="xl"
                />
                <div className="min-w-0">
                  <h1 className="truncate text-lg font-black text-slate-900">
                    {activeProfile.name}
                  </h1>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <RoleBadge role={activeProfile.role} />
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                      <Award className="h-3 w-3" />
                      {level.label}
                    </span>
                  </div>
                  {activeProfile.team?.name && (
                    <p className="mt-1.5 text-xs font-bold text-[#c8102e]">
                      {activeProfile.team.name}
                    </p>
                  )}
                  {normalizeRole(activeProfile.role) === "player" &&
                    (activeProfile.position || activeProfile.shirt_number) && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {activeProfile.position && (
                          <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                            {activeProfile.position}
                          </span>
                        )}
                        {activeProfile.shirt_number !== null &&
                          activeProfile.shirt_number !== undefined && (
                            <span className="rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-extrabold text-slate-700 tabular-nums">
                              #{activeProfile.shirt_number}
                            </span>
                          )}
                      </div>
                    )}
                </div>
              </div>

              {isOwn ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Logout"
                  className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-500 hover:text-[#c8102e]"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setMenuOpen(true)}
                  aria-label="Profile options"
                  className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-500 hover:text-slate-900"
                >
                  <MoreHorizontal className="h-5 w-5" />
                </button>
              )}
            </div>

            {activeProfile.bio && (
              <p className="text-xs leading-relaxed text-slate-600">
                {activeProfile.bio}
              </p>
            )}

            <div className="grid grid-cols-3 divide-x divide-slate-200 rounded-2xl border border-slate-200 bg-slate-50 py-2.5 text-center">
              <div>
                <p className="text-base font-black text-slate-900">{posts.length}</p>
                <p className="text-[11px] text-slate-500">Posts</p>
              </div>
              <div>
                <p className="text-base font-black text-slate-900">{followersCount}</p>
                <p className="text-[11px] text-slate-500">Followers</p>
              </div>
              <div>
                <p className="text-base font-black text-slate-900">{followingCount}</p>
                <p className="text-[11px] text-slate-500">Following</p>
              </div>
            </div>

            {isOwn ? (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 text-xs font-bold text-slate-800 hover:bg-slate-200"
                >
                  <Edit3 className="h-4 w-4" />
                  Edit Profile
                </button>
                <button
                  type="button"
                  onClick={() => setWalletOpen(true)}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-[#c8102e] text-xs font-extrabold text-white hover:bg-[#a50d26]"
                >
                  <Wallet className="h-4 w-4" />
                  Wallet ({activeProfile.points_balance} pts)
                </button>
              </div>
            ) : blockedByMe ? (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-rose-800">
                  <Ban className="h-4 w-4 shrink-0 text-rose-600" />
                  <span>You blocked this user</span>
                </div>
                <button
                  type="button"
                  disabled={blockPending}
                  onClick={async () => {
                    if (!targetId) return;
                    setBlockPending(true);
                    try {
                      const res = await fetch(`/api/users/${targetId}/block`, {
                        method: "DELETE",
                      });
                      const json = await res.json();
                      if (!res.ok || !json.ok) {
                        showToast(json.error || "Could not unblock user", "error");
                        return;
                      }
                      setBlockedByMe(false);
                      showToast("User unblocked", "success");
                    } finally {
                      setBlockPending(false);
                    }
                  }}
                  className="min-h-[38px] rounded-xl border border-rose-300 bg-white px-3 text-xs font-extrabold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                >
                  {blockPending ? "..." : "Unblock"}
                </button>
              </div>
            ) : blockedByPeer ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-center text-xs font-semibold text-slate-500">
                Profile actions are unavailable for this user.
              </div>
            ) : (
              (() => {
                const viewerIsFan = normalizeRole(ownProfile?.role) === "fan";
                const targetIsFan = normalizeRole(activeProfile.role) === "fan";
                const bothFans = viewerIsFan && targetIsFan;
                const isMutualFan = bothFans && isFollowing && followsBack;
                const oneWayFan = bothFans && !isMutualFan && (isFollowing || followsBack);

                return (
                  <div className="space-y-1.5">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleToggleFollow}
                        className={`flex flex-1 min-h-[46px] items-center justify-center gap-2 rounded-2xl text-xs font-extrabold transition ${
                          isFollowing
                            ? "border border-slate-200 bg-slate-100 text-slate-800"
                            : isMutualFan
                              ? "border border-slate-200 bg-white text-slate-800 hover:border-[#c8102e]"
                              : "bg-[#c8102e] text-white hover:bg-[#a50d26]"
                        }`}
                      >
                        {isFollowing ? (
                          <>
                            <UserCheck className="h-4 w-4 text-emerald-600" />
                            Following
                          </>
                        ) : (
                          <>
                            <UserPlus className="h-4 w-4" />
                            Follow
                          </>
                        )}
                      </button>

                      {isMutualFan && (
                        <button
                          type="button"
                          disabled={openingDm}
                          onClick={async () => {
                            setOpeningDm(true);
                            try {
                              const res = await fetch("/api/chat/friend-dm", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ friend_id: activeProfile.id }),
                              });
                              const json = await res.json();
                              if (!res.ok || !json.ok) {
                                showToast(json.error || "Could not open chat", "error");
                                return;
                              }
                              router.push(`/chats/${json.roomId}`);
                            } finally {
                              setOpeningDm(false);
                            }
                          }}
                          className="flex flex-1 min-h-[46px] items-center justify-center gap-1.5 rounded-2xl bg-[#c8102e] px-4 text-xs font-extrabold text-white hover:bg-[#a50d26] disabled:opacity-50"
                        >
                          <MessageCircle className="h-4 w-4" />
                          {openingDm ? "Opening..." : "Message"}
                        </button>
                      )}

                      {normalizeRole(ownProfile?.role) === "coach" &&
                        normalizeRole(activeProfile.role) === "player" &&
                        ownProfile?.team_id &&
                        ownProfile.team_id === activeProfile.team_id && (
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await fetch("/api/chat/dm", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ player_id: activeProfile.id }),
                              });
                              const json = await res.json();
                              if (!res.ok || !json.ok) {
                                showToast(json.error || "Could not open DM", "error");
                                return;
                              }
                              router.push(`/chats/${json.room_id}`);
                            }}
                            className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 text-xs font-extrabold text-slate-800 hover:border-[#c8102e]"
                          >
                            <MessageCircle className="h-4 w-4 text-[#c8102e]" />
                            Message
                          </button>
                        )}
                    </div>
                    {oneWayFan && (
                      <p className="text-center text-[11px] font-medium text-slate-500">
                        Follow each other to message
                      </p>
                    )}
                  </div>
                );
              })()
            )}

            {isOwn && (
              <div className="flex flex-wrap gap-2 pt-1">
                <Link
                  href="/ads/mine"
                  className="flex flex-1 min-w-[100px] min-h-[42px] items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 hover:text-slate-900"
                >
                  <Megaphone className="h-4 w-4 text-[#c8102e]" />
                  My Ads
                </Link>
                <Link
                  href="/tickets"
                  className="flex flex-1 min-w-[100px] min-h-[42px] items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 hover:text-slate-900"
                >
                  <Ticket className="h-4 w-4 text-[#c8102e]" />
                  My Tickets
                </Link>
                <Link
                  href="/store/orders"
                  className="flex flex-1 min-w-[100px] min-h-[42px] items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 hover:text-slate-900"
                >
                  <Package className="h-4 w-4 text-[#c8102e]" />
                  My Orders
                </Link>
                {canGenerateQR(activeProfile.role) && (
                  <Link
                    href="/admin/qr"
                    className="flex flex-1 min-w-[110px] min-h-[42px] items-center justify-center gap-1.5 rounded-2xl border border-purple-200 bg-purple-50 px-3 text-xs font-bold text-purple-700"
                  >
                    <QrCode className="h-4 w-4" />
                    Generate QR
                  </Link>
                )}
                {canManageStore(activeProfile.role) && (
                  <Link
                    href="/store/manage"
                    className="flex flex-1 min-w-[110px] min-h-[42px] items-center justify-center gap-1.5 rounded-2xl border border-purple-200 bg-purple-50 px-3 text-xs font-bold text-purple-700"
                  >
                    <Package className="h-4 w-4" />
                    Manage Products
                  </Link>
                )}
              </div>
            )}
          </div>

          <section className="space-y-2.5">
            {isOwn ? (
              <div className="grid grid-cols-2 rounded-2xl border border-slate-200 bg-white p-1 shadow-xs">
                <button
                  type="button"
                  onClick={() => setGridTab("posts")}
                  className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition ${
                    gridTab === "posts"
                      ? "bg-[#c8102e] text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Grid3X3 className="h-3.5 w-3.5" />
                  Posts &amp; Reels ({posts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setGridTab("saved")}
                  className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition ${
                    gridTab === "saved"
                      ? "bg-[#c8102e] text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Bookmark className="h-3.5 w-3.5" />
                  Saved ({savedPosts.length})
                </button>
              </div>
            ) : (
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Posts &amp; Reels ({posts.length})
              </h2>
            )}

            {(() => {
              const activeItems = isOwn && gridTab === "saved" ? savedPosts : posts;
              const showingSaved = isOwn && gridTab === "saved";

              if (activeItems.length === 0) {
                return (
                  <EmptyState
                    icon={showingSaved ? <Bookmark className="h-5 w-5" /> : undefined}
                    title={showingSaved ? "No saved posts or reels" : "No posts yet"}
                    description={
                      showingSaved
                        ? "Tap the bookmark icon on any post or reel to save it here."
                        : isOwn
                          ? "Share a matchday post or reel to show it here!"
                          : "This member hasn't posted yet."
                    }
                  />
                );
              }

              return (
                <div className="grid grid-cols-3 gap-1.5">
                  {activeItems.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedPost(p)}
                      className="relative aspect-square overflow-hidden rounded-2xl border border-slate-200 bg-white text-left"
                    >
                      {p.media_type === "image" && p.media_url ? (
                        <img
                          src={p.media_url}
                          alt={p.body || "Post"}
                          className="h-full w-full object-cover"
                        />
                      ) : p.media_type === "video" && p.media_url ? (
                        <div className="relative h-full w-full bg-black">
                          <video
                            src={p.media_url}
                            muted
                            playsInline
                            preload="metadata"
                            className="h-full w-full object-cover"
                          />
                          <Film className="absolute right-1.5 top-1.5 h-4 w-4 text-white drop-shadow" />
                        </div>
                      ) : (
                        <div className="flex h-full items-center justify-center p-2 text-[10px] leading-tight text-slate-700 line-clamp-4">
                          {p.body}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              );
            })()}
          </section>
        </div>
      )}

      <BottomSheet
        open={Boolean(selectedPost)}
        onClose={() => setSelectedPost(null)}
        title={selectedPost?.is_reel ? "Reel" : "Post"}
      >
        {selectedPost && (
          <div className="space-y-3">
            {selectedPost.media_url && selectedPost.media_type === "image" && (
              <img
                src={selectedPost.media_url}
                alt={selectedPost.body || "Post"}
                className="w-full rounded-2xl object-cover"
              />
            )}
            {selectedPost.media_url && selectedPost.media_type === "video" && (
              <video
                src={selectedPost.media_url}
                controls
                playsInline
                className="w-full rounded-2xl bg-black"
              />
            )}
            {selectedPost.body && (
              <p className="text-sm text-slate-800">{selectedPost.body}</p>
            )}
            <div className="flex items-center justify-between pt-1">
              <p className="text-xs text-slate-400">
                {formatTimeAgo(selectedPost.created_at)}
              </p>
              <button
                type="button"
                onClick={() => void toggleSave(selectedPost)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
                  savedIds.has(selectedPost.id)
                    ? "border-[#c8102e] bg-red-50 text-[#c8102e]"
                    : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
              >
                <Bookmark
                  className={`h-3.5 w-3.5 ${
                    savedIds.has(selectedPost.id) ? "fill-[#c8102e] text-[#c8102e]" : ""
                  }`}
                />
                {savedIds.has(selectedPost.id) ? "Saved" : "Save"}
              </button>
            </div>
          </div>
        )}
      </BottomSheet>

      <BottomSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Profile"
      >
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="flex items-center gap-3">
            <Avatar
              src={
                avatarFile
                  ? URL.createObjectURL(avatarFile)
                  : activeProfile?.avatar_url
              }
              name={editName}
              size="lg"
            />
            <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-2xl border border-slate-200 bg-slate-100 px-3.5 text-xs font-bold text-slate-800">
              <Camera className="h-4 w-4 text-[#c8102e]" />
              Change Avatar
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}
                className="sr-only"
              />
            </label>
          </div>

          <div>
            <label htmlFor="edit-name" className="mb-1 block text-xs font-semibold text-slate-600">
              Display Name
            </label>
            <input
              id="edit-name"
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="edit-team" className="mb-1 block text-xs font-semibold text-slate-600">
              Favorite Team
            </label>
            <select
              id="edit-team"
              value={editTeamId}
              onChange={(e) => setEditTeamId(e.target.value)}
              className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
            >
              <option value="">None</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          {normalizeRole(activeProfile?.role) === "player" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-position" className="mb-1 block text-xs font-semibold text-slate-600">
                  Position
                </label>
                <select
                  id="edit-position"
                  value={editPosition}
                  onChange={(e) => setEditPosition(e.target.value)}
                  className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
                >
                  <option value="GK">GK</option>
                  <option value="DEF">DEF</option>
                  <option value="MID">MID</option>
                  <option value="FWD">FWD</option>
                </select>
              </div>
              <div>
                <label htmlFor="edit-shirt" className="mb-1 block text-xs font-semibold text-slate-600">
                  Shirt #
                </label>
                <input
                  id="edit-shirt"
                  type="number"
                  min={1}
                  max={99}
                  value={editShirtNumber}
                  onChange={(e) => setEditShirtNumber(e.target.value)}
                  placeholder="e.g. 9"
                  className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="edit-bio" className="mb-1 block text-xs font-semibold text-slate-600">
              Bio
            </label>
            <textarea
              id="edit-bio"
              rows={3}
              value={editBio}
              onChange={(e) => setEditBio(e.target.value)}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[48px] rounded-2xl bg-[#c8102e] text-sm font-extrabold text-white hover:bg-[#a50d26] disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </form>
      </BottomSheet>

      <BottomSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Member Options"
      >
        <div className="space-y-2 pb-2">
          {blockedByMe ? (
            <button
              type="button"
              disabled={blockPending}
              onClick={async () => {
                if (!targetId) return;
                setBlockPending(true);
                try {
                  const res = await fetch(`/api/users/${targetId}/block`, {
                    method: "DELETE",
                  });
                  const json = await res.json();
                  if (!res.ok || !json.ok) {
                    showToast(json.error || "Could not unblock", "error");
                    return;
                  }
                  setBlockedByMe(false);
                  setMenuOpen(false);
                  showToast("User unblocked", "success");
                } finally {
                  setBlockPending(false);
                }
              }}
              className="flex w-full min-h-[48px] items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50"
            >
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Unblock {activeProfile?.name || "user"}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setConfirmBlockOpen(true);
              }}
              className="flex w-full min-h-[48px] items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 text-sm font-bold text-rose-700 hover:bg-rose-100"
            >
              <Ban className="h-4 w-4" />
              Block user
            </button>
          )}
        </div>
      </BottomSheet>

      <BottomSheet
        open={confirmBlockOpen}
        onClose={() => setConfirmBlockOpen(false)}
        title={`Block ${activeProfile?.name || "user"}?`}
      >
        <div className="space-y-4 pb-2">
          <p className="text-sm text-slate-600 leading-relaxed">
            Blocked people can&apos;t message you and won&apos;t see your posts.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmBlockOpen(false)}
              className="flex-1 min-h-[46px] rounded-2xl border border-slate-200 bg-white text-sm font-bold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={blockPending}
              onClick={async () => {
                if (!targetId) return;
                setBlockPending(true);
                try {
                  const res = await fetch(`/api/users/${targetId}/block`, {
                    method: "POST",
                  });
                  const json = await res.json();
                  if (!res.ok || !json.ok) {
                    showToast(json.error || "Failed to block user", "error");
                    return;
                  }
                  setBlockedByMe(true);
                  setIsFollowing(false);
                  setFollowsBack(false);
                  setConfirmBlockOpen(false);
                  showToast(`Blocked ${activeProfile?.name || "user"}`, "info");
                  await loadProfileData();
                } finally {
                  setBlockPending(false);
                }
              }}
              className="flex-1 min-h-[46px] rounded-2xl bg-[#c8102e] text-sm font-extrabold text-white hover:bg-[#a50d26] disabled:opacity-50"
            >
              {blockPending ? "Blocking..." : "Block"}
            </button>
          </div>
        </div>
      </BottomSheet>
    </AppShell>
  );
}
