import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/utils";

const ALLOWED_BUCKETS = new Set(["posts", "avatars", "chat", "teams", "ads"]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_VIDEO_BYTES = 20 * 1024 * 1024;

export async function POST(request: NextRequest) {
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

  const formData = await request.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ ok: false, error: "Invalid multipart form data" }, { status: 400 });
  }

  const bucketRaw = String(formData.get("bucket") || "").trim();
  const file = formData.get("file");

  if (!ALLOWED_BUCKETS.has(bucketRaw)) {
    return NextResponse.json({ ok: false, error: "Invalid upload bucket" }, { status: 400 });
  }

  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, error: "File is required" }, { status: 400 });
  }

  const isVideo = file.type.startsWith("video/");
  const isImage = file.type.startsWith("image/");

  if (!isImage && !(bucketRaw === "posts" && isVideo)) {
    return NextResponse.json(
      { ok: false, error: "Unsupported file type. Please upload an image." },
      { status: 400 }
    );
  }

  const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (file.size > maxBytes) {
    return NextResponse.json(
      { ok: false, error: `File exceeds ${isVideo ? "20 MB" : "5 MB"} limit.` },
      { status: 400 }
    );
  }

  const admin = createAdminClient();

  // Auto-provision public bucket if it hasn't been created yet
  await admin.storage.createBucket(bucketRaw, { public: true }).catch(() => null);

  const extMatch = file.name.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "");
  const ext = extMatch || (isVideo ? "mp4" : "jpg");
  const storagePath = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  const { error: uploadErr } = await admin.storage
    .from(bucketRaw)
    .upload(storagePath, buffer, {
      contentType: file.type || (isVideo ? "video/mp4" : "image/jpeg"),
      upsert: true,
    });

  if (uploadErr) {
    return NextResponse.json({ ok: false, error: uploadErr.message }, { status: 400 });
  }

  const { data: pub } = admin.storage.from(bucketRaw).getPublicUrl(storagePath);
  return NextResponse.json({
    ok: true,
    url: pub.publicUrl,
    path: storagePath,
  });
}
