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
