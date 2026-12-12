"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Film, Image as ImageIcon, Megaphone, Pin, Upload, X } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Skeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import { uploadMediaWithFallback } from "@/lib/upload";
import { canAnnounce } from "@/lib/permissions";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_VIDEO_BYTES = 20 * 1024 * 1024;
const MAX_VIDEO_SECONDS = 30;

function readVideoDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const dur = video.duration;
      URL.revokeObjectURL(url);
      resolve(dur);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read video metadata."));
    };
    video.src = url;
  });
}

function CreatePostContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialKind = searchParams?.get("type") === "reel" ? "reel" : "post";
  const taggedMatchId = searchParams?.get("matchId") || null;

  const { user, profile, refreshProfile } = useApp();
  const { showToast } = useToast();
  const supabase = createClient();

  const [postKind, setPostKind] = useState<"post" | "reel">(initialKind);
  const [caption, setCaption] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [mediaKind, setMediaKind] = useState<"image" | "video" | "text">("text");
  const [isAnnouncement, setIsAnnouncement] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const allowAnnounce = canAnnounce(profile?.role);

  const clearMedia = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
    setMediaKind("text");
    setFileError(null);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    setFileError(null);
    if (!picked) return;

    const isImg = picked.type.startsWith("image/");
    const isVid = picked.type.startsWith("video/");

    if (!isImg && !isVid) {
      setFileError("Please select a valid image or video file.");
      return;
    }

    if (postKind === "reel" && !isVid) {
      setFileError("Reels require a video file (MP4, WebM, MOV).");
      return;
    }

    if (isImg) {
      if (picked.size > MAX_IMAGE_BYTES) {
        setFileError("Image exceeds the 5 MB maximum limit.");
        return;
      }
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setFile(picked);
      setMediaKind("image");
      setPreviewUrl(URL.createObjectURL(picked));
      return;
    }

    if (isVid) {
      if (picked.size > MAX_VIDEO_BYTES) {
        setFileError("Video exceeds the 20 MB maximum limit.");
        return;
      }
      try {
        const duration = await readVideoDuration(picked);
        if (duration > MAX_VIDEO_SECONDS) {
          setFileError(
            `Video is ${Math.ceil(duration)}s long. Maximum allowed is ${MAX_VIDEO_SECONDS} seconds.`
          );
          return;
        }
      } catch {
        setFileError("Unable to verify video duration. Try an MP4/WebM clip.");
        return;
      }
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setFile(picked);
      setMediaKind("video");
      setPreviewUrl(URL.createObjectURL(picked));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      showToast("Please sign in first.", "error");
      return;
    }

    if (postKind === "reel" && mediaKind !== "video") {
      showToast("Reels require a video upload (max 30s / 20MB).", "error");
      return;
    }

    if (!caption.trim() && !file) {
      showToast("Add a caption or select media before posting.", "error");
      return;
    }

    setSubmitting(true);
    try {
      let mediaUrl: string | null = null;
      if (file) {
        const ext = file.name.split(".").pop() || (mediaKind === "video" ? "mp4" : "jpg");
        const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { url, error: uploadErr } = await uploadMediaWithFallback(supabase, {
          bucket: "posts",
          path,
          file,
          upsert: false,
        });

        if (uploadErr || !url) {
          showToast(`Upload failed: ${uploadErr || "Unknown error"}`, "error");
          return;
        }

        mediaUrl = url;
      }

      const { error: insertErr } = await supabase.from("posts").insert({
        author_id: user.id,
        body: caption.trim() || null,
        media_url: mediaUrl,
        media_type: file ? mediaKind : "text",
        is_reel: postKind === "reel",
        is_announcement: allowAnnounce ? isAnnouncement : false,
        is_pinned: allowAnnounce && isAnnouncement ? isPinned : false,
        match_id: taggedMatchId,
      });

      if (insertErr) {
        showToast(insertErr.message, "error");
        return;
      }

      if (allowAnnounce && isAnnouncement) {
        await fetch("/api/chat/mirror-announcement", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            body: caption.trim() || null,
            image_url: mediaUrl,
          }),
        }).catch(() => null);
      }

      const rewardRes = await fetch("/api/posts/reward", { method: "POST" });
      const rewardJson = await rewardRes.json().catch(() => null);
      if (rewardJson?.awarded) {
        showToast("Published! +5 FanZone points earned!", "success");
      } else {
        showToast("Published to FanZone!", "success");
      }

      await refreshProfile();
      router.push("/wall");
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-black uppercase tracking-tight text-slate-900">
            Create Post
          </h1>
          <p className="text-xs text-slate-500">
            Share matchday moments & earn +5 pts (up to 3 rewarded posts/day).
          </p>
          {taggedMatchId && (
            <span className="mt-1.5 inline-block rounded-full bg-red-50 border border-red-200 px-3 py-0.5 text-[11px] font-bold text-[#c8102e]">
              Tagged to match • will appear in Match Fans tab
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 rounded-2xl border border-slate-200 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => {
              setPostKind("post");
              setFileError(null);
            }}
            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl text-xs font-bold transition ${
              postKind === "post"
                ? "bg-[#c8102e] text-white"
                : "text-slate-500 hover:text-slate-900"
            }`}
          >
            <ImageIcon className="h-4 w-4" />
            Wall Post
          </button>
          <button
            type="button"
            onClick={() => {
              setPostKind("reel");
              if (mediaKind === "image") clearMedia();
            }}
            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl text-xs font-bold transition ${
              postKind === "reel"
                ? "bg-[#c8102e] text-white"
                : "text-slate-500 hover:text-slate-900"
            }`}
          >
            <Film className="h-4 w-4" />
            Reel (Video)
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-4">
            {previewUrl ? (
              <div className="relative overflow-hidden rounded-xl bg-black">
                {mediaKind === "image" ? (
                  <img
                    src={previewUrl}
                    alt="Preview"
                    className="max-h-72 w-full object-cover"
                  />
                ) : (
                  <video
                    src={previewUrl}
                    controls
                    playsInline
                    className="max-h-72 w-full"
                  />
                )}
                <button
                  type="button"
                  onClick={clearMedia}
                  aria-label="Remove media"
                  className="absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-black/75 text-white hover:bg-black"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <label className="flex cursor-pointer flex-col items-center justify-center py-6 text-center">
                <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-[#c8102e]">
                  <Upload className="h-6 w-6" />
                </div>
                <p className="text-sm font-bold text-slate-900">
                  {postKind === "reel"
                    ? "Select a video for your Reel"
                    : "Upload image or video (optional)"}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {postKind === "reel"
                    ? "Video max 30 seconds • 20 MB"
                    : "Images max 5 MB • Videos max 30s / 20 MB"}
                </p>
                <input
                  type="file"
                  accept={postKind === "reel" ? "video/*" : "image/*,video/*"}
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            )}
            {fileError && (
              <p className="mt-2.5 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                {fileError}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="post-caption"
              className="mb-1.5 block text-xs font-bold text-slate-700"
            >
              Caption
            </label>
            <textarea
              id="post-caption"
              rows={4}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="What's happening on the pitch?"
              className="w-full rounded-2xl border border-slate-200 bg-white p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#c8102e] focus:outline-none"
            />
          </div>

          {allowAnnounce && postKind === "post" && (
            <div className="space-y-2.5 rounded-2xl border border-red-200 bg-red-50/70 p-3.5">
              <label className="flex min-h-[40px] cursor-pointer items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Megaphone className="h-4 w-4 text-[#c8102e]" />
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      Post as announcement
                    </p>
                    <p className="text-[11px] text-slate-600">
                      Highlights as Official post & notifies all members
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={isAnnouncement}
                  onChange={(e) => {
                    setIsAnnouncement(e.target.checked);
                    if (!e.target.checked) setIsPinned(false);
                  }}
                  className="h-5 w-5 accent-[#c8102e]"
                />
              </label>

              {isAnnouncement && (
                <label className="flex min-h-[36px] cursor-pointer items-center justify-between gap-3 border-t border-red-200 pt-2.5">
                  <div className="flex items-center gap-2.5">
                    <Pin className="h-4 w-4 text-[#c8102e]" />
                    <span className="text-xs font-bold text-slate-800">
                      Pin announcement to top of Wall
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={isPinned}
                    onChange={(e) => setIsPinned(e.target.checked)}
                    className="h-5 w-5 accent-[#c8102e]"
                  />
                </label>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[50px] rounded-2xl bg-[#c8102e] text-sm font-extrabold text-white shadow-md transition hover:bg-[#a50d26] disabled:opacity-50"
          >
            {submitting
              ? "Publishing..."
              : postKind === "reel"
              ? "Publish Reel"
              : "Publish Post"}
          </button>
        </form>
      </div>
    </AppShell>
  );
}

export default function CreatePostPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-[#f5f6f8] p-4 max-w-[430px] mx-auto">
          <Skeleton className="h-72 w-full rounded-2xl" />
        </div>
      }
    >
      <CreatePostContent />
    </Suspense>
  );
}
