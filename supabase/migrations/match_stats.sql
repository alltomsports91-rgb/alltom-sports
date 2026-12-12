-- FanZone Migration: Match Availability + Match Stats & Summary
-- Safe to run multiple times (idempotent).

-- 1. Extend matches table
alter table public.matches
  add column if not exists referee text,
  add column if not exists attendance int,
  add column if not exists competition text,
  add column if not exists player_of_match_id uuid references public.profiles(id) on delete set null,
  add column if not exists pom_reason text;

-- 2. Extend player_stats table
alter table public.player_stats
  add column if not exists position text default 'MID',
  add column if not exists minutes int default 90,
  add column if not exists player_id uuid references public.profiles(id) on delete set null;

-- 3. Extend posts table with match_id tag
alter table public.posts
  add column if not exists match_id uuid references public.matches(id) on delete set null;

create index if not exists idx_posts_match_id on public.posts(match_id);

-- 4. Match Availability (Player Available/Out, Coach Summary, Fan Going)
create table if not exists public.match_availability (
  match_id uuid not null references public.matches(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('available', 'unavailable', 'going')),
  reason text,
  updated_at timestamptz not null default now(),
  primary key (match_id, user_id)
);

-- 5. Match Events (Timeline)
create table if not exists public.match_events (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  minute int not null check (minute >= 0 and minute <= 130),
  type text not null check (type in ('goal', 'penalty', 'own_goal', 'assist', 'yellow', 'red', 'sub_in', 'sub_out')),
  team_id uuid not null references public.teams(id) on delete cascade,
  player_name text not null,
  player_id uuid references public.profiles(id) on delete set null,
  related_player_name text,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_match_events_match_minute on public.match_events(match_id, minute);

-- 6. Match Team Stats (10 comparison stats per team)
create table if not exists public.match_team_stats (
  match_id uuid not null references public.matches(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  possession numeric not null default 50,
  shots int not null default 0,
  shots_on_target int not null default 0,
  passes int not null default 0,
  pass_accuracy numeric not null default 80,
  corners int not null default 0,
  fouls int not null default 0,
  yellow_cards int not null default 0,
  red_cards int not null default 0,
  offsides int not null default 0,
  primary key (match_id, team_id)
);

-- 7. Lineups (Starting XI & Subs)
create table if not exists public.lineups (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  player_name text not null,
  position text not null default 'MID',
  is_starter bool not null default true,
  shirt_number int
);

create index if not exists idx_lineups_match on public.lineups(match_id, team_id);

-- 8. Fan Engagement: Ratings, Votes, Comments
create table if not exists public.match_ratings (
  match_id uuid not null references public.matches(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  stars int not null check (stars between 1 and 5),
  created_at timestamptz not null default now(),
  primary key (match_id, user_id)
);

create table if not exists public.match_votes (
  match_id uuid not null references public.matches(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  player_name text not null,
  created_at timestamptz not null default now(),
  primary key (match_id, user_id)
);

create table if not exists public.match_comments (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_match_comments_match on public.match_comments(match_id, created_at desc);

-- 9. Atomic once-per-reason points reward RPC (anti-farming for rating & voting)
create or replace function public.award_once_points(
  p_user_id uuid,
  p_delta int,
  p_reason text,
  p_notif_text text default null,
  p_notif_link text default '/wall'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new_balance int;
begin
  -- Advisory lock per user + reason to prevent concurrent double-award
  perform pg_advisory_xact_lock(hashtext(p_user_id::text || ':' || p_reason));

  if exists (
    select 1 from public.points_ledger
    where user_id = p_user_id and reason = p_reason
  ) then
    select points_balance into v_new_balance from public.profiles where id = p_user_id;
    return jsonb_build_object('ok', true, 'awarded', false, 'delta', 0, 'new_balance', v_new_balance);
  end if;

  update public.profiles
  set points_balance = points_balance + p_delta,
      lifetime_points = lifetime_points + greatest(0, p_delta)
  where id = p_user_id
  returning points_balance into v_new_balance;

  insert into public.points_ledger (user_id, delta, reason)
  values (p_user_id, p_delta, p_reason);

  if p_notif_text is not null then
    insert into public.notifications (user_id, text, link)
    values (p_user_id, p_notif_text, p_notif_link);
  end if;

  return jsonb_build_object('ok', true, 'awarded', true, 'delta', p_delta, 'new_balance', v_new_balance);
end;
$$;

-- 10. Row Level Security (RLS)
alter table public.match_availability enable row level security;
alter table public.match_events enable row level security;
alter table public.match_team_stats enable row level security;
alter table public.lineups enable row level security;
alter table public.match_ratings enable row level security;
alter table public.match_votes enable row level security;
alter table public.match_comments enable row level security;

-- Read policies (authenticated users)
drop policy if exists "Auth read match_availability" on public.match_availability;
create policy "Auth read match_availability" on public.match_availability for select using (auth.role() = 'authenticated');
drop policy if exists "Own write match_availability" on public.match_availability;
create policy "Own write match_availability" on public.match_availability for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Auth read match_events" on public.match_events;
create policy "Auth read match_events" on public.match_events for select using (auth.role() = 'authenticated');
drop policy if exists "Admin manage match_events" on public.match_events;
create policy "Admin manage match_events" on public.match_events for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Auth read match_team_stats" on public.match_team_stats;
create policy "Auth read match_team_stats" on public.match_team_stats for select using (auth.role() = 'authenticated');
drop policy if exists "Admin manage match_team_stats" on public.match_team_stats;
create policy "Admin manage match_team_stats" on public.match_team_stats for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Auth read lineups" on public.lineups;
create policy "Auth read lineups" on public.lineups for select using (auth.role() = 'authenticated');
drop policy if exists "Admin manage lineups" on public.lineups;
create policy "Admin manage lineups" on public.lineups for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Auth read match_ratings" on public.match_ratings;
create policy "Auth read match_ratings" on public.match_ratings for select using (auth.role() = 'authenticated');
drop policy if exists "Own write match_ratings" on public.match_ratings;
create policy "Own write match_ratings" on public.match_ratings for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Auth read match_votes" on public.match_votes;
create policy "Auth read match_votes" on public.match_votes for select using (auth.role() = 'authenticated');
drop policy if exists "Own write match_votes" on public.match_votes;
create policy "Own write match_votes" on public.match_votes for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Auth read match_comments" on public.match_comments;
create policy "Auth read match_comments" on public.match_comments for select using (auth.role() = 'authenticated');
drop policy if exists "Own insert match_comments" on public.match_comments;
create policy "Own insert match_comments" on public.match_comments for insert with check (auth.uid() = user_id);
drop policy if exists "Own or admin delete match_comments" on public.match_comments;
create policy "Own or admin delete match_comments" on public.match_comments for delete using (auth.uid() = user_id or public.is_admin());

-- 11. Realtime publication
do $$
begin
  alter publication supabase_realtime add table public.match_votes;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.match_ratings;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.match_comments;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.match_availability;
exception when duplicate_object then null;
end $$;

-- 12. Grants
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant all on all routines in schema public to anon, authenticated, service_role;
