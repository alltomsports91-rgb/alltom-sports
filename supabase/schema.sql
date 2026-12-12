-- FanZone Database Schema (Supabase Postgres)
-- Run this in Supabase SQL Editor before running seed.sql / scripts/seed.mjs

create extension if not exists "pgcrypto";

-- ============================================================
-- 1. CORE TABLES
-- ============================================================

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  logo_url text,
  sport text not null default 'Football',
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default 'FanZone Member',
  role text not null default 'fan' check (role in ('fan', 'player', 'coach', 'org')),
  avatar_url text,
  bio text default '',
  team_id uuid references public.teams(id) on delete set null,
  points_balance int not null default 0 check (points_balance >= 0),
  lifetime_points int not null default 0 check (lifetime_points >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  home_team_id uuid not null references public.teams(id) on delete cascade,
  away_team_id uuid not null references public.teams(id) on delete cascade,
  starts_at timestamptz not null,
  venue text not null,
  status text not null default 'upcoming' check (status in ('upcoming', 'completed')),
  home_score int,
  away_score int,
  summary text,
  team_stats jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.player_stats (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  player_name text not null,
  team_id uuid not null references public.teams(id) on delete cascade,
  goals int not null default 0,
  assists int not null default 0,
  rating numeric(3,1) not null default 7.0,
  extra jsonb not null default '{}'::jsonb
);

create table if not exists public.trainings (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  title text not null,
  starts_at timestamptz not null,
  venue text not null,
  coach_name text not null,
  notes text,
  exercises jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text,
  media_url text,
  media_type text not null default 'text' check (media_type in ('image', 'video', 'text')),
  is_reel bool not null default false,
  is_announcement bool not null default false,
  is_pinned bool not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.likes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.chat_rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null check (type in ('team', 'clan')),
  team_id uuid references public.teams(id) on delete set null,
  description text default '',
  is_public bool not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.room_members (
  room_id uuid not null references public.chat_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.chat_rooms(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text,
  image_url text,
  is_pinned bool not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.qr_codes (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  points int not null check (points > 0),
  match_id uuid references public.matches(id) on delete set null,
  expires_at timestamptz not null,
  max_uses int not null default 100 check (max_uses > 0),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.qr_scans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  qr_id uuid not null references public.qr_codes(id) on delete cascade,
  scanned_at timestamptz not null default now(),
  unique (user_id, qr_id)
);

create table if not exists public.points_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  delta int not null,
  reason text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  discount_percent int not null check (discount_percent > 0 and discount_percent <= 100),
  points_cost int not null check (points_cost > 0)
);

create table if not exists public.user_coupons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  coupon_id uuid not null references public.coupons(id) on delete cascade,
  code text not null unique,
  used bool not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null,
  price numeric(10,2) not null check (price >= 0),
  images jsonb not null default '[]'::jsonb,
  description text default '',
  sizes jsonb not null default '[]'::jsonb,
  stock int not null default 0 check (stock >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  items jsonb not null,
  subtotal numeric(10,2) not null,
  discount numeric(10,2) not null default 0,
  total numeric(10,2) not null,
  points_used int not null default 0,
  coupon_code text,
  address jsonb not null,
  status text not null default 'confirmed',
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  text text not null,
  link text,
  read bool not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.match_reminders (
  user_id uuid not null references public.profiles(id) on delete cascade,
  match_id uuid not null references public.matches(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, match_id)
);

-- ============================================================
-- 2. INDEXES
-- ============================================================

create index if not exists idx_posts_created_at on public.posts(created_at desc);
create index if not exists idx_posts_author on public.posts(author_id);
create index if not exists idx_posts_reel on public.posts(is_reel, created_at desc);
create index if not exists idx_comments_post on public.comments(post_id, created_at asc);
create index if not exists idx_messages_room on public.messages(room_id, created_at asc);
create index if not exists idx_matches_starts_at on public.matches(starts_at asc);
create index if not exists idx_trainings_starts_at on public.trainings(starts_at asc);
create index if not exists idx_notifications_user on public.notifications(user_id, created_at desc);
create index if not exists idx_points_ledger_user on public.points_ledger(user_id, created_at desc);
create index if not exists idx_orders_user on public.orders(user_id, created_at desc);

-- ============================================================
-- 3. HELPER FUNCTIONS & TRIGGERS
-- ============================================================

create or replace function public.is_admin(uid uuid default auth.uid())
returns bool
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = uid and role in ('coach', 'org')
  );
$$;

-- Create profile row automatically when an auth user signs up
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
begin
  v_role := coalesce(new.raw_user_meta_data->>'role', 'fan');
  if v_role not in ('fan', 'player', 'coach', 'org') then
    v_role := 'fan';
  end if;
  v_name := coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), split_part(new.email, '@', 1));
  begin
    v_team_id := nullif(new.raw_user_meta_data->>'team_id', '')::uuid;
  exception when others then
    v_team_id := null;
  end;

  insert into public.profiles (id, name, role, avatar_url, team_id)
  values (
    new.id,
    v_name,
    v_role,
    coalesce(new.raw_user_meta_data->>'avatar_url', 'https://picsum.photos/seed/' || left(new.id::text, 8) || '/200/200'),
    v_team_id
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Notification triggers
create or replace function public.notify_on_follow()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
begin
  select name into v_name from public.profiles where id = new.follower_id;
  insert into public.notifications (user_id, text, link)
  values (new.following_id, coalesce(v_name, 'Someone') || ' started following you', '/profile/' || new.follower_id);
  return new;
end;
$$;

drop trigger if exists trg_notify_follow on public.follows;
create trigger trg_notify_follow
  after insert on public.follows
  for each row execute function public.notify_on_follow();

create or replace function public.notify_on_like()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_author_id uuid;
  v_liker_name text;
begin
  select author_id into v_author_id from public.posts where id = new.post_id;
  if v_author_id is not null and v_author_id <> new.user_id then
    select name into v_liker_name from public.profiles where id = new.user_id;
    insert into public.notifications (user_id, text, link)
    values (v_author_id, coalesce(v_liker_name, 'Someone') || ' liked your post', '/wall');
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_like on public.likes;
create trigger trg_notify_like
  after insert on public.likes
  for each row execute function public.notify_on_like();

create or replace function public.notify_on_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_author_id uuid;
  v_commenter_name text;
begin
  select author_id into v_author_id from public.posts where id = new.post_id;
  if v_author_id is not null and v_author_id <> new.user_id then
    select name into v_commenter_name from public.profiles where id = new.user_id;
    insert into public.notifications (user_id, text, link)
    values (v_author_id, coalesce(v_commenter_name, 'Someone') || ' commented on your post', '/wall');
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_comment on public.comments;
create trigger trg_notify_comment
  after insert on public.comments
  for each row execute function public.notify_on_comment();

create or replace function public.notify_on_announcement()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.is_announcement = true then
    insert into public.notifications (user_id, text, link)
    select id, 'Official Announcement: ' || left(coalesce(new.body, 'New club update'), 80), '/wall'
    from public.profiles
    where id <> new.author_id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_announcement on public.posts;
create trigger trg_notify_announcement
  after insert on public.posts
  for each row execute function public.notify_on_announcement();

-- ============================================================
-- 4. ATOMIC SERVER RPCs
-- ============================================================

-- Redeem QR code atomically
create or replace function public.redeem_qr_code(p_token text, p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_qr public.qr_codes%rowtype;
  v_scan_count int;
  v_new_balance int;
begin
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

  insert into public.notifications (user_id, text, link)
  values (p_user_id, '+' || v_qr.points || ' points earned from event QR scan!', '/wall');

  return jsonb_build_object('ok', true, 'points', v_qr.points, 'new_balance', v_new_balance);
end;
$$;

-- Redeem coupon atomically
create or replace function public.redeem_coupon(p_coupon_id uuid, p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_coupon public.coupons%rowtype;
  v_balance int;
  v_code text;
begin
  select * into v_coupon from public.coupons where id = p_coupon_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Coupon not found.');
  end if;

  select points_balance into v_balance from public.profiles where id = p_user_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Profile not found.');
  end if;

  if v_balance < v_coupon.points_cost then
    return jsonb_build_object('ok', false, 'error', 'Insufficient points balance.');
  end if;

  v_code := 'FZ-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));

  update public.profiles
  set points_balance = points_balance - v_coupon.points_cost
  where id = p_user_id
  returning points_balance into v_balance;

  insert into public.user_coupons (user_id, coupon_id, code, used)
  values (p_user_id, v_coupon.id, v_code, false);

  insert into public.points_ledger (user_id, delta, reason)
  values (p_user_id, -v_coupon.points_cost, 'Redeemed coupon: ' || v_coupon.name);

  insert into public.notifications (user_id, text, link)
  values (p_user_id, 'Coupon unlocked: ' || v_coupon.name || ' (' || v_code || ')', '/store');

  return jsonb_build_object('ok', true, 'code', v_code, 'new_balance', v_balance);
end;
$$;

-- Create order atomically (server-side price validation, coupon & points cap, stock & points deduction)
create or replace function public.create_order_atomic(
  p_user_id uuid,
  p_items jsonb,
  p_coupon_code text,
  p_use_points bool,
  p_address jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item jsonb;
  v_product public.products%rowtype;
  v_qty int;
  v_subtotal numeric(10,2) := 0;
  v_coupon_discount numeric(10,2) := 0;
  v_points_discount numeric(10,2) := 0;
  v_total_discount numeric(10,2) := 0;
  v_total numeric(10,2) := 0;
  v_points_balance int := 0;
  v_points_used int := 0;
  v_max_points_discount numeric(10,2) := 0;
  v_max_usable_points int := 0;
  v_user_coupon record;
  v_normalized_items jsonb := '[]'::jsonb;
  v_order_id uuid;
  v_clean_coupon text := nullif(upper(trim(coalesce(p_coupon_code, ''))), '');
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    return jsonb_build_object('ok', false, 'error', 'Cart is empty.');
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_qty := coalesce((v_item->>'quantity')::int, 0);
    if v_qty <= 0 then
      return jsonb_build_object('ok', false, 'error', 'Invalid item quantity.');
    end if;

    select * into v_product from public.products where id = (v_item->>'product_id')::uuid for update;
    if not found then
      return jsonb_build_object('ok', false, 'error', 'One or more products not found.');
    end if;

    if v_product.stock < v_qty then
      return jsonb_build_object('ok', false, 'error', 'Insufficient stock for ' || v_product.name);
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

  -- Coupon validation
  if v_clean_coupon is not null then
    select uc.id, uc.used, c.discount_percent, c.name
    into v_user_coupon
    from public.user_coupons uc
    join public.coupons c on c.id = uc.coupon_id
    where uc.user_id = p_user_id and upper(uc.code) = v_clean_coupon
    for update of uc;

    if not found then
      return jsonb_build_object('ok', false, 'error', 'Invalid coupon code.');
    end if;
    if v_user_coupon.used then
      return jsonb_build_object('ok', false, 'error', 'This coupon has already been used.');
    end if;

    v_coupon_discount := round((v_subtotal * v_user_coupon.discount_percent) / 100.0, 2);
    update public.user_coupons set used = true where id = v_user_coupon.id;
  end if;

  -- Points validation: 100 points = Rs 10 off (10 points = Rs 1), capped at 20% of subtotal
  if p_use_points then
    select points_balance into v_points_balance from public.profiles where id = p_user_id for update;
    v_max_points_discount := round(v_subtotal * 0.20, 2);
    -- Also cannot exceed remaining subtotal after coupon
    if v_max_points_discount > greatest(0, v_subtotal - v_coupon_discount) then
      v_max_points_discount := greatest(0, v_subtotal - v_coupon_discount);
    end if;
    -- 100 points = Rs 10 => floor(balance / 100) * 100 points usable, or 10 pts/Rs
    v_max_usable_points := floor(v_max_points_discount * 10)::int;
    v_points_used := least(v_points_balance, v_max_usable_points);
    -- Snap to nearest 10 points so discount is clean to 1 decimal/rupee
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
  else
    select points_balance into v_points_balance from public.profiles where id = p_user_id;
  end if;

  v_total_discount := least(v_subtotal, v_coupon_discount + v_points_discount);
  v_total := greatest(0, v_subtotal - v_total_discount);

  insert into public.orders (user_id, items, subtotal, discount, total, points_used, coupon_code, address, status)
  values (p_user_id, v_normalized_items, v_subtotal, v_total_discount, v_total, v_points_used, v_clean_coupon, p_address, 'confirmed')
  returning id into v_order_id;

  insert into public.notifications (user_id, text, link)
  values (p_user_id, 'Order #' || left(v_order_id::text, 8) || ' confirmed! Total Rs ' || v_total, '/store/orders');

  return jsonb_build_object(
    'ok', true,
    'order_id', v_order_id,
    'subtotal', v_subtotal,
    'discount', v_total_discount,
    'total', v_total,
    'points_used', v_points_used,
    'new_balance', v_points_balance
  );
end;
$$;

-- Post creation reward (max 3 rewarded posts per day, +5 points each)
create or replace function public.reward_post_points(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today_count int;
  v_new_balance int;
begin
  select count(*) into v_today_count
  from public.points_ledger
  where user_id = p_user_id
    and reason = 'Create post reward'
    and created_at >= date_trunc('day', now());

  if v_today_count >= 3 then
    select points_balance into v_new_balance from public.profiles where id = p_user_id;
    return jsonb_build_object('ok', true, 'awarded', false, 'delta', 0, 'new_balance', v_new_balance, 'reason', 'Daily post reward cap (3/day) reached.');
  end if;

  update public.profiles
  set points_balance = points_balance + 5,
      lifetime_points = lifetime_points + 5
  where id = p_user_id
  returning points_balance into v_new_balance;

  insert into public.points_ledger (user_id, delta, reason)
  values (p_user_id, 5, 'Create post reward');

  insert into public.notifications (user_id, text, link)
  values (p_user_id, '+5 points earned for sharing a post!', '/wall');

  return jsonb_build_object('ok', true, 'awarded', true, 'delta', 5, 'new_balance', v_new_balance);
end;
$$;

-- ============================================================
-- 5. ROW LEVEL SECURITY (RLS)
-- ============================================================

alter table public.teams enable row level security;
alter table public.profiles enable row level security;
alter table public.matches enable row level security;
alter table public.player_stats enable row level security;
alter table public.trainings enable row level security;
alter table public.posts enable row level security;
alter table public.likes enable row level security;
alter table public.comments enable row level security;
alter table public.follows enable row level security;
alter table public.reports enable row level security;
alter table public.chat_rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.messages enable row level security;
alter table public.qr_codes enable row level security;
alter table public.qr_scans enable row level security;
alter table public.points_ledger enable row level security;
alter table public.coupons enable row level security;
alter table public.user_coupons enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.notifications enable row level security;
alter table public.match_reminders enable row level security;

-- Public read policies for social/sports catalog data
drop policy if exists "Public read teams" on public.teams;
create policy "Public read teams" on public.teams for select using (true);

drop policy if exists "Public read profiles" on public.profiles;
create policy "Public read profiles" on public.profiles for select using (true);

drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles
  for update using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Public read matches" on public.matches;
create policy "Public read matches" on public.matches for select using (true);
drop policy if exists "Admin manage matches" on public.matches;
create policy "Admin manage matches" on public.matches for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public read player_stats" on public.player_stats;
create policy "Public read player_stats" on public.player_stats for select using (true);
drop policy if exists "Admin manage player_stats" on public.player_stats;
create policy "Admin manage player_stats" on public.player_stats for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public read trainings" on public.trainings;
create policy "Public read trainings" on public.trainings for select using (true);
drop policy if exists "Admin manage trainings" on public.trainings;
create policy "Admin manage trainings" on public.trainings for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public read posts" on public.posts;
create policy "Public read posts" on public.posts for select using (true);
drop policy if exists "Users insert own posts" on public.posts;
create policy "Users insert own posts" on public.posts
  for insert with check (
    auth.uid() = author_id
    and (is_announcement = false or public.is_admin())
    and (is_pinned = false or public.is_admin())
  );
drop policy if exists "Author or admin delete posts" on public.posts;
create policy "Author or admin delete posts" on public.posts
  for delete using (auth.uid() = author_id or public.is_admin());
drop policy if exists "Admin update posts" on public.posts;
create policy "Admin update posts" on public.posts
  for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public read likes" on public.likes;
create policy "Public read likes" on public.likes for select using (true);
drop policy if exists "Users toggle own likes" on public.likes;
create policy "Users toggle own likes" on public.likes for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Public read comments" on public.comments;
create policy "Public read comments" on public.comments for select using (true);
drop policy if exists "Users insert own comments" on public.comments;
create policy "Users insert own comments" on public.comments for insert with check (auth.uid() = user_id);
drop policy if exists "Users delete own comments" on public.comments;
create policy "Users delete own comments" on public.comments for delete using (auth.uid() = user_id or public.is_admin());

drop policy if exists "Public read follows" on public.follows;
create policy "Public read follows" on public.follows for select using (true);
drop policy if exists "Users manage own follows" on public.follows;
create policy "Users manage own follows" on public.follows for all using (auth.uid() = follower_id) with check (auth.uid() = follower_id);

drop policy if exists "Users create reports" on public.reports;
create policy "Users create reports" on public.reports for insert with check (auth.uid() = reporter_id);
drop policy if exists "Admin read reports" on public.reports;
create policy "Admin read reports" on public.reports for select using (public.is_admin() or auth.uid() = reporter_id);

drop policy if exists "Public read chat_rooms" on public.chat_rooms;
create policy "Public read chat_rooms" on public.chat_rooms for select using (true);
drop policy if exists "Users create clan or admin team" on public.chat_rooms;
create policy "Users create clan or admin team" on public.chat_rooms
  for insert with check (
    auth.uid() = created_by
    and (type = 'clan' or public.is_admin())
  );

drop policy if exists "Public read room_members" on public.room_members;
create policy "Public read room_members" on public.room_members for select using (true);
drop policy if exists "Users join leave rooms" on public.room_members;
create policy "Users join leave rooms" on public.room_members for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Authenticated read messages" on public.messages;
create policy "Authenticated read messages" on public.messages for select using (auth.role() = 'authenticated');
drop policy if exists "Users send own messages" on public.messages;
create policy "Users send own messages" on public.messages for insert with check (auth.uid() = sender_id);
drop policy if exists "Sender or admin delete messages" on public.messages;
create policy "Sender or admin delete messages" on public.messages for delete using (auth.uid() = sender_id or public.is_admin());
drop policy if exists "Admin pin messages" on public.messages;
create policy "Admin pin messages" on public.messages for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin manage qr_codes" on public.qr_codes;
create policy "Admin manage qr_codes" on public.qr_codes for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "Authenticated read qr_scans" on public.qr_scans;
create policy "Authenticated read qr_scans" on public.qr_scans for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists "Own points_ledger" on public.points_ledger;
create policy "Own points_ledger" on public.points_ledger for select using (auth.uid() = user_id);

drop policy if exists "Public read coupons" on public.coupons;
create policy "Public read coupons" on public.coupons for select using (true);

drop policy if exists "Own user_coupons" on public.user_coupons;
create policy "Own user_coupons" on public.user_coupons for select using (auth.uid() = user_id);

drop policy if exists "Public read products" on public.products;
create policy "Public read products" on public.products for select using (true);

drop policy if exists "Own orders" on public.orders;
create policy "Own orders" on public.orders for select using (auth.uid() = user_id);

drop policy if exists "Own notifications" on public.notifications;
create policy "Own notifications" on public.notifications for select using (auth.uid() = user_id);
drop policy if exists "Update own notifications" on public.notifications;
create policy "Update own notifications" on public.notifications for update using (auth.uid() = user_id);
drop policy if exists "Admin insert notifications" on public.notifications;
create policy "Admin insert notifications" on public.notifications for insert with check (public.is_admin() or auth.uid() = user_id);

drop policy if exists "Own match_reminders" on public.match_reminders;
create policy "Own match_reminders" on public.match_reminders for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ============================================================
-- 6. REALTIME PUBLICATION
-- ============================================================

do $$
begin
  alter publication supabase_realtime add table public.posts;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.likes;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.comments;
exception when duplicate_object then null;
end $$;

-- ============================================================
-- 7. STORAGE BUCKETS & POLICIES
-- ============================================================

insert into storage.buckets (id, name, public)
values
  ('posts', 'posts', true),
  ('avatars', 'avatars', true),
  ('products', 'products', true)
on conflict (id) do update set public = true;

drop policy if exists "Public read storage" on storage.objects;
create policy "Public read storage" on storage.objects
  for select using (bucket_id in ('posts', 'avatars', 'products'));

drop policy if exists "Authenticated upload posts and avatars" on storage.objects;
create policy "Authenticated upload posts and avatars" on storage.objects
  for insert with check (
    auth.role() = 'authenticated'
    and bucket_id in ('posts', 'avatars')
  );

drop policy if exists "Users delete own storage objects" on storage.objects;
create policy "Users delete own storage objects" on storage.objects
  for delete using (auth.uid() = owner);

-- ============================================================
-- 8. SCHEMA & TABLE GRANTS
-- ============================================================

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant all on all routines in schema public to anon, authenticated, service_role;

