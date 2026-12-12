"use client";

import React, { Suspense } from "react";
import { useParams } from "next/navigation";
import { ProfileView } from "@/components/profile/ProfileView";
import { Skeleton } from "@/components/ui/Skeleton";

function UserProfileContent() {
  const params = useParams<{ id: string }>();
  return <ProfileView profileId={params?.id} />;
}

export default function UserProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-[#070b14] p-4 max-w-[430px] mx-auto">
          <Skeleton className="h-44 w-full rounded-3xl" />
        </div>
      }
    >
      <UserProfileContent />
    </Suspense>
  );
}
