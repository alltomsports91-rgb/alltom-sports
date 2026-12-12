"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Award,
  Camera,
  Edit3,
  Film,
  LogOut,
  Package,
  QrCode,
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
import { createClient } from "@/lib/supabase/client";
import type { Post, Profile, Team } from "@/lib/types";
import {
  formatTimeAgo,
  getPointsLevel,
  isAdminRole,
  isSupabaseConfigured,
} from "@/lib/utils";

export function ProfileView({ profileId }: { profileId?: string }) {
  const router = useRouter();
  const { user, profile: ownProfile, refreshProfile, setWalletOpen } = useApp();
  const { showToast } = useToast();
  const supabase = createClient();

  const targetId = profileId || user?.id;
  const isOwn = Boolean(user && targetId === user.id);

  const [viewedProfile, setViewedProfile] = useState<Profile | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [isFollowing, setIsFollowing] = useState(false);
  const [loading, setLoading] = useState(true);

  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [teams, setTeams] = useState<Team[]>([]);
  const [editName, setEditName] = useState("");
  const [editBio, setEditBio] = useState("");
  const [editTeamId, setEditTeamId] = useState("");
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
        supabase.from("profiles").select("*, team:teams(*)").eq("id", targetId).single(),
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
      }
      setPosts((postRows as Post[]) || []);
      setFollowersCount(followers ?? 0);
      setFollowingCount(following ?? 0);
      setTeams((teamRows as Team[]) || []);

      if (user && targetId !== user.id) {
        const { data: followRow } = await supabase
          .from("follows")
          .select("follower_id")
          .eq("follower_id", user.id)
          .eq("following_id", targetId)
          .maybeSingle();
        setIsFollowing(Boolean(followRow));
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
        const { error: upErr } = await supabase.storage
          .from("avatars")
          .upload(path, avatarFile, { upsert: true });
        if (upErr) {
          showToast(upErr.message, "error");
          return;
        }
        const { data: pub } = supabase.storage.from("avatars").getPublicUrl(path);
        avatarUrl = pub.publicUrl;
      }

      const { error } = await supabase
        .from("profiles")
        .update({
          name: editName.trim() || "FanZone Member",
          bio: editBio.trim(),
          team_id: editTeamId || null,
          avatar_url: avatarUrl,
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
          <Skeleton className="h-44 w-full rounded-3xl" />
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
          {/* Profile Card */}
          <div className="rounded-3xl border border-slate-800 bg-[#101726] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <Avatar
                  src={activeProfile.avatar_url}
                  name={activeProfile.name}
                  size="xl"
                />
                <div className="min-w-0">
                  <h1 className="truncate text-lg font-extrabold text-white">
                    {activeProfile.name}
                  </h1>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <RoleBadge role={activeProfile.role} />
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${level.colorClass}`}
                    >
                      <Award className="h-3 w-3" />
                      {level.label}
                    </span>
                  </div>
                  {activeProfile.team?.name && (
                    <p className="mt-1.5 text-xs font-semibold text-emerald-400">
                      {activeProfile.team.name}
                    </p>
                  )}
                </div>
              </div>

              {isOwn && (
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Logout"
                  className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-800 bg-[#070b14] text-slate-400 hover:text-rose-400"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              )}
            </div>

            {activeProfile.bio && (
              <p className="text-xs leading-relaxed text-slate-300">
                {activeProfile.bio}
              </p>
            )}

            {/* Counts */}
            <div className="grid grid-cols-3 divide-x divide-slate-800 rounded-2xl border border-slate-800/80 bg-[#070b14] py-2.5 text-center">
              <div>
                <p className="text-base font-black text-white">{posts.length}</p>
                <p className="text-[11px] text-slate-400">Posts</p>
              </div>
              <div>
                <p className="text-base font-black text-white">{followersCount}</p>
                <p className="text-[11px] text-slate-400">Followers</p>
              </div>
              <div>
                <p className="text-base font-black text-white">{followingCount}</p>
                <p className="text-[11px] text-slate-400">Following</p>
              </div>
            </div>

            {/* Action Buttons */}
            {isOwn ? (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-slate-700 bg-slate-800 text-xs font-bold text-white hover:bg-slate-700"
                >
                  <Edit3 className="h-4 w-4" />
                  Edit Profile
                </button>
                <button
                  type="button"
                  onClick={() => setWalletOpen(true)}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-emerald-500 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
                >
                  <Wallet className="h-4 w-4" />
                  Wallet ({activeProfile.points_balance} pts)
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleToggleFollow}
                className={`flex w-full min-h-[46px] items-center justify-center gap-2 rounded-2xl text-xs font-extrabold transition ${
                  isFollowing
                    ? "border border-slate-700 bg-slate-800 text-white"
                    : "bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                }`}
              >
                {isFollowing ? (
                  <>
                    <UserCheck className="h-4 w-4 text-emerald-400" />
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

            {/* Quick shortcuts on own profile */}
            {isOwn && (
              <div className="flex gap-2 pt-1">
                <Link
                  href="/store/orders"
                  className="flex flex-1 min-h-[42px] items-center justify-center gap-1.5 rounded-2xl border border-slate-800 bg-[#070b14] text-xs font-semibold text-slate-300 hover:text-white"
                >
                  <Package className="h-4 w-4 text-emerald-400" />
                  My Orders
                </Link>
                {isAdminRole(activeProfile.role) && (
                  <Link
                    href="/admin/qr"
                    className="flex flex-1 min-h-[42px] items-center justify-center gap-1.5 rounded-2xl border border-orange-500/30 bg-orange-950/20 text-xs font-semibold text-orange-300"
                  >
                    <QrCode className="h-4 w-4" />
                    Admin QR
                  </Link>
                )}
              </div>
            )}
          </div>

          {/* Posts & Reels Grid */}
          <section className="space-y-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Posts & Reels ({posts.length})
            </h2>
            {posts.length === 0 ? (
              <EmptyState
                title="No posts yet"
                description={
                  isOwn
                    ? "Share a matchday post or reel to show it here!"
                    : "This member hasn't posted yet."
                }
              />
            ) : (
              <div className="grid grid-cols-3 gap-1.5">
                {posts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPost(p)}
                    className="relative aspect-square overflow-hidden rounded-2xl border border-slate-800 bg-[#101726] text-left"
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
                      <div className="flex h-full items-center justify-center p-2 text-[10px] leading-tight text-slate-300 line-clamp-4">
                        {p.body}
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Post Preview Sheet */}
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
              <p className="text-sm text-slate-200">{selectedPost.body}</p>
            )}
            <p className="text-xs text-slate-500">
              {formatTimeAgo(selectedPost.created_at)}
            </p>
          </div>
        )}
      </BottomSheet>

      {/* Edit Profile Sheet */}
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
            <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-2xl border border-slate-700 bg-slate-800 px-3.5 text-xs font-bold text-white">
              <Camera className="h-4 w-4 text-emerald-400" />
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
            <label htmlFor="edit-name" className="mb-1 block text-xs text-slate-400">
              Display Name
            </label>
            <input
              id="edit-name"
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-3.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="edit-team" className="mb-1 block text-xs text-slate-400">
              Favorite Team
            </label>
            <select
              id="edit-team"
              value={editTeamId}
              onChange={(e) => setEditTeamId(e.target.value)}
              className="w-full min-h-[44px] rounded-2xl border border-slate-700 bg-[#070b14] px-3.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
            >
              <option value="">None</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="edit-bio" className="mb-1 block text-xs text-slate-400">
              Bio
            </label>
            <textarea
              id="edit-bio"
              rows={3}
              value={editBio}
              onChange={(e) => setEditBio(e.target.value)}
              className="w-full rounded-2xl border border-slate-700 bg-[#070b14] p-3 text-sm text-white focus:border-emerald-400 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[48px] rounded-2xl bg-emerald-500 text-sm font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </form>
      </BottomSheet>
    </AppShell>
  );
}
