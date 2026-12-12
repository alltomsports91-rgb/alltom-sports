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
