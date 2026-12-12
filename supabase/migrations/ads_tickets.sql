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
