"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarCog,
  ClipboardList,
  Flame,
  HeartHandshake,
  Shield,
  Shirt,
  Trophy,
  UserCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/components/ToastProvider";
import type { Team, UserRole } from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/utils";

const SIGNUP_ROLES: {
  id: UserRole;
  label: string;
  desc: string;
  accent: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: "fan",
    label: "Fan",
    desc: "Follow clubs, scan QR points & vote POTM",
    accent: "border-blue-500 bg-blue-50/70 text-blue-700",
    Icon: HeartHandshake,
  },
  {
    id: "player",
    label: "Player",
    desc: "Get match availability requests & show stats",
    accent: "border-emerald-500 bg-emerald-50/70 text-emerald-700",
    Icon: Shirt,
  },
  {
    id: "coach",
    label: "Coach",
    desc: "Manage squad lineups, trainings & match stats",
    accent: "border-[#c8102e] bg-red-50/70 text-[#c8102e]",
    Icon: ClipboardList,
  },
  {
    id: "organizer",
    label: "Organizer",
    desc: "Run fixtures, QR codes & the club store",
    accent: "border-purple-500 bg-purple-50/70 text-purple-700",
    Icon: CalendarCog,
  },
];

const PLAYER_POSITIONS = ["GK", "DEF", "MID", "FWD"];

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();
  const { showToast } = useToast();

  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<UserRole>("fan");
  const [teamId, setTeamId] = useState("");
  const [position, setPosition] = useState("MID");
  const [shirtNumber, setShirtNumber] = useState("");
  const [teams, setTeams] = useState<Team[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const configured = isSupabaseConfigured();

  useEffect(() => {
    if (!configured) return;
    supabase
      .from("teams")
      .select("*")
      .order("name")
      .then(({ data }) => {
        if (data) setTeams(data as Team[]);
      });
  }, [configured, supabase]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configured) {
      showToast("Configure Supabase keys in .env.local first.", "error");
      return;
    }
    setSubmitting(true);
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          showToast(error.message, "error");
          return;
        }
        showToast("Welcome back to Allt Om Sports!", "success");
        router.push("/wall");
        router.refresh();
      } else {
        if (!name.trim()) {
          showToast("Please enter your display name.", "error");
          return;
        }
        if ((role === "player" || role === "coach") && !teamId) {
          showToast("Please choose your team.", "error");
          return;
        }

        const parsedShirt =
          role === "player" && shirtNumber.trim()
            ? Math.max(1, Math.min(99, Number(shirtNumber) || 0))
            : null;

        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              name: name.trim(),
              role,
              team_id: role === "organizer" ? null : teamId || null,
              position: role === "player" ? position : null,
              shirt_number: parsedShirt,
            },
          },
        });
        if (error) {
          showToast(error.message, "error");
          return;
        }
        if (data.session) {
          showToast("Account created! Welcome to Allt Om Sports.", "success");
          router.push("/wall");
          router.refresh();
        } else {
          showToast("Account created! Check your email or sign in.", "info");
          setMode("login");
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (demoEmail: string, label: string) => {
    if (!configured) {
      showToast("Configure Supabase keys in .env.local first.", "error");
      return;
    }
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: demoEmail,
        password: "demo1234",
      });
      if (error) {
        showToast(
          `${error.message}. Make sure you ran supabase/migrations/roles_availability.sql and npm run seed!`,
          "error"
        );
        return;
      }
      showToast(`Signed in as ${label}`, "success");
      router.push("/wall");
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh w-full bg-[#e5e7eb] flex justify-center">
      <div className="flex min-h-dvh w-full max-w-[430px] flex-col justify-between bg-[#f5f6f8] shadow-xl">
        <div>
          {/* Top Crimson Hero */}
          <div className="bg-[#c8102e] px-5 pb-7 pt-7 text-white shadow-md rounded-b-[28px] text-center">
            <div className="mx-auto w-full max-w-[260px] rounded-3xl bg-[#f4f4f6] px-5 py-3.5 shadow-lg ring-1 ring-white/70">
              <img
                src="/images/allt-om-sports-wide.png"
                alt="Allt Om Sports"
                className="mx-auto h-24 w-auto object-contain"
              />
            </div>
            <h1 className="sr-only">Allt Om Sports</h1>
            <div className="mt-3.5 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[10px] font-bold uppercase tracking-wider">
              <Trophy className="h-3 w-3" />
              Sports Community
            </div>
            <p className="mt-2 text-xs leading-relaxed text-white/90">
              Matchday feeds, squad availability, live rooms, QR tickets &amp; club merch.
            </p>
          </div>

          <div className="px-5 pt-5">
            {!configured && (
              <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-900">
                <p className="font-bold text-[#c8102e]">Setup Required</p>
                <p className="mt-1 leading-relaxed">
                  Copy <code>.env.local.example</code> to <code>.env.local</code>, add
                  your Supabase project keys, run migrations, and run <code>npm run seed</code>.
                </p>
              </div>
            )}

            {/* Mode Toggle */}
            <div className="grid grid-cols-2 rounded-2xl border border-slate-200 bg-white p-1 shadow-xs">
              <button
                type="button"
                onClick={() => setMode("login")}
                className={`min-h-[44px] rounded-xl text-sm font-bold transition ${
                  mode === "login"
                    ? "bg-[#c8102e] text-white shadow"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setMode("signup")}
                className={`min-h-[44px] rounded-xl text-sm font-bold transition ${
                  mode === "signup"
                    ? "bg-[#c8102e] text-white shadow"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                Create Account
              </button>
            </div>

            {/* Auth Form */}
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {mode === "signup" && (
                <>
                  <div>
                    <label
                      htmlFor="signup-name"
                      className="mb-1.5 block text-xs font-bold text-slate-700"
                    >
                      Full Name
                    </label>
                    <input
                      id="signup-name"
                      type="text"
                      required
                      autoComplete="name"
                      placeholder="Alex Morgan"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full min-h-[46px] rounded-2xl border border-slate-200 bg-white px-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#c8102e] focus:outline-none"
                    />
                  </div>

                  {/* 4 Selectable Role Cards */}
                  <div>
                    <span className="mb-2 block text-xs font-bold text-slate-700">
                      Choose your role
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      {SIGNUP_ROLES.map((item) => {
                        const selected = role === item.id;
                        const Icon = item.Icon;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setRole(item.id)}
                            className={`min-h-[82px] rounded-2xl border-2 p-3 text-left transition flex flex-col justify-between ${
                              selected
                                ? item.accent
                                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-extrabold">{item.label}</span>
                              <Icon className="h-4 w-4 shrink-0" />
                            </div>
                            <p className="text-[10px] leading-snug opacity-85 mt-1">
                              {item.desc}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Team selector: Required for Player & Coach, Optional for Fan, Hidden for Organizer */}
                  {role !== "organizer" && (
                    <div>
                      <label
                        htmlFor="signup-team"
                        className="mb-1.5 block text-xs font-bold text-slate-700"
                      >
                        {role === "fan" ? "Favorite Team (Optional)" : "Your Team"}
                      </label>
                      <select
                        id="signup-team"
                        required={role === "player" || role === "coach"}
                        value={teamId}
                        onChange={(e) => setTeamId(e.target.value)}
                        className="w-full min-h-[46px] rounded-2xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
                      >
                        <option value="">
                          {role === "fan" ? "Select a favorite team (optional)" : "Select your team"}
                        </option>
                        {teams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Player Position & Shirt Number */}
                  {role === "player" && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="signup-pos"
                          className="mb-1.5 block text-xs font-bold text-slate-700"
                        >
                          Position (Optional)
                        </label>
                        <select
                          id="signup-pos"
                          value={position}
                          onChange={(e) => setPosition(e.target.value)}
                          className="w-full min-h-[46px] rounded-2xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#c8102e] focus:outline-none"
                        >
                          {PLAYER_POSITIONS.map((pos) => (
                            <option key={pos} value={pos}>
                              {pos}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="signup-shirt"
                          className="mb-1.5 block text-xs font-bold text-slate-700"
                        >
                          Shirt # (Optional)
                        </label>
                        <input
                          id="signup-shirt"
                          type="number"
                          min={1}
                          max={99}
                          placeholder="e.g. 11"
                          value={shirtNumber}
                          onChange={(e) => setShirtNumber(e.target.value)}
                          className="w-full min-h-[46px] rounded-2xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#c8102e] focus:outline-none"
                        />
                      </div>
                    </div>
                  )}
                </>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="mb-1.5 block text-xs font-bold text-slate-700"
                >
                  Email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[46px] rounded-2xl border border-slate-200 bg-white px-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#c8102e] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="mb-1.5 block text-xs font-bold text-slate-700"
                >
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[46px] rounded-2xl border border-slate-200 bg-white px-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#c8102e] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] rounded-2xl bg-[#c8102e] text-sm font-extrabold text-white shadow-md transition hover:bg-[#a50d26] disabled:opacity-50"
              >
                {submitting
                  ? "Please wait..."
                  : mode === "login"
                  ? "Sign In"
                  : "Join Allt Om Sports"}
              </button>
            </form>

            {/* 4 Instant Demo Buttons */}
            <div className="mt-7">
              <div className="relative flex items-center py-2">
                <div className="flex-grow border-t border-slate-200" />
                <span className="mx-3 shrink text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Instant Demo Access
                </span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemoLogin("fan@demo.com", "Demo Fan")}
                  className="flex min-h-[54px] items-center gap-2.5 rounded-2xl border border-blue-200 bg-blue-50/70 px-3 text-left shadow-xs transition hover:bg-blue-50 disabled:opacity-50"
                >
                  <UserCheck className="h-5 w-5 text-blue-600 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 truncate">
                      Demo Fan
                    </p>
                    <p className="text-[10px] text-slate-600 truncate">
                      QR + Store + Votes
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemoLogin("player@demo.com", "Demo Player")}
                  className="flex min-h-[54px] items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-3 text-left shadow-xs transition hover:bg-emerald-50 disabled:opacity-50"
                >
                  <Shirt className="h-5 w-5 text-emerald-600 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 truncate">
                      Demo Player
                    </p>
                    <p className="text-[10px] text-slate-600 truncate">
                      Playing / Not playing
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemoLogin("coach@demo.com", "Demo Coach")}
                  className="flex min-h-[54px] items-center gap-2.5 rounded-2xl border border-red-200 bg-red-50/70 px-3 text-left shadow-xs transition hover:bg-red-50 disabled:opacity-50"
                >
                  <Shield className="h-5 w-5 text-[#c8102e] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 truncate">
                      Demo Coach
                    </p>
                    <p className="text-[10px] text-slate-600 truncate">
                      Squad &amp; Match Stats
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemoLogin("organizer@demo.com", "Demo Organizer")}
                  className="flex min-h-[54px] items-center gap-2.5 rounded-2xl border border-purple-200 bg-purple-50/70 px-3 text-left shadow-xs transition hover:bg-purple-50 disabled:opacity-50"
                >
                  <Flame className="h-5 w-5 text-purple-600 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 truncate">
                      Demo Organizer
                    </p>
                    <p className="text-[10px] text-slate-600 truncate">
                      Fixtures, QR &amp; Store
                    </p>
                  </div>
                </button>
              </div>
            </div>
          </div>
        </div>

        <p className="px-5 py-6 text-center text-[11px] text-slate-400">
          Points are for community engagement &amp; mock merchandise discounts only.
        </p>
      </div>
    </div>
  );
}
