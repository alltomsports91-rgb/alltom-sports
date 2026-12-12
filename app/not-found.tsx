import Link from "next/link";
import { Compass } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-dvh w-full bg-[#04070e] flex items-center justify-center p-4">
      <div className="w-full max-w-[390px] rounded-3xl border border-slate-800 bg-[#101726] p-6 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
          <Compass className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-extrabold text-white">Page not found</h1>
        <p className="text-xs text-slate-400">
          The page you are looking for does not exist or moved.
        </p>
        <Link
          href="/wall"
          className="inline-flex min-h-[44px] items-center justify-center rounded-2xl bg-emerald-500 px-6 text-xs font-extrabold text-slate-950"
        >
          Back to FanZone
        </Link>
      </div>
    </div>
  );
}
