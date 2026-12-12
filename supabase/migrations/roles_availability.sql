-- FanZone Migration: 4 Explicit Roles (Fan, Player, Coach, Organizer) + Playing/Not Playing Availability + Match Stats
-- Self-contained and idempotent (safe to run multiple times in Supabase SQL Editor).

-- ============================================================
-- 1. MATCH STATS PREREQUISITES (safe if already applied)
-- ============================================================
alter table public.matches
  add column if not exists referee text,
  add column if not exists attendance int,
  add column if not exists competition text,
  add column if not exists player_of_match_id uuid references public.profiles(id) on delete set null,
  add column if not exists pom_reason text;

alter table public.player_stats
  add column if not exists position text default 'MID',
  add column if not exists minutes int default 90,
  add column if not exists player_id uuid references public.profiles(id) on delete set null;

alter table public.posts
  add column if not exists match_id uuid references public.matches(id) on delete set null;

create index if not exists idx_posts_match_id on public.posts(match_id);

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

-- ============================================================
-- 2. PROFILES ROLE MIGRATION (fan, player, coach, organizer)
-- ============================================================
alter table public.profiles
  add column if not exists position text,
  add column if not exists shirt_number int,
  add column if not exists team_id uuid references public.teams(id) on delete set null;

-- Drop any existing check constraint on profiles.role before updating values
do $$
declare
  c_name text;
begin
  for c_name in
    select conname
    from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%role%'
  loop
    execute format('alter table public.profiles drop constraint if exists %I', c_name);
  end loop;
end $$;

update public.profiles set role = 'organizer' where role = 'org';
update public.profiles set role = 'fan' where role not in ('player', 'fan', 'coach', 'organizer');

alter table public.profiles
  add constraint profiles_role_check check (role in ('player', 'fan', 'coach', 'organizer'));

-- Add type and link columns to notifications
alter table public.notifications
  add column if not exists type text,
  add column if not exists link text;

-- ============================================================
-- 3. MATCH AVAILABILITY TABLE (Playing / Not playing)
-- ============================================================
drop table if exists public.match_availability cascade;

create table public.match_availability (
  match_id uuid not null references public.matches(id) on delete cascade,
  player_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('playing', 'not_playing')),
  reason text,
  responded_at timestamptz not null default now(),
  primary key (match_id, player_id)
);

create index if not exists idx_match_availability_match on public.match_availability(match_id);

-- ============================================================
-- 4. EXPLICIT ROLE HELPERS & AUTH SIGNUP TRIGGER
-- ============================================================
create or replace function public.is_coach(uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = uid and role = 'coach'
  );
$$;

create or replace function public.is_organizer(uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = uid and role = 'organizer'
  );
$$;

create or replace function public.is_staff(uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = uid and role in ('coach', 'organizer')
  );
$$;

create or replace function public.is_player(uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = uid and role = 'player'
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_name text;
  v_team_id uuid;
  v_pos text;
  v_shirt int;
begin
  v_role := coalesce(new.raw_user_meta_data->>'role', 'fan');
  if v_role = 'org' then
    v_role := 'organizer';
  end if;
  if v_role not in ('fan', 'player', 'coach', 'organizer') then
    v_role := 'fan';
  end if;

  v_name := coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), split_part(new.email, '@', 1));
  begin
    v_team_id := nullif(new.raw_user_meta_data->>'team_id', '')::uuid;
  exception when others then
    v_team_id := null;
  end;

  v_pos := nullif(trim(new.raw_user_meta_data->>'position'), '');
  begin
    v_shirt := nullif(trim(new.raw_user_meta_data->>'shirt_number'), '')::int;
  exception when others then
    v_shirt := null;
  end;

  insert into public.profiles (id, name, role, avatar_url, team_id, position, shirt_number)
  values (
    new.id,
    v_name,
    v_role,
    new.raw_user_meta_data->>'avatar_url',
    v_team_id,
    v_pos,
    v_shirt
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

-- Enforce QR scanning role guard inside redeem_qr_code RPC as well
create or replace function public.redeem_qr_code(p_token text, p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_qr public.qr_codes%rowtype;
  v_role text;
  v_scan_count int;
  v_new_balance int;
begin
  select role into v_role from public.profiles where id = p_user_id;
  if v_role not in ('fan', 'player') then
    return jsonb_build_object('ok', false, 'error', 'Only fans and players can scan QR codes for points.');
  end if;

  select * into v_qr from public.qr_codes where token = trim(p_token) for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Invalid QR code.');
  end if;

  if v_qr.expires_at <= now() then
    return jsonb_build_object('ok', false, 'error', 'This QR code has expired.');
  end if;

  if exists (select 1 from public.qr_scans where qr_id = v_qr.id and user_id = p_user_id) then
    return jsonb_build_object('ok', false, 'error', 'You have already scanned this QR code.');
  end if;

  select count(*) into v_scan_count from public.qr_scans where qr_id = v_qr.id;
  if v_scan_count >= v_qr.max_uses then
    return jsonb_build_object('ok', false, 'error', 'This QR code has reached its max uses.');
  end if;

  insert into public.qr_scans (user_id, qr_id) values (p_user_id, v_qr.id);

  update public.profiles
  set points_balance = points_balance + v_qr.points,
      lifetime_points = lifetime_points + v_qr.points
  where id = p_user_id
  returning points_balance into v_new_balance;

  insert into public.points_ledger (user_id, delta, reason)
  values (p_user_id, v_qr.points, 'Event QR check-in (' || v_qr.token || ')');

  insert into public.notifications (user_id, type, text, link)
  values (p_user_id, 'points', '+' || v_qr.points || ' points earned from event QR scan!', '/wall');

  return jsonb_build_object('ok', true, 'points', v_qr.points, 'new_balance', v_new_balance);
end;
$$;

-- ============================================================
-- 5. STRICT PER-ROLE RLS POLICIES (Section 2 Matrix)
-- ============================================================
alter table public.match_availability enable row level security;
alter table public.match_events enable row level security;
alter table public.match_team_stats enable row level security;
alter table public.lineups enable row level security;
alter table public.match_ratings enable row level security;
alter table public.match_votes enable row level security;
alter table public.match_comments enable row level security;

-- Matches: Organizer creates/deletes/edits fixtures; Coach can update result/summary/POTM
drop policy if exists "Admin manage matches" on public.matches;
drop policy if exists "Organizer insert matches" on public.matches;
drop policy if exists "Organizer delete matches" on public.matches;
drop policy if exists "Staff update matches" on public.matches;
create policy "Organizer insert matches" on public.matches
  for insert with check (public.is_organizer(auth.uid()));
create policy "Organizer delete matches" on public.matches
  for delete using (public.is_organizer(auth.uid()));
create policy "Staff update matches" on public.matches
  for update using (public.is_staff(auth.uid())) with check (public.is_staff(auth.uid()));

-- Coach-only team data: trainings, player_stats, match_events, match_team_stats, lineups
drop policy if exists "Admin manage trainings" on public.trainings;
drop policy if exists "Coach manage trainings" on public.trainings;
create policy "Coach manage trainings" on public.trainings
  for all using (public.is_coach(auth.uid())) with check (public.is_coach(auth.uid()));

drop policy if exists "Admin manage player_stats" on public.player_stats;
drop policy if exists "Coach manage player_stats" on public.player_stats;
create policy "Coach manage player_stats" on public.player_stats
  for all using (public.is_coach(auth.uid())) with check (public.is_coach(auth.uid()));

drop policy if exists "Auth read match_events" on public.match_events;
create policy "Auth read match_events" on public.match_events
  for select using (auth.role() = 'authenticated');
drop policy if exists "Admin manage match_events" on public.match_events;
drop policy if exists "Coach manage match_events" on public.match_events;
create policy "Coach manage match_events" on public.match_events
  for all using (public.is_coach(auth.uid())) with check (public.is_coach(auth.uid()));

drop policy if exists "Auth read match_team_stats" on public.match_team_stats;
create policy "Auth read match_team_stats" on public.match_team_stats
  for select using (auth.role() = 'authenticated');
drop policy if exists "Admin manage match_team_stats" on public.match_team_stats;
drop policy if exists "Coach manage match_team_stats" on public.match_team_stats;
create policy "Coach manage match_team_stats" on public.match_team_stats
  for all using (public.is_coach(auth.uid())) with check (public.is_coach(auth.uid()));

drop policy if exists "Auth read lineups" on public.lineups;
create policy "Auth read lineups" on public.lineups
  for select using (auth.role() = 'authenticated');
drop policy if exists "Admin manage lineups" on public.lineups;
drop policy if exists "Coach manage lineups" on public.lineups;
create policy "Coach manage lineups" on public.lineups
  for all using (public.is_coach(auth.uid())) with check (public.is_coach(auth.uid()));

-- Match Availability RLS:
-- Players can insert/update ONLY their own row, ONLY for upcoming matches in the future involving their team.
-- Coaches can read ONLY rows of players on their own team. Organizers can read all. Fans cannot read.
drop policy if exists "Auth read match_availability" on public.match_availability;
drop policy if exists "Own write match_availability" on public.match_availability;
drop policy if exists "Role scoped read match_availability" on public.match_availability;
drop policy if exists "Player insert own upcoming match_availability" on public.match_availability;
drop policy if exists "Player update own upcoming match_availability" on public.match_availability;

create policy "Role scoped read match_availability" on public.match_availability
  for select using (
    auth.uid() = player_id
    or public.is_organizer(auth.uid())
    or (
      public.is_coach(auth.uid())
      and exists (
        select 1 from public.profiles coach_p
        join public.profiles player_p on player_p.id = match_availability.player_id
        where coach_p.id = auth.uid()
          and coach_p.team_id is not null
          and coach_p.team_id = player_p.team_id
      )
    )
  );

create policy "Player insert own upcoming match_availability" on public.match_availability
  for insert with check (
    auth.uid() = player_id
    and public.is_player(auth.uid())
    and exists (
      select 1 from public.matches m
      join public.profiles p on p.id = auth.uid()
      where m.id = match_id
        and m.status = 'upcoming'
        and m.starts_at > now()
        and (p.team_id = m.home_team_id or p.team_id = m.away_team_id)
    )
  );

create policy "Player update own upcoming match_availability" on public.match_availability
  for update using (
    auth.uid() = player_id
    and public.is_player(auth.uid())
  ) with check (
    auth.uid() = player_id
    and public.is_player(auth.uid())
    and exists (
      select 1 from public.matches m
      join public.profiles p on p.id = auth.uid()
      where m.id = match_id
        and m.status = 'upcoming'
        and m.starts_at > now()
        and (p.team_id = m.home_team_id or p.team_id = m.away_team_id)
    )
  );

-- Posts / Comments / Reports: Coach and Organizer (staff) can announce, pin, delete any post/comment
drop policy if exists "Users insert own posts" on public.posts;
create policy "Users insert own posts" on public.posts
  for insert with check (
    auth.uid() = author_id
    and (is_announcement = false or public.is_staff(auth.uid()))
    and (is_pinned = false or public.is_staff(auth.uid()))
  );

drop policy if exists "Author or admin delete posts" on public.posts;
create policy "Author or admin delete posts" on public.posts
  for delete using (auth.uid() = author_id or public.is_staff(auth.uid()));

drop policy if exists "Admin update posts" on public.posts;
create policy "Admin update posts" on public.posts
  for update using (public.is_staff(auth.uid())) with check (public.is_staff(auth.uid()));

drop policy if exists "Users delete own comments" on public.comments;
create policy "Users delete own comments" on public.comments
  for delete using (auth.uid() = user_id or public.is_staff(auth.uid()));

drop policy if exists "Admin read reports" on public.reports;
create policy "Admin read reports" on public.reports
  for select using (public.is_staff(auth.uid()) or auth.uid() = reporter_id);

-- Chat rooms & messages: ONLY Coach can create official team rooms; Coach & Organizer can pin/delete messages
drop policy if exists "Users create clan or admin team" on public.chat_rooms;
create policy "Users create clan or coach team" on public.chat_rooms
  for insert with check (
    auth.uid() = created_by
    and (type = 'clan' or public.is_coach(auth.uid()))
  );

drop policy if exists "Sender or admin delete messages" on public.messages;
create policy "Sender or admin delete messages" on public.messages
  for delete using (auth.uid() = sender_id or public.is_staff(auth.uid()));

drop policy if exists "Admin pin messages" on public.messages;
create policy "Admin pin messages" on public.messages
  for update using (public.is_staff(auth.uid())) with check (public.is_staff(auth.uid()));

-- QR codes: ONLY Organizer can manage QR codes
drop policy if exists "Admin manage qr_codes" on public.qr_codes;
drop policy if exists "Organizer manage qr_codes" on public.qr_codes;
create policy "Organizer manage qr_codes" on public.qr_codes
  for all using (public.is_organizer(auth.uid())) with check (public.is_organizer(auth.uid()));

drop policy if exists "Authenticated read qr_scans" on public.qr_scans;
create policy "Authenticated read qr_scans" on public.qr_scans
  for select using (auth.uid() = user_id or public.is_organizer(auth.uid()));

-- Store products & orders: ONLY Organizer can manage products and view all orders
drop policy if exists "Organizer manage products" on public.products;
create policy "Organizer manage products" on public.products
  for all using (public.is_organizer(auth.uid())) with check (public.is_organizer(auth.uid()));

drop policy if exists "Own orders" on public.orders;
create policy "Own or organizer read orders" on public.orders
  for select using (auth.uid() = user_id or public.is_organizer(auth.uid()));

-- Notifications insert: Staff or self
drop policy if exists "Admin insert notifications" on public.notifications;
create policy "Staff insert notifications" on public.notifications
  for insert with check (public.is_staff(auth.uid()) or auth.uid() = user_id);

-- Fan ratings, votes, comments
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
create policy "Own or staff delete match_comments" on public.match_comments for delete using (auth.uid() = user_id or public.is_staff(auth.uid()));

-- ============================================================
-- 6. REALTIME PUBLICATION & GRANTS
-- ============================================================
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

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant all on all routines in schema public to anon, authenticated, service_role;
