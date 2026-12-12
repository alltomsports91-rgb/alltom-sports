import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Post } from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/utils";

function isMissingTableError(msg?: string) {
  if (!msg) return false;
  return (
    msg.includes("saved_posts") &&
    (msg.includes("schema cache") || msg.includes("does not exist"))
  );
}

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Supabase not configured" }, { status: 500 });
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const { data: savedRows, error: savedErr } = await admin
    .from("saved_posts")
    .select("post_id, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (savedErr) {
    if (isMissingTableError(savedErr.message)) {
      return NextResponse.json({
        ok: true,
        postIds: [],
        posts: [],
        migration_pending: true,
      });
    }
    return NextResponse.json({ ok: false, error: savedErr.message }, { status: 400 });
  }

  const orderedIds = (savedRows || []).map((r: { post_id: string }) => r.post_id);
  if (orderedIds.length === 0) {
    return NextResponse.json({ ok: true, postIds: [], posts: [] });
  }

  const { data: rawPosts, error: postsErr } = await admin
    .from("posts")
    .select("*, author:profiles!posts_author_id_fkey(*), likes(user_id), comments(id)")
    .in("id", orderedIds);

  if (postsErr) {
    return NextResponse.json({ ok: false, error: postsErr.message }, { status: 400 });
  }

  const byId = new Map<string, Post>();
  for (const row of rawPosts || []) {
    const likesArr = (row.likes as { user_id: string }[]) || [];
    const commentsArr = (row.comments as { id: string }[]) || [];
    byId.set(row.id, {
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
      viewer_has_saved: true,
    });
  }

  const posts = orderedIds
    .map((id) => byId.get(id))
    .filter((p): p is Post => Boolean(p));

  return NextResponse.json({
    ok: true,
    postIds: posts.map((p) => p.id),
    posts,
  });
}

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Supabase not configured" }, { status: 500 });
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const postId = typeof body?.post_id === "string" ? body.post_id.trim() : "";
  if (!postId) {
    return NextResponse.json({ ok: false, error: "post_id is required" }, { status: 400 });
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("saved_posts")
    .upsert({ user_id: user.id, post_id: postId }, { onConflict: "user_id,post_id" });

  if (error) {
    if (isMissingTableError(error.message)) {
      return NextResponse.json(
        { ok: false, migration_pending: true, error: "saved_posts table not created yet" },
        { status: 200 }
      );
    }
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, saved: true });
}

export async function DELETE(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Supabase not configured" }, { status: 500 });
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const queryId = request.nextUrl.searchParams.get("post_id");
  const body = queryId ? null : await request.json().catch(() => null);
  const postId = (queryId || body?.post_id || "").trim();

  if (!postId) {
    return NextResponse.json({ ok: false, error: "post_id is required" }, { status: 400 });
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("saved_posts")
    .delete()
    .eq("user_id", user.id)
    .eq("post_id", postId);

  if (error) {
    if (isMissingTableError(error.message)) {
      return NextResponse.json(
        { ok: false, migration_pending: true, error: "saved_posts table not created yet" },
        { status: 200 }
      );
    }
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, saved: false });
}
