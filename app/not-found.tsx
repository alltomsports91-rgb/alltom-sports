import Link from "next/link";
import { Compass } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-dvh w-full bg-[#e5e7eb] flex items-center justify-center p-4">
      <div className="w-full max-w-[390px] rounded-3xl border border-slate-200 bg-white p-6 text-center space-y-4 shadow-lg">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-[#c8102e]">
          <Compass className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-extrabold text-slate-900">Page not found</h1>
        <p className="text-xs text-slate-500">
          The page you are looking for does not exist or moved.
        </p>
        <Link
          href="/wall"
          className="inline-flex min-h-[44px] items-center justify-center rounded-2xl bg-[#c8102e] px-6 text-xs font-extrabold text-white"
        >
          Back to FanZone
        </Link>
      </div>
    </div>
  );
}
