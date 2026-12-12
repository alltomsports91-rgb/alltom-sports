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
