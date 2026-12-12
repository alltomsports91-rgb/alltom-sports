-- FanZone Complete Idempotent Migration Bundle
-- Paste and run this entire file ONCE in Supabase Dashboard -> SQL Editor -> New Query.


-- ==========================================================
-- FILE: supabase/migrations/roles_availability.sql
-- ==========================================================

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


-- ==========================================================
-- FILE: supabase/migrations/chat_system.sql
-- ==========================================================

-- FanZone Migration: Role-Based Chat System (7 Room Types, Triggers, Moderation, Open DM, RLS)
-- Safe & idempotent: alters existing chat tables and creates new supporting tables cleanly.

-- ============================================================
-- 1. TEAM FOLLOWS TABLE (for Fans following teams -> team_announce)
-- ============================================================
create table if not exists public.team_follows (
  user_id uuid not null references public.profiles(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, team_id)
);

-- ============================================================
-- 2. ALTER CHAT_ROOMS, ROOM_MEMBERS, MESSAGES
-- ============================================================
do $$
declare
  c_name text;
begin
  for c_name in
    select conname
    from pg_constraint
    where conrelid = 'public.chat_rooms'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%type%'
  loop
    execute format('alter table public.chat_rooms drop constraint if exists %I', c_name);
  end loop;
end $$;

alter table public.chat_rooms
  add column if not exists avatar_url text,
  add column if not exists match_id uuid references public.matches(id) on delete cascade,
  add column if not exists opens_at timestamptz,
  add column if not exists closes_at timestamptz;

alter table public.chat_rooms
  alter column is_public set default false;

update public.chat_rooms
set type = 'clan'
where type not in ('team', 'team_announce', 'dm', 'match', 'clan', 'official', 'coaches_desk');

alter table public.chat_rooms
  add constraint chat_rooms_type_check
  check (type in ('team', 'team_announce', 'dm', 'match', 'clan', 'official', 'coaches_desk'));

create unique index if not exists idx_chat_rooms_unique_match
  on public.chat_rooms(match_id) where type = 'match' and match_id is not null;

create unique index if not exists idx_chat_rooms_unique_team_type
  on public.chat_rooms(team_id, type) where type in ('team', 'team_announce') and team_id is not null;

-- Room members with member_role
alter table public.room_members
  add column if not exists member_role text not null default 'member';

do $$
declare
  c_name text;
begin
  for c_name in
    select conname
    from pg_constraint
    where conrelid = 'public.room_members'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%member_role%'
  loop
    execute format('alter table public.room_members drop constraint if exists %I', c_name);
  end loop;
end $$;

alter table public.room_members
  add constraint room_members_role_check
  check (member_role in ('admin', 'member', 'read_only'));

-- Messages extensions (nullable sender_id for system messages, kind, reply_to, deleted_at)
alter table public.messages
  alter column sender_id drop not null;

alter table public.messages
  add column if not exists kind text not null default 'text',
  add column if not exists reply_to uuid references public.messages(id) on delete set null,
  add column if not exists deleted_at timestamptz;

do $$
declare
  c_name text;
begin
  for c_name in
    select conname
    from pg_constraint
    where conrelid = 'public.messages'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%kind%'
  loop
    execute format('alter table public.messages drop constraint if exists %I', c_name);
  end loop;
end $$;

alter table public.messages
  add constraint messages_kind_check
  check (kind in ('text', 'image', 'system', 'poll'));

create index if not exists idx_messages_room_created_desc
  on public.messages(room_id, created_at desc);

-- ============================================================
-- 3. SUPPORTING TABLES (reactions, reads, reports, mutes)
-- ============================================================
create table if not exists public.message_reactions (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

create table if not exists public.room_reads (
  room_id uuid not null references public.chat_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table if not exists public.message_reports (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.room_mutes (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.chat_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  muted_until timestamptz not null,
  muted_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (room_id, user_id)
);

-- ============================================================
-- 4. STORAGE BUCKET FOR CHAT IMAGES
-- ============================================================
insert into storage.buckets (id, name, public)
values ('chat', 'chat', true)
on conflict (id) do nothing;

drop policy if exists "Public read chat bucket" on storage.objects;
create policy "Public read chat bucket"
  on storage.objects for select
  using (bucket_id = 'chat');

drop policy if exists "Authenticated upload chat bucket" on storage.objects;
create policy "Authenticated upload chat bucket"
  on storage.objects for insert
  with check (bucket_id = 'chat' and auth.role() = 'authenticated');

-- ============================================================
-- 5. SINGLETON ROOMS (official & coaches_desk) + AUTOMATION TRIGGERS
-- ============================================================
create or replace function public.ensure_singleton_chat_rooms()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_official_id uuid;
  v_desk_id uuid;
begin
  select id into v_official_id from public.chat_rooms where type = 'official' limit 1;
  if v_official_id is null then
    insert into public.chat_rooms (name, type, description, is_public)
    values (
      'Official Updates',
      'official',
      'Event-wide organizer notices and club announcements.',
      true
    )
    returning id into v_official_id;
  end if;

  select id into v_desk_id from public.chat_rooms where type = 'coaches_desk' limit 1;
  if v_desk_id is null then
    insert into public.chat_rooms (name, type, description, is_public)
    values (
      'Coaches Desk',
      'coaches_desk',
      'Private coordination channel for team coaches and event organizers.',
      false
    )
    returning id into v_desk_id;
  end if;
end;
$$;

select public.ensure_singleton_chat_rooms();

create or replace function public.ensure_team_chat_rooms(p_team_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_team_name text;
  v_logo text;
begin
  if p_team_id is null then return; end if;
  select name, logo_url into v_team_name, v_logo from public.teams where id = p_team_id;
  if v_team_name is null then return; end if;

  insert into public.chat_rooms (name, type, team_id, avatar_url, description, is_public)
  values (
    v_team_name || ' Squad',
    'team',
    p_team_id,
    v_logo,
    'Private tactics and logistics locker for ' || v_team_name || ' players and coach.',
    false
  )
  on conflict (team_id, type) where type in ('team', 'team_announce') and team_id is not null
  do nothing;

  insert into public.chat_rooms (name, type, team_id, avatar_url, description, is_public)
  values (
    v_team_name || ' Announcements',
    'team_announce',
    p_team_id,
    v_logo,
    'Official announcements from the ' || v_team_name || ' coaching staff.',
    false
  )
  on conflict (team_id, type) where type in ('team', 'team_announce') and team_id is not null
  do nothing;
end;
$$;

-- Trigger 1 & 4: Sync profile role/team memberships on profile insert or update
create or replace function public.sync_profile_chat_memberships()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_official_id uuid;
  v_desk_id uuid;
  v_team_room_id uuid;
  v_announce_room_id uuid;
  v_role text := case when new.role = 'org' then 'organizer' else new.role end;
begin
  perform public.ensure_singleton_chat_rooms();
  select id into v_official_id from public.chat_rooms where type = 'official' limit 1;
  select id into v_desk_id from public.chat_rooms where type = 'coaches_desk' limit 1;

  -- Everyone joins official (organizer=admin, others=read_only)
  if v_official_id is not null then
    insert into public.room_members (room_id, user_id, member_role)
    values (v_official_id, new.id, case when v_role = 'organizer' then 'admin' else 'read_only' end)
    on conflict (room_id, user_id) do update
      set member_role = excluded.member_role;
  end if;

  -- Coaches & Organizers join coaches_desk
  if v_desk_id is not null then
    if v_role in ('coach', 'organizer') then
      insert into public.room_members (room_id, user_id, member_role)
      values (v_desk_id, new.id, case when v_role = 'organizer' then 'admin' else 'member' end)
      on conflict (room_id, user_id) do update
        set member_role = excluded.member_role;
    else
      delete from public.room_members where room_id = v_desk_id and user_id = new.id;
    end if;
  end if;

  -- If team_id changed on update, remove old auto-synced team/team_announce memberships
  if tg_op = 'UPDATE' and old.team_id is distinct from new.team_id and old.team_id is not null then
    delete from public.room_members rm
    using public.chat_rooms cr
    where rm.room_id = cr.id
      and rm.user_id = new.id
      and cr.team_id = old.team_id
      and cr.type in ('team', 'team_announce');
  end if;

  -- Add memberships for new team_id
  if new.team_id is not null then
    perform public.ensure_team_chat_rooms(new.team_id);
    select id into v_team_room_id from public.chat_rooms where team_id = new.team_id and type = 'team' limit 1;
    select id into v_announce_room_id from public.chat_rooms where team_id = new.team_id and type = 'team_announce' limit 1;

    if v_role in ('player', 'coach') and v_team_room_id is not null then
      insert into public.room_members (room_id, user_id, member_role)
      values (v_team_room_id, new.id, case when v_role = 'coach' then 'admin' else 'member' end)
      on conflict (room_id, user_id) do update set member_role = excluded.member_role;
    end if;

    if v_announce_room_id is not null then
      if v_role = 'coach' then
        insert into public.room_members (room_id, user_id, member_role)
        values (v_announce_room_id, new.id, 'admin')
        on conflict (room_id, user_id) do update set member_role = 'admin';
      elsif v_role in ('player', 'fan') then
        insert into public.room_members (room_id, user_id, member_role)
        values (v_announce_room_id, new.id, 'read_only')
        on conflict (room_id, user_id) do update set member_role = 'read_only';
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_sync_profile_chat_memberships on public.profiles;
create trigger trg_sync_profile_chat_memberships
  after insert or update of team_id, role on public.profiles
  for each row execute function public.sync_profile_chat_memberships();

-- Trigger 2: Fan follows / unfollows a team -> sync team_announce read_only
create or replace function public.sync_team_follow_announce()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_announce_id uuid;
begin
  if tg_op = 'INSERT' then
    perform public.ensure_team_chat_rooms(new.team_id);
    select id into v_announce_id from public.chat_rooms
    where team_id = new.team_id and type = 'team_announce' limit 1;

    if v_announce_id is not null then
      insert into public.room_members (room_id, user_id, member_role)
      values (v_announce_id, new.user_id, 'read_only')
      on conflict (room_id, user_id) do nothing;
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    select id into v_announce_id from public.chat_rooms
    where team_id = old.team_id and type = 'team_announce' limit 1;

    if v_announce_id is not null then
      delete from public.room_members
      where room_id = v_announce_id
        and user_id = old.user_id
        and member_role = 'read_only'
        and not exists (
          select 1 from public.profiles p where p.id = old.user_id and p.team_id = old.team_id
        );
    end if;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_sync_team_follow_announce on public.team_follows;
create trigger trg_sync_team_follow_announce
  after insert or delete on public.team_follows
  for each row execute function public.sync_team_follow_announce();

-- Trigger 3: Auto-create Match Day Room when an upcoming match is inserted
create or replace function public.create_match_chat_room()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_home text;
  v_away text;
begin
  if new.status = 'upcoming' or new.status = 'completed' then
    select name into v_home from public.teams where id = new.home_team_id;
    select name into v_away from public.teams where id = new.away_team_id;

    insert into public.chat_rooms (
      name,
      type,
      match_id,
      team_id,
      description,
      is_public,
      opens_at,
      closes_at
    )
    values (
      coalesce(v_home, 'Home') || ' vs ' || coalesce(v_away, 'Away'),
      'match',
      new.id,
      new.home_team_id,
      'Match Day Room • ' || new.venue,
      true,
      new.starts_at - interval '2 hours',
      new.starts_at + interval '26 hours'
    )
    on conflict (match_id) where type = 'match' and match_id is not null
    do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_create_match_chat_room on public.matches;
create trigger trg_create_match_chat_room
  after insert on public.matches
  for each row execute function public.create_match_chat_room();

-- Backfill rooms and memberships for existing teams, matches, and profiles
do $$
declare
  t record;
  m record;
  p record;
begin
  perform public.ensure_singleton_chat_rooms();

  for t in select id from public.teams loop
    perform public.ensure_team_chat_rooms(t.id);
  end loop;

  for m in select id, home_team_id, away_team_id, starts_at, venue from public.matches loop
    insert into public.chat_rooms (name, type, match_id, team_id, description, is_public, opens_at, closes_at)
    values (
      coalesce((select name from public.teams where id = m.home_team_id), 'Home') || ' vs ' ||
      coalesce((select name from public.teams where id = m.away_team_id), 'Away'),
      'match',
      m.id,
      m.home_team_id,
      'Match Day Room • ' || m.venue,
      true,
      m.starts_at - interval '2 hours',
      m.starts_at + interval '26 hours'
    )
    on conflict (match_id) where type = 'match' and match_id is not null
    do nothing;
  end loop;

  for p in select id from public.profiles loop
    update public.profiles set name = name where id = p.id;
  end loop;
end $$;

-- ============================================================
-- 6. RPC: open_dm(p_player_id)
-- ============================================================
create or replace function public.open_dm(p_player_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_coach_id uuid := auth.uid();
  v_coach public.profiles%rowtype;
  v_player public.profiles%rowtype;
  v_room_id uuid;
begin
  if v_coach_id is null then
    raise exception 'Unauthorized';
  end if;

  select * into v_coach from public.profiles where id = v_coach_id;
  select * into v_player from public.profiles where id = p_player_id;

  if v_coach.role <> 'coach' then
    raise exception 'Only coaches can open a player DM';
  end if;
  if v_player.id is null or v_player.role <> 'player' then
    raise exception 'Target user must be a player';
  end if;
  if v_coach.team_id is null or v_coach.team_id <> v_player.team_id then
    raise exception 'Coach can only message players on their own team';
  end if;

  select cr.id into v_room_id
  from public.chat_rooms cr
  where cr.type = 'dm'
    and exists (select 1 from public.room_members m1 where m1.room_id = cr.id and m1.user_id = v_coach_id)
    and exists (select 1 from public.room_members m2 where m2.room_id = cr.id and m2.user_id = p_player_id)
  limit 1;

  if v_room_id is not null then
    return v_room_id;
  end if;

  insert into public.chat_rooms (name, type, team_id, description, is_public, created_by)
  values (
    v_player.name || ' • Coach DM',
    'dm',
    v_coach.team_id,
    'Private 1:1 thread between ' || v_coach.name || ' and ' || v_player.name,
    false,
    v_coach_id
  )
  returning id into v_room_id;

  insert into public.room_members (room_id, user_id, member_role)
  values
    (v_room_id, v_coach_id, 'member'),
    (v_room_id, p_player_id, 'member')
  on conflict (room_id, user_id) do nothing;

  return v_room_id;
end;
$$;

-- ============================================================
-- 7. PER-ROOM MATRIX RLS FUNCTIONS & POLICIES
-- ============================================================
create or replace function public.can_access_chat_room(p_room_id uuid, p_uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.chat_rooms cr
    left join public.profiles p on p.id = p_uid
    where cr.id = p_room_id
      and p_uid is not null
      and (
        cr.type in ('official', 'match')
        or (cr.type = 'coaches_desk' and p.role in ('coach', 'organizer'))
        or (cr.type = 'clan' and (
          cr.is_public = true
          or p.role = 'organizer'
          or exists (select 1 from public.room_members rm where rm.room_id = cr.id and rm.user_id = p_uid)
        ))
        or (cr.type = 'team' and (
          p.role = 'organizer'
          or (p.role in ('player', 'coach') and p.team_id is not null and p.team_id = cr.team_id)
        ))
        or (cr.type = 'team_announce' and (
          p.role = 'organizer'
          or (p.team_id is not null and p.team_id = cr.team_id)
          or exists (select 1 from public.team_follows tf where tf.user_id = p_uid and tf.team_id = cr.team_id)
        ))
        or (cr.type = 'dm' and p.role in ('player', 'coach') and exists (
          select 1 from public.room_members rm where rm.room_id = cr.id and rm.user_id = p_uid
        ))
      )
  );
$$;

create or replace function public.can_write_chat_room(p_room_id uuid, p_uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.chat_rooms cr
    join public.profiles p on p.id = p_uid
    left join public.room_members rm on rm.room_id = cr.id and rm.user_id = p_uid
    where cr.id = p_room_id
      and (cr.opens_at is null or now() >= cr.opens_at)
      and (cr.closes_at is null or now() <= cr.closes_at)
      and not exists (
        select 1 from public.room_mutes mu
        where mu.room_id = cr.id and mu.user_id = p_uid and mu.muted_until > now()
      )
      and (rm.member_role is null or rm.member_role <> 'read_only')
      and (
        (cr.type = 'team' and p.role in ('player', 'coach') and p.team_id = cr.team_id)
        or (cr.type = 'team_announce' and p.role = 'coach' and p.team_id = cr.team_id)
        or (cr.type = 'dm' and p.role in ('player', 'coach') and rm.user_id is not null)
        or (cr.type = 'match')
        or (cr.type = 'clan' and rm.user_id is not null)
        or (cr.type = 'official' and p.role = 'organizer')
        or (cr.type = 'coaches_desk' and p.role in ('coach', 'organizer'))
      )
  );
$$;

create or replace function public.can_moderate_chat_room(p_room_id uuid, p_uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.chat_rooms cr
    join public.profiles p on p.id = p_uid
    left join public.room_members rm on rm.room_id = cr.id and rm.user_id = p_uid
    where cr.id = p_room_id
      and (
        (cr.type in ('team', 'team_announce') and p.role = 'coach' and p.team_id = cr.team_id)
        or (cr.type = 'match' and p.role in ('coach', 'organizer'))
        or (cr.type in ('official', 'coaches_desk') and p.role = 'organizer')
        or (cr.type = 'clan' and (p.role = 'organizer' or cr.created_by = p_uid or rm.member_role = 'admin'))
      )
  );
$$;

alter table public.team_follows enable row level security;
alter table public.message_reactions enable row level security;
alter table public.room_reads enable row level security;
alter table public.message_reports enable row level security;
alter table public.room_mutes enable row level security;

drop policy if exists "Public read team_follows" on public.team_follows;
create policy "Public read team_follows" on public.team_follows for select using (true);
drop policy if exists "Own write team_follows" on public.team_follows;
create policy "Own write team_follows" on public.team_follows for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- chat_rooms RLS
drop policy if exists "Public read chat_rooms" on public.chat_rooms;
drop policy if exists "Role read chat_rooms" on public.chat_rooms;
create policy "Role read chat_rooms" on public.chat_rooms
  for select using (public.can_access_chat_room(id, auth.uid()));

drop policy if exists "Users create clan or coach team" on public.chat_rooms;
drop policy if exists "Create clans only directly" on public.chat_rooms;
create policy "Create clans only directly" on public.chat_rooms
  for insert with check (
    auth.uid() = created_by and type = 'clan'
  );

-- room_members RLS
drop policy if exists "Public read room_members" on public.room_members;
drop policy if exists "Scoped read room_members" on public.room_members;
create policy "Scoped read room_members" on public.room_members
  for select using (public.can_access_chat_room(room_id, auth.uid()));

drop policy if exists "Users join leave rooms" on public.room_members;
drop policy if exists "Users join public or clan rooms" on public.room_members;
create policy "Users join public or clan rooms" on public.room_members
  for insert with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.chat_rooms cr
      where cr.id = room_id
        and ((cr.type = 'clan' and cr.is_public = true) or cr.type in ('match', 'official'))
    )
  );
drop policy if exists "Users leave clans" on public.room_members;
create policy "Users leave clans" on public.room_members
  for delete using (
    auth.uid() = user_id
    and exists (select 1 from public.chat_rooms cr where cr.id = room_id and cr.type = 'clan')
  );

-- messages RLS
drop policy if exists "Authenticated read messages" on public.messages;
drop policy if exists "Matrix read messages" on public.messages;
create policy "Matrix read messages" on public.messages
  for select using (public.can_access_chat_room(room_id, auth.uid()));

drop policy if exists "Users send own messages" on public.messages;
drop policy if exists "Matrix insert messages" on public.messages;
create policy "Matrix insert messages" on public.messages
  for insert with check (
    auth.uid() = sender_id
    and public.can_write_chat_room(room_id, auth.uid())
  );

drop policy if exists "Sender or admin delete messages" on public.messages;
drop policy if exists "Admin pin messages" on public.messages;
drop policy if exists "Author or moderator update messages" on public.messages;
create policy "Author or moderator update messages" on public.messages
  for update using (
    auth.uid() = sender_id or public.can_moderate_chat_room(room_id, auth.uid())
  )
  with check (
    auth.uid() = sender_id or public.can_moderate_chat_room(room_id, auth.uid())
  );

-- reactions, reads, reports, mutes RLS
drop policy if exists "Access read message_reactions" on public.message_reactions;
create policy "Access read message_reactions" on public.message_reactions
  for select using (
    exists (
      select 1 from public.messages m
      where m.id = message_id and public.can_access_chat_room(m.room_id, auth.uid())
    )
  );
drop policy if exists "Own toggle message_reactions" on public.message_reactions;
create policy "Own toggle message_reactions" on public.message_reactions
  for all using (
    auth.uid() = user_id
    and exists (
      select 1 from public.messages m
      where m.id = message_id and public.can_access_chat_room(m.room_id, auth.uid())
    )
  )
  with check (auth.uid() = user_id);

drop policy if exists "Own room_reads" on public.room_reads;
create policy "Own room_reads" on public.room_reads
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Insert message_reports" on public.message_reports;
create policy "Insert message_reports" on public.message_reports
  for insert with check (auth.uid() = reporter_id);
drop policy if exists "Staff read message_reports" on public.message_reports;
create policy "Staff read message_reports" on public.message_reports
  for select using (auth.uid() = reporter_id or public.is_staff(auth.uid()));

drop policy if exists "Read own or moderated room_mutes" on public.room_mutes;
create policy "Read own or moderated room_mutes" on public.room_mutes
  for select using (auth.uid() = user_id or public.can_moderate_chat_room(room_id, auth.uid()));
drop policy if exists "Moderator manage room_mutes" on public.room_mutes;
create policy "Moderator manage room_mutes" on public.room_mutes
  for all using (public.can_moderate_chat_room(room_id, auth.uid()))
  with check (public.can_moderate_chat_room(room_id, auth.uid()));

-- ============================================================
-- 8. REALTIME PUBLICATION & GRANTS
-- ============================================================
do $$
begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.message_reactions;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.room_members;
exception when duplicate_object then null;
end $$;

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant all on all routines in schema public to anon, authenticated, service_role;


-- ==========================================================
-- FILE: supabase/migrations/friend_dm.sql
-- ==========================================================

-- FanZone Migration: Friends-Only Direct Messages (friend_dm), Blocks, Mutual Follow Enforcement, and Message Report Room Tracking
-- Safe & idempotent (run after roles_availability.sql and chat_system.sql).

-- ============================================================
-- 1. CHAT_ROOMS & MESSAGE_REPORTS EXTENSIONS
-- ============================================================
alter table public.chat_rooms
  alter column name drop not null;

alter table public.chat_rooms
  add column if not exists dm_key text;

do $$
declare
  c_name text;
begin
  for c_name in
    select conname
    from pg_constraint
    where conrelid = 'public.chat_rooms'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%type%'
  loop
    execute format('alter table public.chat_rooms drop constraint if exists %I', c_name);
  end loop;
end $$;

alter table public.chat_rooms
  add constraint chat_rooms_type_check
  check (type in ('team', 'team_announce', 'dm', 'friend_dm', 'match', 'clan', 'official', 'coaches_desk'));

create unique index if not exists idx_chat_rooms_friend_dm_key
  on public.chat_rooms(dm_key) where type = 'friend_dm' and dm_key is not null;

alter table public.message_reports
  add column if not exists room_id uuid references public.chat_rooms(id) on delete cascade;

-- ============================================================
-- 2. BLOCKS TABLE & RLS
-- ============================================================
create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

alter table public.blocks enable row level security;

drop policy if exists "Blocker read own blocks" on public.blocks;
create policy "Blocker read own blocks" on public.blocks
  for select using (auth.uid() = blocker_id);

drop policy if exists "Blocker insert own blocks" on public.blocks;
create policy "Blocker insert own blocks" on public.blocks
  for insert with check (auth.uid() = blocker_id);

drop policy if exists "Blocker delete own blocks" on public.blocks;
create policy "Blocker delete own blocks" on public.blocks
  for delete using (auth.uid() = blocker_id);

-- Trigger: blocking automatically removes follows in both directions
create or replace function public.cleanup_follows_on_block()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.follows
  where (follower_id = new.blocker_id and following_id = new.blocked_id)
     or (follower_id = new.blocked_id and following_id = new.blocker_id);
  return new;
end;
$$;

drop trigger if exists trg_cleanup_follows_on_block on public.blocks;
create trigger trg_cleanup_follows_on_block
  after insert on public.blocks
  for each row execute function public.cleanup_follows_on_block();

-- ============================================================
-- 3. HELPER FUNCTIONS & RPCS (are_friends, friend_dm_key, open_friend_dm, list_friends)
-- ============================================================
create or replace function public.friend_dm_key(a uuid, b uuid)
returns text
language sql
immutable
as $$
  select least(a::text, b::text) || ':' || greatest(a::text, b::text);
$$;

create or replace function public.are_friends(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select a is not null
    and b is not null
    and a <> b
    and exists (select 1 from public.profiles p1 where p1.id = a and p1.role = 'fan')
    and exists (select 1 from public.profiles p2 where p2.id = b and p2.role = 'fan')
    and exists (select 1 from public.follows f1 where f1.follower_id = a and f1.following_id = b)
    and exists (select 1 from public.follows f2 where f2.follower_id = b and f2.following_id = a)
    and not exists (
      select 1 from public.blocks bl
      where (bl.blocker_id = a and bl.blocked_id = b)
         or (bl.blocker_id = b and bl.blocked_id = a)
    );
$$;

create or replace function public.open_friend_dm(friend_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller uuid := auth.uid();
  v_key text;
  v_room_id uuid;
begin
  if v_caller is null then
    raise exception 'Unauthorized';
  end if;
  if friend_id is null or friend_id = v_caller then
    raise exception 'Cannot message yourself';
  end if;
  if not public.are_friends(v_caller, friend_id) then
    raise exception 'You can only message fans who mutually follow you and are not blocked';
  end if;

  v_key := public.friend_dm_key(v_caller, friend_id);

  select id into v_room_id
  from public.chat_rooms
  where type = 'friend_dm' and dm_key = v_key
  limit 1;

  if v_room_id is null then
    insert into public.chat_rooms (type, name, is_public, dm_key, created_by)
    values ('friend_dm', null, false, v_key, v_caller)
    on conflict (dm_key) where type = 'friend_dm' and dm_key is not null
    do update set dm_key = excluded.dm_key
    returning id into v_room_id;
  end if;

  insert into public.room_members (room_id, user_id, member_role)
  values
    (v_room_id, v_caller, 'member'),
    (v_room_id, friend_id, 'member')
  on conflict (room_id, user_id) do nothing;

  return v_room_id;
end;
$$;

create or replace function public.list_friends()
returns table (
  id uuid,
  name text,
  avatar_url text,
  role text
)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.name, p.avatar_url, p.role
  from public.profiles p
  where auth.uid() is not null
    and public.are_friends(auth.uid(), p.id)
  order by p.name asc;
$$;

-- ============================================================
-- 4. UPDATE CHAT ACCESS / WRITE / MODERATE RLS FUNCTIONS FOR friend_dm
-- ============================================================
create or replace function public.can_access_chat_room(p_room_id uuid, p_uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.chat_rooms cr
    left join public.profiles p on p.id = p_uid
    where cr.id = p_room_id
      and p_uid is not null
      and (
        cr.type in ('official', 'match')
        or (cr.type = 'coaches_desk' and p.role in ('coach', 'organizer'))
        or (cr.type = 'clan' and (
          cr.is_public = true
          or p.role = 'organizer'
          or exists (select 1 from public.room_members rm where rm.room_id = cr.id and rm.user_id = p_uid)
        ))
        or (cr.type = 'team' and (
          p.role = 'organizer'
          or (p.role in ('player', 'coach') and p.team_id is not null and p.team_id = cr.team_id)
        ))
        or (cr.type = 'team_announce' and (
          p.role = 'organizer'
          or (p.team_id is not null and p.team_id = cr.team_id)
          or exists (select 1 from public.team_follows tf where tf.user_id = p_uid and tf.team_id = cr.team_id)
        ))
        or (cr.type = 'dm' and p.role in ('player', 'coach') and exists (
          select 1 from public.room_members rm where rm.room_id = cr.id and rm.user_id = p_uid
        ))
        or (cr.type = 'friend_dm' and p.role = 'fan'
          and exists (select 1 from public.room_members rm where rm.room_id = cr.id and rm.user_id = p_uid)
          and not exists (
            select 1 from public.room_members peer
            join public.blocks bl on bl.blocker_id = p_uid and bl.blocked_id = peer.user_id
            where peer.room_id = cr.id and peer.user_id <> p_uid
          )
        )
      )
  );
$$;

create or replace function public.can_write_chat_room(p_room_id uuid, p_uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.chat_rooms cr
    join public.profiles p on p.id = p_uid
    left join public.room_members rm on rm.room_id = cr.id and rm.user_id = p_uid
    where cr.id = p_room_id
      and (cr.opens_at is null or now() >= cr.opens_at)
      and (cr.closes_at is null or now() <= cr.closes_at)
      and not exists (
        select 1 from public.room_mutes mu
        where mu.room_id = cr.id and mu.user_id = p_uid and mu.muted_until > now()
      )
      and (rm.member_role is null or rm.member_role <> 'read_only')
      and (
        (cr.type = 'team' and p.role in ('player', 'coach') and p.team_id = cr.team_id)
        or (cr.type = 'team_announce' and p.role = 'coach' and p.team_id = cr.team_id)
        or (cr.type = 'dm' and p.role in ('player', 'coach') and rm.user_id is not null)
        or (cr.type = 'friend_dm' and p.role = 'fan' and rm.user_id is not null and exists (
          select 1 from public.room_members peer
          where peer.room_id = cr.id
            and peer.user_id <> p_uid
            and public.are_friends(p_uid, peer.user_id)
        ))
        or (cr.type = 'match')
        or (cr.type = 'clan' and rm.user_id is not null)
        or (cr.type = 'official' and p.role = 'organizer')
        or (cr.type = 'coaches_desk' and p.role in ('coach', 'organizer'))
      )
  );
$$;

create or replace function public.can_moderate_chat_room(p_room_id uuid, p_uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.chat_rooms cr
    join public.profiles p on p.id = p_uid
    left join public.room_members rm on rm.room_id = cr.id and rm.user_id = p_uid
    where cr.id = p_room_id
      and (
        (cr.type in ('team', 'team_announce') and p.role = 'coach' and p.team_id = cr.team_id)
        or (cr.type = 'match' and p.role in ('coach', 'organizer'))
        or (cr.type in ('official', 'coaches_desk') and p.role = 'organizer')
        or (cr.type = 'clan' and (p.role = 'organizer' or cr.created_by = p_uid or rm.member_role = 'admin'))
      )
  );
$$;

-- ============================================================
-- 5. REALTIME & GRANTS
-- ============================================================
do $$
begin
  alter publication supabase_realtime add table public.blocks;
exception when duplicate_object then null;
end $$;

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant all on all routines in schema public to anon, authenticated, service_role;


-- ==========================================================
-- FILE: supabase/migrations/money_wallet.sql
-- ==========================================================

-- FanZone Two-Balance Wallet (Points + Money in INR) Migration
-- Idempotent: safe to re-run multiple times in Supabase SQL Editor.

-- 1. Profiles: add money_balance (INR) separate from points_balance
alter table public.profiles
  add column if not exists money_balance numeric(12,2) not null default 0;

alter table public.profiles
  drop constraint if exists profiles_money_balance_check;
alter table public.profiles
  add constraint profiles_money_balance_check check (money_balance >= 0);

-- Prevent authenticated client sessions from directly modifying balance columns on profiles
create or replace function public.protect_profile_balances()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_setting('app.bypass_balance_guard', true) = '1' then
    return new;
  end if;

  if auth.role() in ('authenticated', 'anon') then
    if new.money_balance is distinct from old.money_balance
       or new.points_balance is distinct from old.points_balance
       or new.lifetime_points is distinct from old.lifetime_points then
      raise exception 'Forbidden: wallet balances can only be updated by verified server actions.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_protect_profile_balances on public.profiles;
create trigger trg_protect_profile_balances
before update on public.profiles
for each row execute function public.protect_profile_balances();

-- 2. Money Ledger table (immutable financial trail)
create table if not exists public.money_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  delta numeric(12,2) not null,
  kind text not null check (kind in ('topup','purchase','refund','adjustment')),
  reason text not null,
  ref_type text,
  ref_id text,
  balance_after numeric(12,2) not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_money_ledger_user_created
  on public.money_ledger (user_id, created_at desc);

create unique index if not exists idx_money_ledger_idempotent_ref
  on public.money_ledger (kind, ref_type, ref_id)
  where ref_type is not null and ref_id is not null;

-- 3. Wallet Top-Ups table (tracks Razorpay orders/payments)
create table if not exists public.wallet_topups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount numeric(12,2) not null check (amount >= 10 and amount <= 5000),
  razorpay_order_id text unique not null,
  razorpay_payment_id text unique null,
  status text not null default 'created' check (status in ('created','paid','failed','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_wallet_topups_user_created
  on public.wallet_topups (user_id, created_at desc);

-- 4. Orders: payment_method, wallet_amount, refunded_at, paid/refunded statuses
alter table public.orders
  add column if not exists payment_method text not null default 'wallet',
  add column if not exists wallet_amount numeric(12,2) not null default 0,
  add column if not exists points_used int not null default 0,
  add column if not exists refunded_at timestamptz null;

alter table public.orders
  alter column subtotal type numeric(12,2),
  alter column discount type numeric(12,2),
  alter column total type numeric(12,2);

alter table public.orders
  drop constraint if exists orders_status_check;
alter table public.orders
  add constraint orders_status_check
  check (status in ('confirmed','paid','refunded','cancelled'));

-- 5. RLS for money_ledger, wallet_topups, orders
alter table public.money_ledger enable row level security;
alter table public.wallet_topups enable row level security;
alter table public.orders enable row level security;

drop policy if exists "money_ledger_select_own" on public.money_ledger;
create policy "money_ledger_select_own" on public.money_ledger
  for select using (auth.uid() = user_id);

drop policy if exists "wallet_topups_select_own" on public.wallet_topups;
create policy "wallet_topups_select_own" on public.wallet_topups
  for select using (auth.uid() = user_id);

drop policy if exists "orders_select_own_or_organizer" on public.orders;
create policy "orders_select_own_or_organizer" on public.orders
  for select using (
    auth.uid() = user_id
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'organizer'
    )
  );

-- Explicit table privileges (no client INSERT/UPDATE/DELETE on ledgers/topups)
revoke insert, update, delete on public.money_ledger from anon, authenticated;
revoke insert, update, delete on public.wallet_topups from anon, authenticated;
grant select on public.money_ledger, public.wallet_topups to authenticated;
grant all on public.money_ledger, public.wallet_topups, public.orders to service_role;

-- 6. Atomic & Idempotent Top-up Credit RPC
create or replace function public.credit_topup(
  p_topup_id uuid,
  p_payment_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_topup public.wallet_topups%rowtype;
  v_profile public.profiles%rowtype;
  v_new_balance numeric(12,2);
begin
  select * into v_topup
  from public.wallet_topups
  where id = p_topup_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Top-up record not found.');
  end if;

  select * into v_profile
  from public.profiles
  where id = v_topup.user_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'User profile not found.');
  end if;

  -- Idempotency check
  if v_topup.status = 'paid' or exists (
    select 1 from public.money_ledger
    where kind = 'topup' and ref_type = 'wallet_topup' and ref_id = p_topup_id::text
  ) then
    return jsonb_build_object(
      'ok', true,
      'already_credited', true,
      'new_balance', v_profile.money_balance,
      'amount', v_topup.amount
    );
  end if;

  if p_payment_id is not null and exists (
    select 1 from public.wallet_topups
    where razorpay_payment_id = p_payment_id and id <> p_topup_id
  ) then
    return jsonb_build_object('ok', false, 'error', 'Payment ID already associated with another top-up.');
  end if;

  if (v_profile.money_balance + v_topup.amount) > 10000 then
    return jsonb_build_object('ok', false, 'error', 'Wallet balance cap (Rs 10,000) exceeded.');
  end if;

  update public.wallet_topups
  set status = 'paid',
      razorpay_payment_id = coalesce(razorpay_payment_id, p_payment_id),
      updated_at = now()
  where id = p_topup_id;

  perform set_config('app.bypass_balance_guard', '1', true);

  update public.profiles
  set money_balance = money_balance + v_topup.amount
  where id = v_topup.user_id
  returning money_balance into v_new_balance;

  insert into public.money_ledger (
    user_id, delta, kind, reason, ref_type, ref_id, balance_after
  ) values (
    v_topup.user_id,
    v_topup.amount,
    'topup',
    'Wallet top-up (Test Mode)',
    'wallet_topup',
    p_topup_id::text,
    v_new_balance
  );

  insert into public.notifications (user_id, text, type, link)
  values (
    v_topup.user_id,
    '₹' || to_char(v_topup.amount, 'FM9999990.00') || ' added to your wallet',
    'wallet_topup',
    '/wallet'
  );

  return jsonb_build_object(
    'ok', true,
    'already_credited', false,
    'new_balance', v_new_balance,
    'amount', v_topup.amount
  );
end;
$$;

-- 7. Atomic Store Order Placement RPC (server prices, stock, coupon, points cap, wallet debit, dual ledgers)
create or replace function public.place_order(
  p_user_id uuid,
  p_items jsonb,
  p_coupon_code text,
  p_use_points bool,
  p_address jsonb,
  p_payment_method text default 'wallet'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item jsonb;
  v_product public.products%rowtype;
  v_profile public.profiles%rowtype;
  v_qty int;
  v_subtotal numeric(12,2) := 0;
  v_coupon_discount numeric(12,2) := 0;
  v_points_discount numeric(12,2) := 0;
  v_total_discount numeric(12,2) := 0;
  v_total numeric(12,2) := 0;
  v_points_balance int := 0;
  v_points_used int := 0;
  v_max_points_discount numeric(12,2) := 0;
  v_max_usable_points int := 0;
  v_user_coupon record;
  v_normalized_items jsonb := '[]'::jsonb;
  v_order_id uuid;
  v_new_money_balance numeric(12,2);
  v_wallet_amount numeric(12,2) := 0;
  v_clean_coupon text := nullif(upper(trim(coalesce(p_coupon_code, ''))), '');
begin
  if p_payment_method not in ('wallet', 'mock_fallback') then
    return jsonb_build_object('ok', false, 'error', 'Invalid payment method.');
  end if;

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    return jsonb_build_object('ok', false, 'error', 'Cart is empty.');
  end if;

  -- Inner subtransaction guarantees ALL mutations roll back cleanly if ANY check fails
  begin
    select * into v_profile
    from public.profiles
    where id = p_user_id
    for update;

    if not found then
      raise exception 'User profile not found.';
    end if;

    v_points_balance := v_profile.points_balance;
    v_new_money_balance := v_profile.money_balance;

    for v_item in select * from jsonb_array_elements(p_items)
    loop
      v_qty := coalesce((v_item->>'quantity')::int, 0);
      if v_qty <= 0 then
        raise exception 'Invalid item quantity.';
      end if;

      select * into v_product
      from public.products
      where id = (v_item->>'product_id')::uuid
      for update;

      if not found then
        raise exception 'One or more products not found.';
      end if;

      if v_product.stock < v_qty then
        raise exception 'Insufficient stock for %', v_product.name;
      end if;

      update public.products set stock = stock - v_qty where id = v_product.id;

      v_subtotal := v_subtotal + (v_product.price * v_qty);
      v_normalized_items := v_normalized_items || jsonb_build_array(
        jsonb_build_object(
          'product_id', v_product.id,
          'name', v_product.name,
          'price', v_product.price,
          'size', coalesce(v_item->>'size', 'One Size'),
          'quantity', v_qty,
          'image', coalesce(v_product.images->>0, '')
        )
      );
    end loop;

    if v_clean_coupon is not null then
      select uc.id, uc.used, c.discount_percent, c.name
      into v_user_coupon
      from public.user_coupons uc
      join public.coupons c on c.id = uc.coupon_id
      where uc.user_id = p_user_id and upper(uc.code) = v_clean_coupon
      for update of uc;

      if not found then
        raise exception 'Invalid coupon code.';
      end if;
      if v_user_coupon.used then
        raise exception 'This coupon has already been used.';
      end if;

      v_coupon_discount := round((v_subtotal * v_user_coupon.discount_percent) / 100.0, 2);
      update public.user_coupons set used = true where id = v_user_coupon.id;
    end if;

    perform set_config('app.bypass_balance_guard', '1', true);

    if p_use_points and v_points_balance >= 10 then
      v_max_points_discount := round(v_subtotal * 0.20, 2);
      if v_max_points_discount > greatest(0, v_subtotal - v_coupon_discount) then
        v_max_points_discount := greatest(0, v_subtotal - v_coupon_discount);
      end if;
      v_max_usable_points := floor(v_max_points_discount * 10)::int;
      v_points_used := least(v_points_balance, v_max_usable_points);
      v_points_used := (v_points_used / 10) * 10;

      if v_points_used > 0 then
        v_points_discount := round(v_points_used / 10.0, 2);
        update public.profiles
        set points_balance = points_balance - v_points_used
        where id = p_user_id
        returning points_balance into v_points_balance;

        insert into public.points_ledger (user_id, delta, reason)
        values (p_user_id, -v_points_used, 'Merchandise checkout discount');
      end if;
    end if;

    v_total_discount := least(v_subtotal, v_coupon_discount + v_points_discount);
    v_total := greatest(0, round((v_subtotal - v_total_discount)::numeric, 2));

    if p_payment_method = 'wallet' and v_total > 0 then
      if v_profile.money_balance < v_total then
        raise exception 'Insufficient wallet balance. Need ₹% more.', to_char(v_total - v_profile.money_balance, 'FM9999990.00');
      end if;

      v_wallet_amount := v_total;
      update public.profiles
      set money_balance = money_balance - v_wallet_amount
      where id = p_user_id
      returning money_balance into v_new_money_balance;
    end if;

    insert into public.orders (
      user_id, items, subtotal, discount, total, points_used,
      coupon_code, payment_method, wallet_amount, address, status
    ) values (
      p_user_id,
      v_normalized_items,
      v_subtotal,
      v_total_discount,
      v_total,
      v_points_used,
      v_clean_coupon,
      p_payment_method,
      v_wallet_amount,
      p_address,
      case when p_payment_method = 'wallet' then 'paid' else 'confirmed' end
    )
    returning id into v_order_id;

    if v_wallet_amount > 0 then
      insert into public.money_ledger (
        user_id, delta, kind, reason, ref_type, ref_id, balance_after
      ) values (
        p_user_id,
        -v_wallet_amount,
        'purchase',
        'Store Order #' || left(v_order_id::text, 8),
        'order',
        v_order_id::text,
        v_new_money_balance
      );
    end if;

    insert into public.notifications (user_id, text, type, link)
    values (
      p_user_id,
      'Order #' || left(v_order_id::text, 8) || ' paid! Total ₹' || to_char(v_total, 'FM9999990.00'),
      'order',
      '/store/orders'
    );

    return jsonb_build_object(
      'ok', true,
      'order_id', v_order_id,
      'subtotal', v_subtotal,
      'discount', v_total_discount,
      'total', v_total,
      'wallet_amount', v_wallet_amount,
      'payment_method', p_payment_method,
      'coupon_code', v_clean_coupon,
      'points_used', v_points_used,
      'new_points_balance', v_points_balance,
      'new_money_balance', v_new_money_balance
    );
  exception when others then
    return jsonb_build_object('ok', false, 'error', sqlerrm);
  end;
end;
$$;

-- 8. Organizer Order Refund RPC (idempotent, restores stock + money + points)
create or replace function public.refund_order(
  p_order_id uuid,
  p_actor_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_role text;
  v_order public.orders%rowtype;
  v_buyer public.profiles%rowtype;
  v_item jsonb;
  v_qty int;
  v_new_money numeric(12,2);
  v_new_points int;
begin
  select role into v_actor_role from public.profiles where id = p_actor_id;
  if v_actor_role is distinct from 'organizer' then
    return jsonb_build_object('ok', false, 'error', 'Forbidden: only organizers can refund orders.');
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Order not found.');
  end if;

  if v_order.refunded_at is not null or v_order.status = 'refunded' then
    return jsonb_build_object('ok', false, 'error', 'Order has already been refunded.');
  end if;

  select * into v_buyer
  from public.profiles
  where id = v_order.user_id
  for update;

  -- Restore stock for ordered items
  for v_item in select * from jsonb_array_elements(v_order.items)
  loop
    v_qty := coalesce((v_item->>'quantity')::int, 0);
    if v_qty > 0 and (v_item->>'product_id') is not null then
      update public.products
      set stock = stock + v_qty
      where id = (v_item->>'product_id')::uuid;
    end if;
  end loop;

  perform set_config('app.bypass_balance_guard', '1', true);

  v_new_money := v_buyer.money_balance;
  v_new_points := v_buyer.points_balance;

  if coalesce(v_order.wallet_amount, 0) > 0 then
    update public.profiles
    set money_balance = money_balance + v_order.wallet_amount
    where id = v_order.user_id
    returning money_balance into v_new_money;

    insert into public.money_ledger (
      user_id, delta, kind, reason, ref_type, ref_id, balance_after
    ) values (
      v_order.user_id,
      v_order.wallet_amount,
      'refund',
      'Refund for Order #' || left(v_order.id::text, 8),
      'order',
      v_order.id::text,
      v_new_money
    );
  end if;

  if coalesce(v_order.points_used, 0) > 0 then
    update public.profiles
    set points_balance = points_balance + v_order.points_used
    where id = v_order.user_id
    returning points_balance into v_new_points;

    insert into public.points_ledger (user_id, delta, reason)
    values (
      v_order.user_id,
      v_order.points_used,
      'Refund for Order #' || left(v_order.id::text, 8)
    );
  end if;

  update public.orders
  set status = 'refunded',
      refunded_at = now()
  where id = p_order_id;

  insert into public.notifications (user_id, text, type, link)
  values (
    v_order.user_id,
    'Order #' || left(v_order.id::text, 8) || ' cancelled & refunded to your wallet',
    'order_refund',
    '/wallet'
  );

  return jsonb_build_object(
    'ok', true,
    'order_id', p_order_id,
    'refunded_amount', coalesce(v_order.wallet_amount, 0),
    'refunded_points', coalesce(v_order.points_used, 0),
    'new_money_balance', v_new_money,
    'new_points_balance', v_new_points
  );
end;
$$;

grant execute on function public.credit_topup(uuid, text) to service_role;
grant execute on function public.place_order(uuid, jsonb, text, bool, jsonb, text) to service_role;
grant execute on function public.refund_order(uuid, uuid) to service_role;


-- ==========================================================
-- FILE: supabase/migrations/saved_posts.sql
-- ==========================================================

-- Save / Bookmark Posts & Reels Migration (Instagram-style Saved Collection)
-- Idempotent: safe to re-run in Supabase SQL Editor.

create table if not exists public.saved_posts (
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create index if not exists idx_saved_posts_user_created
  on public.saved_posts (user_id, created_at desc);

alter table public.saved_posts enable row level security;

drop policy if exists "saved_posts_select_own" on public.saved_posts;
create policy "saved_posts_select_own" on public.saved_posts
  for select using (auth.uid() = user_id);

drop policy if exists "saved_posts_insert_own" on public.saved_posts;
create policy "saved_posts_insert_own" on public.saved_posts
  for insert with check (auth.uid() = user_id);

drop policy if exists "saved_posts_delete_own" on public.saved_posts;
create policy "saved_posts_delete_own" on public.saved_posts
  for delete using (auth.uid() = user_id);

grant select, insert, delete on public.saved_posts to authenticated;
grant all on public.saved_posts to service_role;


-- ==========================================================
-- FILE: supabase/migrations/teams_tab.sql
-- ==========================================================

-- FanZone Teams Tab Migration (Organizations, Multi-Sport Teams, Rosters, Chat Sync, RLS & RPCs)
-- Idempotent: safe to re-run multiple times in Supabase SQL Editor.

-- 1. Organizations (label grouping for teams; single-tenant app)
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  logo_url text,
  created_at timestamptz not null default now()
);

insert into public.organizations (id, name)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Apex Sports Club'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'Harbor Sports Association')
on conflict (name) do nothing;

-- 2. Teams enhancements
alter table public.teams
  add column if not exists sport text not null default 'football',
  add column if not exists organization_id uuid references public.organizations(id) on delete set null,
  add column if not exists description text,
  add column if not exists created_by uuid references public.profiles(id) on delete set null,
  add column if not exists updated_at timestamptz not null default now();

-- Allow same team name under different organizations (unique per organization)
alter table public.teams drop constraint if exists teams_name_key;
create unique index if not exists idx_teams_unique_org_name
  on public.teams (coalesce(organization_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));

update public.teams
set sport = lower(trim(coalesce(sport, 'football'))),
    organization_id = coalesce(organization_id, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1'::uuid)
where organization_id is null or sport <> lower(trim(sport));

-- Storage bucket 'teams' for optional team logo uploads
insert into storage.buckets (id, name, public)
values ('teams', 'teams', true)
on conflict (id) do nothing;

drop policy if exists "Public read teams logos" on storage.objects;
create policy "Public read teams logos"
  on storage.objects for select using (bucket_id = 'teams');

drop policy if exists "Coach org upload teams logos" on storage.objects;
create policy "Coach org upload teams logos"
  on storage.objects for insert
  with check (
    bucket_id = 'teams'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role in ('coach', 'organizer')
    )
  );

-- 3. Team Follows (safe if already created in chat_system.sql)
create table if not exists public.team_follows (
  user_id uuid not null references public.profiles(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, team_id)
);

-- 4. Team Members (supports registered users & guest players, jersey numbers, positions, captaincy)
create table if not exists public.team_members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid null references public.profiles(id) on delete cascade,
  guest_name text null,
  member_type text not null default 'player' check (member_type in ('player', 'coach', 'staff')),
  jersey_number int null check (jersey_number is null or (jersey_number between 0 and 99)),
  position text not null default '',
  designation text null check (designation in ('captain', 'vice_captain')),
  added_by uuid null references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint team_members_user_or_guest check (
    user_id is not null or (guest_name is not null and length(trim(guest_name)) > 0)
  )
);

create index if not exists idx_team_members_team on public.team_members (team_id);
create index if not exists idx_team_members_user on public.team_members (user_id) where user_id is not null;

create unique index if not exists idx_team_members_unique_user
  on public.team_members (team_id, user_id) where user_id is not null;

create unique index if not exists idx_team_members_unique_jersey
  on public.team_members (team_id, jersey_number) where jersey_number is not null;

create unique index if not exists idx_team_members_unique_captain
  on public.team_members (team_id) where designation = 'captain';

create unique index if not exists idx_team_members_unique_vice_captain
  on public.team_members (team_id) where designation = 'vice_captain';

-- 5. Backfill team_members from existing profiles.team_id (players and coaches)
insert into public.team_members (team_id, user_id, member_type, position, jersey_number)
select
  p.team_id,
  p.id,
  case when p.role = 'coach' then 'coach' else 'player' end,
  case
    when p.role = 'coach' then 'Head coach'
    when upper(coalesce(p.position, '')) = 'DEF' then 'Defender'
    when upper(coalesce(p.position, '')) = 'MID' then 'Midfielder'
    when upper(coalesce(p.position, '')) = 'FWD' then 'Forward'
    when upper(coalesce(p.position, '')) = 'GK' then 'GK'
    else coalesce(nullif(trim(p.position), ''), 'Midfielder')
  end,
  case
    when p.role = 'coach' then null
    when p.shirt_number between 0 and 99
      and not exists (
        select 1 from public.team_members tm2
        where tm2.team_id = p.team_id and tm2.jersey_number = p.shirt_number
      )
      and not exists (
        select 1 from public.profiles p2
        where p2.team_id = p.team_id and p2.shirt_number = p.shirt_number and p2.id < p.id
      )
    then p.shirt_number
    else null
  end
from public.profiles p
where p.team_id is not null
  and p.role in ('player', 'coach')
on conflict (team_id, user_id) where user_id is not null do nothing;

-- 6. Triggers: updated_at + Chat Room / Primary Team Sync
create or replace function public.touch_team_updated_at_from_member()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.teams
  set updated_at = now()
  where id = coalesce(new.team_id, old.team_id);
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_touch_team_updated_at on public.team_members;
create trigger trg_touch_team_updated_at
after insert or update or delete on public.team_members
for each row execute function public.touch_team_updated_at_from_member();

create or replace function public.touch_team_self_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_teams_set_updated_at on public.teams;
create trigger trg_teams_set_updated_at
before update on public.teams
for each row execute function public.touch_team_self_updated_at();

create or replace function public.sync_team_member_chat_and_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_team_room_id uuid;
  v_announce_room_id uuid;
  v_next_team_id uuid;
  v_has_chat_fn bool;
begin
  select exists (
    select 1 from pg_proc where proname = 'ensure_team_chat_rooms'
  ) into v_has_chat_fn;

  if (tg_op = 'INSERT' or tg_op = 'UPDATE') and new.user_id is not null then
    -- Keep profiles.team_id populated with user's primary team if unset
    update public.profiles
    set team_id = new.team_id
    where id = new.user_id and team_id is null;

    if v_has_chat_fn then
      perform public.ensure_team_chat_rooms(new.team_id);
      select id into v_team_room_id from public.chat_rooms where team_id = new.team_id and type = 'team' limit 1;
      select id into v_announce_room_id from public.chat_rooms where team_id = new.team_id and type = 'team_announce' limit 1;

      if v_team_room_id is not null and new.member_type in ('player', 'coach') then
        insert into public.room_members (room_id, user_id, member_role)
        values (v_team_room_id, new.user_id, case when new.member_type = 'coach' then 'admin' else 'member' end)
        on conflict (room_id, user_id) do update set member_role = excluded.member_role;
      end if;

      if v_announce_room_id is not null then
        insert into public.room_members (room_id, user_id, member_role)
        values (v_announce_room_id, new.user_id, case when new.member_type = 'coach' then 'admin' else 'read_only' end)
        on conflict (room_id, user_id) do update set member_role = excluded.member_role;
      end if;
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' and old.user_id is not null then
    -- Remove user from this team's chat rooms if no longer a member or follower
    delete from public.room_members rm
    using public.chat_rooms cr
    where rm.room_id = cr.id
      and rm.user_id = old.user_id
      and cr.team_id = old.team_id
      and (
        cr.type = 'team'
        or (
          cr.type = 'team_announce'
          and not exists (
            select 1 from public.team_follows tf
            where tf.team_id = old.team_id and tf.user_id = old.user_id
          )
        )
      );

    -- Re-point profiles.team_id if they were removed from their primary team
    select team_id into v_next_team_id
    from public.team_members
    where user_id = old.user_id
    order by added_at asc nulls last, created_at asc
    limit 1;

    update public.profiles
    set team_id = v_next_team_id
    where id = old.user_id and team_id = old.team_id;

    return old;
  end if;

  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_sync_team_member_chat_and_profile on public.team_members;
create trigger trg_sync_team_member_chat_and_profile
after insert or update or delete on public.team_members
for each row execute function public.sync_team_member_chat_and_profile();

-- 7. RPCs: list_my_teams() & get_team_roster(team_id)
create or replace function public.list_my_teams()
returns table (
  id uuid,
  name text,
  logo_url text,
  sport text,
  organization_id uuid,
  organization_name text,
  description text,
  created_by uuid,
  updated_at timestamptz,
  player_count bigint,
  coach_names text[],
  my_member_type text,
  my_position text,
  my_jersey_number int,
  my_designation text,
  is_following bool
)
language sql
security definer
stable
set search_path = public
as $$
  with viewer as (
    select p.id, p.role, p.team_id
    from public.profiles p
    where p.id = auth.uid()
  ),
  member_counts as (
    select
      tm.team_id,
      count(*) filter (where tm.member_type = 'player') as player_count,
      array_remove(
        array_agg(coalesce(pr.name, tm.guest_name)) filter (where tm.member_type = 'coach'),
        null
      ) as coach_names
    from public.team_members tm
    left join public.profiles pr on pr.id = tm.user_id
    group by tm.team_id
  ),
  my_mem as (
    select distinct on (tm.team_id)
      tm.team_id,
      tm.member_type,
      tm.position,
      tm.jersey_number,
      tm.designation
    from public.team_members tm
    where tm.user_id = auth.uid()
    order by tm.team_id, case tm.member_type when 'coach' then 0 when 'staff' then 1 else 2 end
  )
  select
    t.id,
    t.name,
    t.logo_url,
    lower(coalesce(t.sport, 'football')) as sport,
    t.organization_id,
    coalesce(o.name, 'Apex Sports Club') as organization_name,
    t.description,
    t.created_by,
    t.updated_at,
    coalesce(mc.player_count, 0) as player_count,
    coalesce(mc.coach_names, array[]::text[]) as coach_names,
    mm.member_type as my_member_type,
    mm.position as my_position,
    mm.jersey_number as my_jersey_number,
    mm.designation as my_designation,
    exists (
      select 1 from public.team_follows tf
      where tf.team_id = t.id and tf.user_id = auth.uid()
    ) as is_following
  from public.teams t
  left join public.organizations o on o.id = t.organization_id
  left join member_counts mc on mc.team_id = t.id
  left join my_mem mm on mm.team_id = t.id
  cross join viewer v
  where
    (v.role = 'organizer')
    or (v.role = 'player' and (mm.team_id is not null or v.team_id = t.id))
    or (v.role = 'coach' and (mm.member_type = 'coach' or t.created_by = v.id or v.team_id = t.id))
    or (v.role = 'fan' and (
      exists (select 1 from public.team_follows tf where tf.team_id = t.id and tf.user_id = v.id)
      or v.team_id = t.id
    ))
  order by t.updated_at desc, t.name asc;
$$;

create or replace function public.get_team_roster(p_team_id uuid)
returns table (
  id uuid,
  team_id uuid,
  user_id uuid,
  guest_name text,
  full_name text,
  avatar_url text,
  user_role text,
  member_type text,
  jersey_number int,
  "position" text,
  designation text,
  is_guest bool,
  created_at timestamptz
)
language sql
security definer
stable
set search_path = public
as $$
  select
    tm.id,
    tm.team_id,
    tm.user_id,
    tm.guest_name,
    coalesce(p.name, tm.guest_name, 'Guest Player') as full_name,
    p.avatar_url,
    p.role as user_role,
    tm.member_type,
    tm.jersey_number,
    tm.position,
    tm.designation,
    (tm.user_id is null) as is_guest,
    tm.created_at
  from public.team_members tm
  left join public.profiles p on p.id = tm.user_id
  where tm.team_id = p_team_id
  order by
    case tm.member_type when 'coach' then 0 when 'staff' then 1 else 2 end asc,
    case tm.designation when 'captain' then 0 when 'vice_captain' then 1 else 2 end asc,
    tm.jersey_number asc nulls last,
    coalesce(p.name, tm.guest_name) asc;
$$;

-- 8. RLS Policies
alter table public.organizations enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.team_follows enable row level security;

drop policy if exists "organizations_read_all" on public.organizations;
create policy "organizations_read_all" on public.organizations
  for select using (auth.role() = 'authenticated');

drop policy if exists "organizations_organizer_insert" on public.organizations;
create policy "organizations_organizer_insert" on public.organizations
  for insert with check (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'organizer')
  );

drop policy if exists "teams_read_all" on public.teams;
create policy "teams_read_all" on public.teams
  for select using (auth.role() = 'authenticated' or auth.role() = 'anon');

drop policy if exists "teams_coach_org_insert" on public.teams;
create policy "teams_coach_org_insert" on public.teams
  for insert with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role in ('coach', 'organizer')
    )
  );

drop policy if exists "teams_coach_org_update" on public.teams;
create policy "teams_coach_org_update" on public.teams
  for update using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'organizer'
    )
    or exists (
      select 1 from public.team_members tm
      join public.profiles p on p.id = auth.uid()
      where tm.team_id = teams.id
        and tm.user_id = auth.uid()
        and tm.member_type = 'coach'
        and p.role = 'coach'
    )
  );

drop policy if exists "teams_organizer_delete" on public.teams;
create policy "teams_organizer_delete" on public.teams
  for delete using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'organizer')
  );

drop policy if exists "team_members_read_all" on public.team_members;
create policy "team_members_read_all" on public.team_members
  for select using (auth.role() = 'authenticated');

drop policy if exists "team_members_manage_write" on public.team_members;
create policy "team_members_manage_write" on public.team_members
  for all
  using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'organizer')
    or exists (
      select 1 from public.team_members tm
      join public.profiles p on p.id = auth.uid()
      where tm.team_id = team_members.team_id
        and tm.user_id = auth.uid()
        and tm.member_type = 'coach'
        and p.role = 'coach'
    )
  )
  with check (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'organizer')
    or exists (
      select 1 from public.team_members tm
      join public.profiles p on p.id = auth.uid()
      where tm.team_id = team_members.team_id
        and tm.user_id = auth.uid()
        and tm.member_type = 'coach'
        and p.role = 'coach'
    )
  );

drop policy if exists "team_follows_select_own" on public.team_follows;
create policy "team_follows_select_own" on public.team_follows
  for select using (auth.uid() = user_id);

drop policy if exists "team_follows_write_own" on public.team_follows;
create policy "team_follows_write_own" on public.team_follows
  for insert with check (auth.uid() = user_id);

drop policy if exists "team_follows_delete_own" on public.team_follows;
create policy "team_follows_delete_own" on public.team_follows
  for delete using (auth.uid() = user_id);

grant select on public.organizations, public.teams, public.team_members to authenticated;
grant insert, update, delete on public.team_members, public.teams to authenticated;
grant insert on public.organizations to authenticated;
grant select, insert, delete on public.team_follows to authenticated;
grant execute on function public.list_my_teams(), public.get_team_roster(uuid) to authenticated, service_role;
grant all on public.organizations, public.teams, public.team_members, public.team_follows to service_role;


-- ==========================================================
-- FILE: supabase/migrations/ads_tickets.sql
-- ==========================================================

-- FanZone Ads, Bookable Offers, QR Tickets, Moderation & Poster Earnings Migration
-- Idempotent: safe to re-run multiple times in Supabase SQL Editor.

-- 1. Poster earnings balance on profiles + protect from direct client edits
alter table public.profiles
  add column if not exists earnings_balance numeric(12,2) not null default 0;

alter table public.profiles
  drop constraint if exists profiles_earnings_balance_check;
alter table public.profiles
  add constraint profiles_earnings_balance_check check (earnings_balance >= 0);

create or replace function public.protect_profile_balances()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_setting('app.bypass_balance_guard', true) = '1' then
    return new;
  end if;

  if auth.role() in ('authenticated', 'anon') then
    if new.money_balance is distinct from old.money_balance
       or new.points_balance is distinct from old.points_balance
       or new.lifetime_points is distinct from old.lifetime_points
       or new.earnings_balance is distinct from old.earnings_balance then
      raise exception 'Forbidden: wallet and earnings balances can only be updated by verified server actions.';
    end if;
  end if;

  return new;
end;
$$;

-- 2. Storage bucket 'ads' (public read, authenticated upload)
insert into storage.buckets (id, name, public)
values ('ads', 'ads', true)
on conflict (id) do nothing;

drop policy if exists "Public read ads bucket" on storage.objects;
create policy "Public read ads bucket"
  on storage.objects for select using (bucket_id = 'ads');

drop policy if exists "Authenticated upload ads bucket" on storage.objects;
create policy "Authenticated upload ads bucket"
  on storage.objects for insert
  with check (bucket_id = 'ads' and auth.role() = 'authenticated');

-- 3. Ads table
create table if not exists public.ads (
  id uuid primary key default gen_random_uuid(),
  poster_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('offer', 'info')),
  title text not null,
  description text not null,
  category text not null,
  sport text null,
  cover_url text not null default '',
  images jsonb not null default '[]'::jsonb,
  poster_name text not null,
  contact_phone text null,
  contact_link text null,
  city text not null default '',
  venue text not null default '',
  maps_url text null,
  price_per_seat numeric(10,2) not null default 0 check (price_per_seat >= 0 and price_per_seat <= 10000),
  per_person_limit int not null default 4 check (per_person_limit between 1 and 10),
  cancellation_policy text not null default '24h' check (cancellation_policy in ('none', '24h', '2h')),
  registration_deadline timestamptz null,
  status text not null default 'pending' check (status in ('draft','pending','approved','paused','closed','expired','rejected')),
  rejection_reason text null,
  is_featured bool not null default false,
  duration_days int not null default 14 check (duration_days in (7, 14, 30)),
  starts_at timestamptz null,
  ends_at timestamptz null,
  last_shown_at timestamptz null,
  report_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_ads_status_ends on public.ads (status, ends_at);
create index if not exists idx_ads_poster on public.ads (poster_id, created_at desc);

create or replace function public.touch_ad_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_ads_updated_at on public.ads;
create trigger trg_ads_updated_at
before update on public.ads
for each row execute function public.touch_ad_updated_at();

-- 4. Ad Slots
create table if not exists public.ad_slots (
  id uuid primary key default gen_random_uuid(),
  ad_id uuid not null references public.ads(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  seats_total int not null check (seats_total between 1 and 500),
  seats_booked int not null default 0 check (seats_booked >= 0 and seats_booked <= seats_total),
  status text not null default 'open' check (status in ('open', 'closed', 'cancelled'))
);

create index if not exists idx_ad_slots_ad_start on public.ad_slots (ad_id, starts_at);

-- 5. Ad Bookings & Tickets
create table if not exists public.ad_bookings (
  id uuid primary key default gen_random_uuid(),
  ad_id uuid not null references public.ads(id) on delete cascade,
  slot_id uuid not null references public.ad_slots(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  seats int not null check (seats between 1 and 10),
  amount numeric(10,2) not null default 0,
  payment_status text not null check (payment_status in ('free', 'paid', 'pay_at_venue', 'refunded')),
  status text not null default 'confirmed' check (status in ('confirmed', 'cancelled')),
  idempotency_key text unique not null,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz null
);

create index if not exists idx_ad_bookings_user on public.ad_bookings (user_id, created_at desc);
create index if not exists idx_ad_bookings_ad_slot on public.ad_bookings (ad_id, slot_id);

create table if not exists public.ad_tickets (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.ad_bookings(id) on delete cascade,
  ad_id uuid not null references public.ads(id) on delete cascade,
  slot_id uuid not null references public.ad_slots(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  ticket_code text unique not null,
  status text not null default 'valid' check (status in ('valid', 'used', 'cancelled', 'refunded')),
  checked_in_at timestamptz null,
  checked_in_by uuid null references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_ad_tickets_user on public.ad_tickets (user_id, created_at desc);
create index if not exists idx_ad_tickets_code on public.ad_tickets (ticket_code);
create index if not exists idx_ad_tickets_slot on public.ad_tickets (slot_id, status);

-- 6. Ad Events, Reports, Hides, Earnings Ledger
create table if not exists public.ad_events (
  id uuid primary key default gen_random_uuid(),
  ad_id uuid not null references public.ads(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('impression', 'click')),
  session_id text not null default 'default',
  created_at timestamptz not null default now(),
  unique (ad_id, user_id, kind, session_id)
);

create index if not exists idx_ad_events_ad_kind on public.ad_events (ad_id, kind);

create table if not exists public.ad_reports (
  id uuid primary key default gen_random_uuid(),
  ad_id uuid not null references public.ads(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null,
  created_at timestamptz not null default now(),
  unique (ad_id, reporter_id)
);

create or replace function public.handle_ad_report_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
  v_ad_title text;
  v_org record;
begin
  select count(*) into v_count from public.ad_reports where ad_id = new.ad_id;
  update public.ads set report_count = v_count where id = new.ad_id returning title into v_ad_title;

  if v_count >= 3 then
    update public.ads set status = 'paused' where id = new.ad_id and status = 'approved';
    for v_org in select id from public.profiles where role = 'organizer'
    loop
      insert into public.notifications (user_id, text, type, link)
      values (
        v_org.id,
        'Ad "' || coalesce(v_ad_title, 'Listing') || '" auto-paused after 3 reports.',
        'ad_moderation',
        '/admin/ads'
      );
    end loop;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_ad_report_insert on public.ad_reports;
create trigger trg_ad_report_insert
after insert on public.ad_reports
for each row execute function public.handle_ad_report_insert();

create table if not exists public.ad_hides (
  user_id uuid not null references public.profiles(id) on delete cascade,
  ad_id uuid not null references public.ads(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, ad_id)
);

create table if not exists public.earnings_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  delta numeric(12,2) not null,
  kind text not null check (kind in ('booking', 'refund')),
  ref_id text,
  balance_after numeric(12,2) not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_earnings_ledger_user on public.earnings_ledger (user_id, created_at desc);

-- 7. RPC: approve_ad
create or replace function public.approve_ad(
  p_ad_id uuid,
  p_actor_id uuid,
  p_featured bool default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_role text;
  v_ad public.ads%rowtype;
  v_ends timestamptz;
begin
  select role into v_actor_role from public.profiles where id = p_actor_id;
  if v_actor_role is distinct from 'organizer' then
    return jsonb_build_object('ok', false, 'error', 'Forbidden: only organizers can approve ads.');
  end if;

  select * into v_ad from public.ads where id = p_ad_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Ad not found.');
  end if;

  v_ends := now() + make_interval(days => greatest(1, coalesce(v_ad.duration_days, 14)));

  update public.ads
  set status = 'approved',
      is_featured = coalesce(p_featured, false),
      rejection_reason = null,
      starts_at = now(),
      ends_at = v_ends,
      updated_at = now()
  where id = p_ad_id;

  insert into public.notifications (user_id, text, type, link)
  values (
    v_ad.poster_id,
    'Your ad "' || v_ad.title || '" has been approved and is now live!',
    'ad_approved',
    '/ads/' || p_ad_id::text
  );

  return jsonb_build_object('ok', true, 'ad_id', p_ad_id, 'ends_at', v_ends, 'is_featured', coalesce(p_featured, false));
end;
$$;

-- 8. RPC: book_ad_slot (atomic transaction, row locks, wallet payment or pay_at_venue, earnings credit)
create or replace function public.book_ad_slot(
  p_user_id uuid,
  p_ad_id uuid,
  p_slot_id uuid,
  p_seats int,
  p_idempotency_key text,
  p_pay_at_venue bool default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing public.ad_bookings%rowtype;
  v_existing_tickets jsonb;
  v_ad public.ads%rowtype;
  v_slot public.ad_slots%rowtype;
  v_buyer public.profiles%rowtype;
  v_poster public.profiles%rowtype;
  v_already_booked_seats int := 0;
  v_total numeric(12,2) := 0;
  v_new_wallet numeric(12,2);
  v_new_earnings numeric(12,2);
  v_payment_status text;
  v_booking_id uuid;
  v_ticket_code text;
  v_ticket_list jsonb := '[]'::jsonb;
  i int;
begin
  -- Idempotency guard
  select * into v_existing from public.ad_bookings where idempotency_key = p_idempotency_key;
  if found then
    select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'ticket_code', t.ticket_code, 'status', t.status)), '[]'::jsonb)
    into v_existing_tickets
    from public.ad_tickets t where t.booking_id = v_existing.id;

    return jsonb_build_object(
      'ok', true,
      'idempotent_replay', true,
      'booking_id', v_existing.id,
      'amount', v_existing.amount,
      'payment_status', v_existing.payment_status,
      'tickets', v_existing_tickets
    );
  end if;

  if p_seats is null or p_seats < 1 then
    return jsonb_build_object('ok', false, 'error', 'Select at least 1 seat.');
  end if;

  begin
    select * into v_ad from public.ads where id = p_ad_id for update;
    if not found then raise exception 'Ad not found.'; end if;
    if v_ad.kind <> 'offer' then raise exception 'Info ads cannot be booked.'; end if;
    if v_ad.status <> 'approved' then raise exception 'This offer is not currently accepting bookings.'; end if;
    if v_ad.ends_at is not null and v_ad.ends_at <= now() then raise exception 'This offer has expired.'; end if;
    if v_ad.poster_id = p_user_id then raise exception 'You cannot book your own offer.'; end if;
    if v_ad.registration_deadline is not null and v_ad.registration_deadline <= now() then
      raise exception 'Registration deadline has passed.';
    end if;

    select * into v_slot from public.ad_slots where id = p_slot_id and ad_id = p_ad_id for update;
    if not found then raise exception 'Selected slot not found.'; end if;
    if v_slot.status <> 'open' then raise exception 'Selected slot is closed.'; end if;
    if v_slot.starts_at <= now() then raise exception 'Cannot book a slot that has already started.'; end if;

    if (v_slot.seats_booked + p_seats) > v_slot.seats_total then
      raise exception 'Only % seat(s) left for this slot.', (v_slot.seats_total - v_slot.seats_booked);
    end if;

    select coalesce(sum(seats), 0) into v_already_booked_seats
    from public.ad_bookings
    where slot_id = p_slot_id and user_id = p_user_id and status = 'confirmed';

    if (v_already_booked_seats + p_seats) > v_ad.per_person_limit then
      raise exception 'Per-person limit is % seat(s). You already booked %.', v_ad.per_person_limit, v_already_booked_seats;
    end if;

    select * into v_buyer from public.profiles where id = p_user_id for update;
    select * into v_poster from public.profiles where id = v_ad.poster_id for update;

    v_total := round((coalesce(v_ad.price_per_seat, 0) * p_seats)::numeric, 2);

    perform set_config('app.bypass_balance_guard', '1', true);

    v_new_wallet := v_buyer.money_balance;
    v_new_earnings := v_poster.earnings_balance;

    if v_total = 0 then
      v_payment_status := 'free';
    elsif p_pay_at_venue then
      v_payment_status := 'pay_at_venue';
    else
      if v_buyer.money_balance < v_total then
        raise exception 'Insufficient wallet balance. Need ₹% more.', to_char(v_total - v_buyer.money_balance, 'FM9999990.00');
      end if;

      v_payment_status := 'paid';

      update public.profiles
      set money_balance = money_balance - v_total
      where id = p_user_id
      returning money_balance into v_new_wallet;

      update public.profiles
      set earnings_balance = earnings_balance + v_total
      where id = v_ad.poster_id
      returning earnings_balance into v_new_earnings;
    end if;

    update public.ad_slots
    set seats_booked = seats_booked + p_seats
    where id = p_slot_id;

    insert into public.ad_bookings (
      ad_id, slot_id, user_id, seats, amount, payment_status, status, idempotency_key
    ) values (
      p_ad_id, p_slot_id, p_user_id, p_seats, v_total, v_payment_status, 'confirmed', p_idempotency_key
    )
    returning id into v_booking_id;

    if v_payment_status = 'paid' and v_total > 0 then
      insert into public.money_ledger (
        user_id, delta, kind, reason, ref_type, ref_id, balance_after
      ) values (
        p_user_id,
        -v_total,
        'purchase',
        'Ticket: ' || left(v_ad.title, 60),
        'ad_booking',
        v_booking_id::text,
        v_new_wallet
      );

      insert into public.earnings_ledger (
        user_id, delta, kind, ref_id, balance_after
      ) values (
        v_ad.poster_id,
        v_total,
        'booking',
        v_booking_id::text,
        v_new_earnings
      );
    end if;

    for i in 1..p_seats loop
      v_ticket_code := 'FZT-' || upper(encode(gen_random_bytes(8), 'hex'));
      insert into public.ad_tickets (booking_id, ad_id, slot_id, user_id, ticket_code, status)
      values (v_booking_id, p_ad_id, p_slot_id, p_user_id, v_ticket_code, 'valid');
      v_ticket_list := v_ticket_list || jsonb_build_array(
        jsonb_build_object('ticket_code', v_ticket_code, 'status', 'valid')
      );
    end loop;

    -- Debounced notification to poster (max 1 per ad per 2 mins)
    if not exists (
      select 1 from public.notifications
      where user_id = v_ad.poster_id
        and type = 'ad_booking'
        and link = '/ads/' || p_ad_id::text || '/insights'
        and created_at >= now() - interval '2 minutes'
    ) then
      insert into public.notifications (user_id, text, type, link)
      values (
        v_ad.poster_id,
        v_buyer.name || ' booked ' || p_seats || ' seat(s) for "' || v_ad.title || '"',
        'ad_booking',
        '/ads/' || p_ad_id::text || '/insights'
      );
    end if;

    return jsonb_build_object(
      'ok', true,
      'idempotent_replay', false,
      'booking_id', v_booking_id,
      'amount', v_total,
      'payment_status', v_payment_status,
      'new_wallet_balance', v_new_wallet,
      'tickets', v_ticket_list
    );
  exception when others then
    return jsonb_build_object('ok', false, 'error', sqlerrm);
  end;
end;
$$;

-- 9. RPC: cancel_booking (respects policy unless poster/organizer forces cancellation)
create or replace function public.cancel_booking(
  p_booking_id uuid,
  p_actor_id uuid,
  p_force_poster_refund bool default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking public.ad_bookings%rowtype;
  v_ad public.ads%rowtype;
  v_slot public.ad_slots%rowtype;
  v_buyer public.profiles%rowtype;
  v_poster public.profiles%rowtype;
  v_actor_role text;
  v_new_wallet numeric(12,2);
  v_new_earnings numeric(12,2);
begin
  select * into v_booking from public.ad_bookings where id = p_booking_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Booking not found.');
  end if;

  if v_booking.status = 'cancelled' then
    return jsonb_build_object('ok', false, 'error', 'This booking is already cancelled.');
  end if;

  select * into v_ad from public.ads where id = v_booking.ad_id;
  select * into v_slot from public.ad_slots where id = v_booking.slot_id for update;
  select role into v_actor_role from public.profiles where id = p_actor_id;

  if not p_force_poster_refund then
    if v_booking.user_id <> p_actor_id then
      return jsonb_build_object('ok', false, 'error', 'Forbidden: not your booking.');
    end if;
    if v_ad.cancellation_policy = 'none' then
      return jsonb_build_object('ok', false, 'error', 'Cancellations are not allowed for this offer.');
    elsif v_ad.cancellation_policy = '24h' and now() > (v_slot.starts_at - interval '24 hours') then
      return jsonb_build_object('ok', false, 'error', 'Free cancellation closed 24 hours before kickoff/start.');
    elsif v_ad.cancellation_policy = '2h' and now() > (v_slot.starts_at - interval '2 hours') then
      return jsonb_build_object('ok', false, 'error', 'Free cancellation closed 2 hours before start.');
    end if;
  else
    if v_ad.poster_id <> p_actor_id and v_actor_role is distinct from 'organizer' then
      return jsonb_build_object('ok', false, 'error', 'Forbidden.');
    end if;
  end if;

  update public.ad_bookings
  set status = 'cancelled',
      cancelled_at = now(),
      payment_status = case when payment_status = 'paid' then 'refunded' else payment_status end
  where id = p_booking_id;

  update public.ad_tickets
  set status = case when v_booking.payment_status = 'paid' then 'refunded' else 'cancelled' end
  where booking_id = p_booking_id;

  update public.ad_slots
  set seats_booked = greatest(0, seats_booked - v_booking.seats)
  where id = v_booking.slot_id;

  if v_booking.payment_status = 'paid' and v_booking.amount > 0 then
    select * into v_buyer from public.profiles where id = v_booking.user_id for update;
    select * into v_poster from public.profiles where id = v_ad.poster_id for update;

    perform set_config('app.bypass_balance_guard', '1', true);

    update public.profiles
    set money_balance = money_balance + v_booking.amount
    where id = v_booking.user_id
    returning money_balance into v_new_wallet;

    update public.profiles
    set earnings_balance = greatest(0, earnings_balance - v_booking.amount)
    where id = v_ad.poster_id
    returning earnings_balance into v_new_earnings;

    insert into public.money_ledger (
      user_id, delta, kind, reason, ref_type, ref_id, balance_after
    ) values (
      v_booking.user_id,
      v_booking.amount,
      'refund',
      'Ticket refund: ' || left(v_ad.title, 55),
      'ad_booking',
      p_booking_id::text,
      v_new_wallet
    );

    insert into public.earnings_ledger (
      user_id, delta, kind, ref_id, balance_after
    ) values (
      v_ad.poster_id,
      -v_booking.amount,
      'refund',
      p_booking_id::text,
      v_new_earnings
    );
  end if;

  if p_force_poster_refund then
    insert into public.notifications (user_id, text, type, link)
    values (
      v_booking.user_id,
      'Slot cancelled for "' || v_ad.title || '".' || case when v_booking.payment_status = 'paid' then ' Full refund issued to your wallet.' else '' end,
      'ticket_refund',
      '/tickets'
    );
  end if;

  return jsonb_build_object(
    'ok', true,
    'booking_id', p_booking_id,
    'refunded_amount', case when v_booking.payment_status = 'paid' then v_booking.amount else 0 end
  );
end;
$$;

-- 10. RPC: check_in_ticket (poster or organizer only; others get 'Invalid QR code')
create or replace function public.check_in_ticket(
  p_ticket_code text,
  p_scanner_id uuid,
  p_expected_ad_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ticket public.ad_tickets%rowtype;
  v_booking public.ad_bookings%rowtype;
  v_ad public.ads%rowtype;
  v_slot public.ad_slots%rowtype;
  v_holder_name text;
  v_scanner_role text;
begin
  select * into v_ticket
  from public.ad_tickets
  where upper(ticket_code) = upper(trim(p_ticket_code))
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'error', 'Invalid QR code');
  end if;

  select * into v_ad from public.ads where id = v_ticket.ad_id;
  select role into v_scanner_role from public.profiles where id = p_scanner_id;

  -- Non-poster / non-organizer receives generic error without leaking ticket info
  if v_ad.poster_id <> p_scanner_id and v_scanner_role is distinct from 'organizer' then
    return jsonb_build_object('ok', false, 'code', 'NOT_YOUR_EVENT', 'error', 'Invalid QR code');
  end if;

  if p_expected_ad_id is not null and v_ticket.ad_id <> p_expected_ad_id then
    return jsonb_build_object('ok', false, 'code', 'WRONG_EVENT', 'error', 'Wrong event or slot');
  end if;

  if v_ticket.status in ('cancelled', 'refunded') then
    return jsonb_build_object('ok', false, 'code', 'CANCELLED', 'error', 'Ticket cancelled');
  end if;

  if v_ticket.status = 'used' then
    return jsonb_build_object('ok', false, 'code', 'ALREADY_USED', 'error', 'Already used');
  end if;

  select * into v_slot from public.ad_slots where id = v_ticket.slot_id;
  if now() < (v_slot.starts_at - interval '2 hours') or now() > v_slot.ends_at then
    return jsonb_build_object('ok', false, 'code', 'OUTSIDE_WINDOW', 'error', 'Too early/late');
  end if;

  select * into v_booking from public.ad_bookings where id = v_ticket.booking_id;
  select name into v_holder_name from public.profiles where id = v_ticket.user_id;

  update public.ad_tickets
  set status = 'used',
      checked_in_at = now(),
      checked_in_by = p_scanner_id
  where id = v_ticket.id;

  return jsonb_build_object(
    'ok', true,
    'ticket_id', v_ticket.id,
    'ad_id', v_ticket.ad_id,
    'ad_title', v_ad.title,
    'slot_id', v_ticket.slot_id,
    'holder_name', coalesce(v_holder_name, 'FanZone Member'),
    'seats', coalesce(v_booking.seats, 1)
  );
end;
$$;

-- 11. RPC: expire_ads
create or replace function public.expire_ads()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ad record;
  v_expired_count int := 0;
begin
  for v_ad in
    select a.id, a.poster_id, a.title
    from public.ads a
    where a.status = 'approved'
      and (
        (a.ends_at is not null and a.ends_at <= now())
        or (
          a.kind = 'offer'
          and exists (select 1 from public.ad_slots s where s.ad_id = a.id)
          and not exists (select 1 from public.ad_slots s where s.ad_id = a.id and s.ends_at > now())
        )
      )
  loop
    update public.ads set status = 'expired' where id = v_ad.id;
    insert into public.notifications (user_id, text, type, link)
    values (
      v_ad.poster_id,
      'Your ad "' || v_ad.title || '" has expired.',
      'ad_expired',
      '/ads/mine'
    );
    v_expired_count := v_expired_count + 1;
  end loop;

  return jsonb_build_object('ok', true, 'expired_count', v_expired_count);
end;
$$;

-- 12. RLS & Grants
alter table public.ads enable row level security;
alter table public.ad_slots enable row level security;
alter table public.ad_bookings enable row level security;
alter table public.ad_tickets enable row level security;
alter table public.ad_events enable row level security;
alter table public.ad_reports enable row level security;
alter table public.ad_hides enable row level security;
alter table public.earnings_ledger enable row level security;

drop policy if exists "ads_select_visible" on public.ads;
create policy "ads_select_visible" on public.ads
  for select using (
    status = 'approved'
    or poster_id = auth.uid()
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'organizer')
  );

drop policy if exists "ads_insert_own" on public.ads;
create policy "ads_insert_own" on public.ads
  for insert with check (poster_id = auth.uid());

drop policy if exists "ads_update_own_or_org" on public.ads;
create policy "ads_update_own_or_org" on public.ads
  for update using (
    poster_id = auth.uid()
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'organizer')
  );

drop policy if exists "ads_delete_draft_or_org" on public.ads;
create policy "ads_delete_draft_or_org" on public.ads
  for delete using (
    (poster_id = auth.uid() and status = 'draft')
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'organizer')
  );

drop policy if exists "ad_slots_select" on public.ad_slots;
create policy "ad_slots_select" on public.ad_slots
  for select using (
    exists (
      select 1 from public.ads a
      where a.id = ad_slots.ad_id
        and (
          a.status = 'approved'
          or a.poster_id = auth.uid()
          or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'organizer')
        )
    )
  );

drop policy if exists "ad_bookings_select" on public.ad_bookings;
create policy "ad_bookings_select" on public.ad_bookings
  for select using (
    user_id = auth.uid()
    or exists (select 1 from public.ads a where a.id = ad_bookings.ad_id and a.poster_id = auth.uid())
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'organizer')
  );

drop policy if exists "ad_tickets_select" on public.ad_tickets;
create policy "ad_tickets_select" on public.ad_tickets
  for select using (
    user_id = auth.uid()
    or exists (select 1 from public.ads a where a.id = ad_tickets.ad_id and a.poster_id = auth.uid())
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'organizer')
  );

drop policy if exists "ad_hides_own" on public.ad_hides;
create policy "ad_hides_own" on public.ad_hides
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "earnings_ledger_own" on public.earnings_ledger;
create policy "earnings_ledger_own" on public.earnings_ledger
  for select using (user_id = auth.uid());

revoke insert, update, delete on public.ad_bookings, public.ad_tickets, public.ad_events, public.ad_reports, public.earnings_ledger from anon, authenticated;
grant select on public.ads, public.ad_slots, public.ad_bookings, public.ad_tickets, public.earnings_ledger to authenticated;
grant select, insert, delete on public.ad_hides to authenticated;
grant all on public.ads, public.ad_slots, public.ad_bookings, public.ad_tickets, public.ad_events, public.ad_reports, public.ad_hides, public.earnings_ledger to service_role;
grant execute on function public.approve_ad(uuid, uuid, bool), public.book_ad_slot(uuid, uuid, uuid, int, text, bool), public.cancel_booking(uuid, uuid, bool), public.check_in_ticket(text, uuid, uuid), public.expire_ads() to service_role;

-- Enable Realtime for live pending counts & check-in counters
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'ads') then
    alter publication supabase_realtime add table public.ads;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'ad_tickets') then
    alter publication supabase_realtime add table public.ad_tickets;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'ad_bookings') then
    alter publication supabase_realtime add table public.ad_bookings;
  end if;
end $$;


-- Force PostgREST schema cache reload
NOTIFY pgrst, 'reload schema';
