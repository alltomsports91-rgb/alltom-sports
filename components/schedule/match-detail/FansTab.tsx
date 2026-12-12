"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Award, Camera, MessageCircle, Send, Star, Trash2 } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { RoleBadge } from "@/components/ui/RoleBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import { formatTimeAgo } from "@/lib/utils";
import type {
  Match,
  MatchComment,
  MatchRating,
  MatchVote,
  PlayerStat,
  Post,
} from "@/lib/types";

interface FansTabProps {
  match: Match;
  playerStats: PlayerStat[];
  ratings: MatchRating[];
  votes: MatchVote[];
  moments: Post[];
  comments: MatchComment[];
  isAdmin: boolean;
  onRefresh: () => Promise<void>;
}

export function FansTab({
  match,
  playerStats,
  ratings,
  votes,
  moments,
  comments,
  isAdmin,
  onRefresh,
}: FansTabProps) {
  const { user, refreshProfile } = useApp();
  const { showToast } = useToast();
  const supabase = createClient();

  const isCompleted = match.status === "completed";
  const [submittingRate, setSubmittingRate] = useState(false);
  const [submittingVote, setSubmittingVote] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [postingComment, setPostingComment] = useState(false);

  const myRating = useMemo(
    () => ratings.find((r) => r.user_id === user?.id)?.stars ?? 0,
    [ratings, user?.id]
  );

  const ratingStats = useMemo(() => {
    const count = ratings.length;
    const avg =
      count > 0
        ? (ratings.reduce((acc, r) => acc + r.stars, 0) / count).toFixed(1)
        : "0.0";
    return { count, avg };
  }, [ratings]);

  const myVote = useMemo(
    () => votes.find((v) => v.user_id === user?.id)?.player_name ?? "",
    [user?.id, votes]
  );

  const candidatePlayers = useMemo(() => {
    const map = new Map<
      string,
      { name: string; teamName: string; rating: number; goals: number; assists: number }
    >();

    for (const ps of playerStats) {
      if (!map.has(ps.player_name)) {
        const teamName =
          ps.team_id === match.home_team_id
            ? match.home_team?.name ?? "Home"
            : match.away_team?.name ?? "Away";
        map.set(ps.player_name, {
          name: ps.player_name,
          teamName,
          rating: Number(ps.rating ?? 0),
          goals: ps.goals,
          assists: ps.assists,
        });
      }
    }

    // Sort top performers first so voting choices feel natural
    return Array.from(map.values()).sort((a, b) => b.rating - a.rating);
  }, [match.away_team?.name, match.home_team?.name, match.home_team_id, playerStats]);

  const voteTallies = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const v of votes) {
      counts[v.player_name] = (counts[v.player_name] ?? 0) + 1;
    }
    return counts;
  }, [votes]);

  const totalVotes = votes.length;

  const handleRate = async (stars: number) => {
    if (!isCompleted || submittingRate) return;
    setSubmittingRate(true);
    try {
      const res = await fetch(`/api/matches/${match.id}/rate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stars }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        showToast(json.error || "Could not submit rating", "error");
        return;
      }
      if (json.awarded) {
        showToast(`Rated ${stars}★! +${json.delta} pts earned!`, "success");
        await refreshProfile();
      } else {
        showToast(`Updated rating to ${stars}★`, "info");
      }
      await onRefresh();
    } catch {
      showToast("Network error saving rating", "error");
    } finally {
      setSubmittingRate(false);
    }
  };

  const handleVote = async (playerName: string) => {
    if (!isCompleted || submittingVote) return;
    setSubmittingVote(true);
    try {
      const res = await fetch(`/api/matches/${match.id}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ player_name: playerName }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        showToast(json.error || "Could not submit vote", "error");
        return;
      }
      if (json.awarded) {
        showToast(`Voted for ${playerName}! +${json.delta} pts earned!`, "success");
        await refreshProfile();
      } else {
        showToast(`Changed vote to ${playerName}`, "info");
      }
      await onRefresh();
    } catch {
      showToast("Network error saving vote", "error");
    } finally {
      setSubmittingVote(false);
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !commentText.trim() || postingComment) return;
    setPostingComment(true);
    try {
      const { error } = await supabase.from("match_comments").insert({
        match_id: match.id,
        user_id: user.id,
        body: commentText.trim(),
      });
      if (error) {
        showToast(error.message, "error");
        return;
      }
      setCommentText("");
      await onRefresh();
    } finally {
      setPostingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    const { error } = await supabase
      .from("match_comments")
      .delete()
      .eq("id", commentId);
    if (error) {
      showToast(error.message, "error");
      return;
    }
    showToast("Comment removed.", "info");
    await onRefresh();
  };

  return (
    <div className="space-y-4">
      {!isCompleted && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs font-semibold text-amber-800">
          Voting opens after full time. Share your pre-match reactions below!
        </div>
      )}

      {/* 1. Fan Match Rating */}
      <section className="bg-white rounded-2xl border border-slate-100 p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div>
            <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Fan Match Rating
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Rate this match once to earn{" "}
              <span className="font-bold text-[#b72a32]">+5 pts</span>
            </p>
          </div>
          <div className="text-right">
            <p className="text-xl font-black text-slate-900 tabular-nums leading-none">
              {ratingStats.avg} <span className="text-amber-500">★</span>
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
              {ratingStats.count} {ratingStats.count === 1 ? "rating" : "ratings"}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2">
          {[1, 2, 3, 4, 5].map((star) => {
            const active = star <= myRating;
            return (
              <button
                key={star}
                type="button"
                disabled={!isCompleted || submittingRate}
                onClick={() => void handleRate(star)}
                aria-label={`Rate ${star} stars`}
                className={`flex-1 min-h-[44px] rounded-xl border flex items-center justify-center transition ${
                  active
                    ? "bg-amber-50 border-amber-300 text-amber-500"
                    : "bg-slate-50 border-slate-200 text-slate-300 hover:text-amber-400"
                } disabled:opacity-50`}
              >
                <Star className={`w-5 h-5 ${active ? "fill-amber-400" : ""}`} />
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Fan Player of the Match Vote */}
      <section className="bg-white rounded-2xl border border-slate-100 p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-[#b72a32]" />
              Fan Player of the Match
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Vote once for <span className="font-bold text-[#b72a32]">+5 pts</span> •{" "}
              <span className="tabular-nums">{totalVotes}</span>{" "}
              {totalVotes === 1 ? "vote" : "votes"}
            </p>
          </div>
        </div>

        {candidatePlayers.length === 0 ? (
          <p className="text-xs text-slate-400">
            Player candidates appear once match sheets are published.
          </p>
        ) : (
          <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
            {candidatePlayers.map((player) => {
              const count = voteTallies[player.name] ?? 0;
              const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
              const isSelected = myVote === player.name;

              return (
                <button
                  key={player.name}
                  type="button"
                  disabled={!isCompleted || submittingVote}
                  onClick={() => void handleVote(player.name)}
                  className={`w-full min-h-[48px] rounded-xl border p-2.5 text-left relative overflow-hidden transition disabled:opacity-60 ${
                    isSelected
                      ? "border-[#b72a32] bg-rose-50/40"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div
                    className={`absolute inset-y-0 left-0 transition-all duration-500 ${
                      isSelected ? "bg-rose-100/80" : "bg-slate-100/80"
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                  <div className="relative flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">
                        {player.name}
                        {isSelected ? " ✓" : ""}
                      </p>
                      <p className="text-[10px] font-medium text-slate-500 truncate">
                        {player.teamName}
                        {player.goals > 0 ? ` • ${player.goals}G` : ""}
                        {player.assists > 0 ? ` ${player.assists}A` : ""}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-extrabold tabular-nums shrink-0 ${
                        isSelected ? "text-[#b72a32]" : "text-slate-700"
                      }`}
                    >
                      {pct}%
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Fan Moments */}
      <section className="bg-white rounded-2xl border border-slate-100 p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
            Fan Moments
          </h3>
          <Link
            href={`/create?matchId=${match.id}`}
            className="min-h-[36px] px-3 rounded-full bg-rose-50 text-[#b72a32] text-xs font-bold inline-flex items-center gap-1 hover:bg-rose-100 transition"
          >
            <Camera className="w-3.5 h-3.5" />
            Post about this match
          </Link>
        </div>

        {moments.length === 0 ? (
          <p className="text-xs text-slate-400 py-2">
            No fan moments tagged yet. Be the first to post!
          </p>
        ) : (
          <div className="flex gap-3 overflow-x-auto pb-1 no-scrollbar">
            {moments.map((post) => (
              <Link
                key={post.id}
                href="/wall"
                className="w-56 shrink-0 rounded-xl border border-slate-100 bg-slate-50 overflow-hidden hover:border-[#b72a32]/40 transition"
              >
                {post.media_url && post.media_type === "image" && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={post.media_url}
                    alt={post.body ?? "Match moment"}
                    className="w-full h-28 object-cover"
                  />
                )}
                <div className="p-2.5">
                  <div className="flex items-center gap-1.5 mb-1">
                    <Avatar
                      src={post.author?.avatar_url}
                      name={post.author?.name ?? "Fan"}
                      size="xs"
                    />
                    <span className="text-[11px] font-bold text-slate-900 truncate">
                      {post.author?.name ?? "Fan"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 line-clamp-2">{post.body}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* 4. Reactions / Match Comments */}
      <section className="bg-white rounded-2xl border border-slate-100 p-4 shadow-sm space-y-3">
        <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
          <MessageCircle className="w-3.5 h-3.5 text-[#b72a32]" />
          Fan Reactions ({comments.length})
        </div>

        <form onSubmit={handlePostComment} className="flex gap-2">
          <input
            type="text"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            maxLength={280}
            placeholder="Share your reaction to the match..."
            className="flex-1 min-h-[44px] rounded-xl bg-slate-50 border border-slate-200 px-3.5 text-sm text-slate-900 focus:outline-none focus:border-[#b72a32]"
          />
          <button
            type="submit"
            disabled={!commentText.trim() || postingComment}
            aria-label="Send reaction"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#b72a32] text-white flex items-center justify-center disabled:opacity-40"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>

        {comments.length === 0 ? (
          <EmptyState
            title="No reactions yet"
            description="Drop the first comment about the performance!"
          />
        ) : (
          <div className="space-y-2.5 pt-1">
            {comments.map((c) => {
              const canDelete = isAdmin || c.user_id === user?.id;
              return (
                <div
                  key={c.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-start gap-2.5"
                >
                  <Avatar
                    src={c.author?.avatar_url}
                    name={c.author?.name ?? "Fan"}
                    size="sm"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {c.author?.name ?? "Fan"}
                        </span>
                        {c.author?.role && <RoleBadge role={c.author.role} />}
                      </div>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        {formatTimeAgo(c.created_at)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-700 leading-relaxed break-words">
                      {c.body}
                    </p>
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteComment(c.id)}
                      aria-label="Delete comment"
                      className="min-h-[36px] min-w-[36px] rounded-lg text-slate-400 hover:text-[#b72a32] flex items-center justify-center shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
