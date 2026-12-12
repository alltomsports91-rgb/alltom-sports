import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AdItem, Post } from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/utils";

export interface FeedEntry {
  itemType: "post" | "ad";
  id: string;
  post?: Post;
  ad?: AdItem;
}

export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Supabase not configured" }, { status: 500 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const offset = Math.max(0, Number(request.nextUrl.searchParams.get("offset") || 0));
  const limit = Math.min(20, Math.max(5, Number(request.nextUrl.searchParams.get("limit") || 10)));

  const admin = createAdminClient();
  const nowIso = new Date().toISOString();

  const [postsRes, hidesRes, adsRes] = await Promise.all([
    admin
      .from("posts")
      .select("*, author:profiles!posts_author_id_fkey(*), likes(user_id), comments(id)")
      .eq("is_reel", false)
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1),
    admin.from("ad_hides").select("ad_id").eq("user_id", user.id),
    admin
      .from("ads")
      .select(
        "*, poster:profiles!ads_poster_id_fkey(id, name, avatar_url, role), slots:ad_slots(*)"
      )
      .eq("status", "approved")
      .or(`ends_at.is.null,ends_at.gt.${nowIso}`)
      .order("is_featured", { ascending: false })
      .order("last_shown_at", { ascending: true, nullsFirst: true })
      .limit(10),
  ]);

  if (postsRes.error) {
    return NextResponse.json({ ok: false, error: postsRes.error.message }, { status: 400 });
  }

  const formattedPosts: Post[] = (postsRes.data || []).map((row) => {
    const likesArr = (row.likes as { user_id: string }[]) || [];
    const commentsArr = (row.comments as { id: string }[]) || [];
    return {
      id: row.id,
      author_id: row.author_id,
      body: row.body,
      media_url: row.media_url,
      media_type: row.media_type,
      is_reel: row.is_reel,
      is_announcement: row.is_announcement,
      is_pinned: row.is_pinned,
      created_at: row.created_at,
      author: row.author,
      likes_count: likesArr.length,
      comments_count: commentsArr.length,
      viewer_has_liked: likesArr.some((l) => l.user_id === user.id),
    };
  });

  const hiddenSet = new Set(
    !hidesRes.error && hidesRes.data
      ? (hidesRes.data as Array<{ ad_id: string }>).map((h) => h.ad_id)
      : []
  );

  const candidateAds: AdItem[] =
    !adsRes.error && adsRes.data
      ? ((adsRes.data as AdItem[]) || []).filter((a) => !hiddenSet.has(a.id))
      : [];

  // Server-side interleaving: insert max 1 ad after every 5 organic posts, never first, never twice in a row
  const items: FeedEntry[] = [];
  let adIdx = 0;
  const shownAdIds: string[] = [];

  for (let i = 0; i < formattedPosts.length; i++) {
    const p = formattedPosts[i];
    items.push({ itemType: "post", id: `post-${p.id}`, post: p });

    const globalPostPos = offset + i + 1;
    if (globalPostPos % 5 === 0 && adIdx < candidateAds.length) {
      const ad = candidateAds[adIdx++];
      items.push({ itemType: "ad", id: `ad-${ad.id}-${globalPostPos}`, ad });
      shownAdIds.push(ad.id);
    }
  }

  if (shownAdIds.length > 0) {
    await admin
      .from("ads")
      .update({ last_shown_at: nowIso })
      .in("id", shownAdIds);
  }

  return NextResponse.json({
    ok: true,
    items,
    postCount: formattedPosts.length,
    hasMore: formattedPosts.length === limit,
  });
}
