"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Flame, Shield, Trophy, UserCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/components/ToastProvider";
import type { Team } from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/utils";

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();
  const { showToast } = useToast();

  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<"fan" | "player" | "coach" | "org">("fan");
  const [teamId, setTeamId] = useState("");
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
        showToast("Welcome back to FanZone!", "success");
        router.push("/wall");
        router.refresh();
      } else {
        if (!name.trim()) {
          showToast("Please enter your display name.", "error");
          return;
        }
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              name: name.trim(),
              role,
              team_id: teamId || null,
            },
          },
        });
        if (error) {
          showToast(error.message, "error");
          return;
        }
        if (data.session) {
          showToast("Account created! Welcome to FanZone.", "success");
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
          `${error.message}. Run \`npm run seed\` after applying schema.sql.`,
          "error"
        );
        return;
      }
      showToast(`Logged in as ${label}!`, "success");
      router.push("/wall");
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh w-full bg-[#04070e] flex justify-center">
      <div className="flex min-h-dvh w-full max-w-[430px] flex-col justify-between bg-[#070b14] px-5 py-8 md:border-x md:border-slate-800/70">
        <div>
          {/* Hero Brand */}
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-lime-500 text-lg font-black text-slate-950 shadow-lg shadow-emerald-500/25">
              FZ
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tight text-white">
                Fan<span className="text-emerald-400">Zone</span>
              </h1>
              <p className="text-xs text-slate-400">
                Matchdays, Squads & Fan Rewards
              </p>
            </div>
          </div>

          {!configured && (
            <div className="mt-5 rounded-2xl border border-orange-500/40 bg-orange-950/30 p-3.5 text-xs text-orange-200">
              <p className="font-bold text-orange-300">Setup Required</p>
              <p className="mt-1 leading-relaxed">
                Copy <code className="text-white">.env.local.example</code> to{" "}
                <code className="text-white">.env.local</code>, add your Supabase
                project keys, run <code className="text-white">supabase/schema.sql</code>,
                and run <code className="text-white">npm run seed</code>.
              </p>
            </div>
          )}

          {/* Mode Toggle */}
          <div className="mt-7 grid grid-cols-2 rounded-2xl border border-slate-800 bg-[#101726] p-1">
            <button
              type="button"
              onClick={() => setMode("login")}
              className={`min-h-[44px] rounded-xl text-sm font-bold transition ${
                mode === "login"
                  ? "bg-emerald-500 text-slate-950 shadow"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMode("signup")}
              className={`min-h-[44px] rounded-xl text-sm font-bold transition ${
                mode === "signup"
                  ? "bg-emerald-500 text-slate-950 shadow"
                  : "text-slate-400 hover:text-white"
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
                    className="mb-1.5 block text-xs font-semibold text-slate-300"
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
                    className="w-full min-h-[46px] rounded-2xl border border-slate-800 bg-[#101726] px-4 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="signup-role"
                      className="mb-1.5 block text-xs font-semibold text-slate-300"
                    >
                      Role
                    </label>
                    <select
                      id="signup-role"
                      value={role}
                      onChange={(e) =>
                        setRole(e.target.value as "fan" | "player" | "coach" | "org")
                      }
                      className="w-full min-h-[46px] rounded-2xl border border-slate-800 bg-[#101726] px-3 text-sm text-white focus:border-emerald-400 focus:outline-none"
                    >
                      <option value="fan">Fan</option>
                      <option value="player">Player</option>
                      <option value="coach">Coach (Admin)</option>
                      <option value="org">Club / Org (Admin)</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="signup-team"
                      className="mb-1.5 block text-xs font-semibold text-slate-300"
                    >
                      Favorite Team
                    </label>
                    <select
                      id="signup-team"
                      value={teamId}
                      onChange={(e) => setTeamId(e.target.value)}
                      className="w-full min-h-[46px] rounded-2xl border border-slate-800 bg-[#101726] px-3 text-sm text-white focus:border-emerald-400 focus:outline-none"
                    >
                      <option value="">Optional</option>
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="mb-1.5 block text-xs font-semibold text-slate-300"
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
                className="w-full min-h-[46px] rounded-2xl border border-slate-800 bg-[#101726] px-4 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="mb-1.5 block text-xs font-semibold text-slate-300"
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
                className="w-full min-h-[46px] rounded-2xl border border-slate-800 bg-[#101726] px-4 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] rounded-2xl bg-emerald-500 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {submitting
                ? "Please wait..."
                : mode === "login"
                ? "Sign In"
                : "Join FanZone"}
            </button>
          </form>

          {/* Instant Demo Buttons */}
          <div className="mt-7">
            <div className="relative flex items-center py-2">
              <div className="flex-grow border-t border-slate-800" />
              <span className="mx-3 shrink text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Instant Hackathon Demo
              </span>
              <div className="flex-grow border-t border-slate-800" />
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleDemoLogin("fan@demo.com", "Demo Fan (Jordan)")}
                className="flex min-h-[48px] items-center justify-between rounded-2xl border border-sky-500/30 bg-sky-950/25 px-4 text-left transition hover:bg-sky-950/40 disabled:opacity-50"
              >
                <div className="flex items-center gap-3">
                  <UserCheck className="h-5 w-5 text-sky-400" />
                  <div>
                    <p className="text-sm font-bold text-white">Login as demo fan</p>
                    <p className="text-[11px] text-slate-400">
                      fan@demo.com • 150 pts starter wallet
                    </p>
                  </div>
                </div>
                <Flame className="h-4 w-4 text-sky-400" />
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => handleDemoLogin("coach@demo.com", "Demo Coach (Alex)")}
                className="flex min-h-[48px] items-center justify-between rounded-2xl border border-orange-500/30 bg-orange-950/25 px-4 text-left transition hover:bg-orange-950/40 disabled:opacity-50"
              >
                <div className="flex items-center gap-3">
                  <Shield className="h-5 w-5 text-orange-400" />
                  <div>
                    <p className="text-sm font-bold text-white">Login as demo coach</p>
                    <p className="text-[11px] text-slate-400">
                      coach@demo.com • Admin permissions
                    </p>
                  </div>
                </div>
                <Trophy className="h-4 w-4 text-orange-400" />
              </button>
            </div>
          </div>
        </div>

        <p className="mt-8 text-center text-[11px] text-slate-500">
          Points are for community engagement & mock merchandise discounts only.
        </p>
      </div>
    </div>
  );
}
