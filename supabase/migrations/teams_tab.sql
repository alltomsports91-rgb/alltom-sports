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
