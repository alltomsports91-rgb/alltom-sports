import type { SupabaseClient } from "@supabase/supabase-js";

export type UploadBucket = "posts" | "avatars" | "chat" | "teams" | "ads";

/**
 * Uploads a media file directly to Supabase Storage, automatically falling back
 * to `/api/upload` (server-side service role) if a bucket or storage RLS policy
 * is missing on the client.
 */
export async function uploadMediaWithFallback(
  supabase: SupabaseClient,
  opts: {
    bucket: UploadBucket;
    path: string;
    file: File;
    upsert?: boolean;
  }
): Promise<{ url?: string; error?: string }> {
  const { error: directErr } = await supabase.storage
    .from(opts.bucket)
    .upload(opts.path, opts.file, { upsert: opts.upsert ?? false });

  if (!directErr) {
    const { data: pub } = supabase.storage.from(opts.bucket).getPublicUrl(opts.path);
    return { url: pub.publicUrl };
  }

  // Fallback to server upload endpoint
  try {
    const form = new FormData();
    form.append("bucket", opts.bucket);
    form.append("file", opts.file);

    const res = await fetch("/api/upload", {
      method: "POST",
      body: form,
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok || !json?.url) {
      return { error: json?.error || directErr.message };
    }
    return { url: json.url as string };
  } catch {
    return { error: directErr.message };
  }
}
