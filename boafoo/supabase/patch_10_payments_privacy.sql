-- =====================================================================
-- Boafoɔ patch 10: job confirmation + cash payment + commission, hidden contact details
-- Run once in Supabase SQL Editor, after patches 02 to 09.
-- =====================================================================

-- ---------- settings (admin edits these in Admin portal > Payments) ----------
create table public.app_settings (key text primary key, value text not null);
insert into public.app_settings (key, value) values
  ('commission_percent', '10'),
  ('commission_grace_days', '7'),
  ('commission_instructions', 'Send the commission by mobile money to [YOUR MOMO NUMBER AND NAME]. Use the job code shown on this page as the reference.');
alter table public.app_settings enable row level security;
grant select, insert, update on public.app_settings to authenticated;
grant all on public.app_settings to service_role;
create policy "settings read" on public.app_settings for select to authenticated using (true);
create policy "settings admin write" on public.app_settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create function public.setting(k text, d text default null) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select value from public.app_settings where key = k), d);
$$;

-- ---------- booking columns for the completion / payment / commission steps ----------
alter table public.bookings
  add column customer_confirmed_at   timestamptz,
  add column payment_method          text check (payment_method in ('cash', 'online')),
  add column payment_amount          numeric(10,2),
  add column customer_paid_at        timestamptz,
  add column provider_amount         numeric(10,2),
  add column provider_received_at    timestamptz,
  add column payment_disputed        boolean not null default false,
  add column commission_amount       numeric(10,2),
  add column commission_status       text not null default 'none' check (commission_status in ('none', 'due', 'submitted', 'paid', 'waived')),
  add column commission_due_at       timestamptz,
  add column commission_ref          text,
  add column commission_note         text,
  add column commission_submitted_at timestamptz,
  add column commission_paid_at      timestamptz,
  add column dispatched_at           timestamptz;   -- admin has shared contact details with the handyman

-- Participants can't edit any of these directly: only the functions below (or an admin) can.
create or replace function public.enforce_booking_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('app.system', true), '') = '1' or pg_trigger_depth() > 1
     or auth.uid() is null or public.is_admin() then return new; end if;

  if new.customer_id <> old.customer_id or new.provider_id <> old.provider_id
     or new.category_id is distinct from old.category_id
     or new.agreed_price is distinct from old.agreed_price
     or new.description <> old.description
     or new.customer_confirmed_at is distinct from old.customer_confirmed_at
     or new.payment_method is distinct from old.payment_method
     or new.payment_amount is distinct from old.payment_amount
     or new.customer_paid_at is distinct from old.customer_paid_at
     or new.provider_amount is distinct from old.provider_amount
     or new.provider_received_at is distinct from old.provider_received_at
     or new.payment_disputed is distinct from old.payment_disputed
     or new.commission_amount is distinct from old.commission_amount
     or new.commission_status is distinct from old.commission_status
     or new.commission_due_at is distinct from old.commission_due_at
     or new.commission_ref is distinct from old.commission_ref
     or new.commission_note is distinct from old.commission_note
     or new.commission_submitted_at is distinct from old.commission_submitted_at
     or new.commission_paid_at is distinct from old.commission_paid_at
     or new.dispatched_at is distinct from old.dispatched_at then
    raise exception 'Those booking fields cannot be changed';
  end if;

  if new.status is distinct from old.status then
    if auth.uid() = old.provider_id and (
         (old.status = 'requested'   and new.status in ('accepted', 'declined')) or
         (old.status = 'accepted'    and new.status = 'in_progress') or
         (old.status = 'in_progress' and new.status = 'completed')) then
      return new;
    elsif auth.uid() = old.customer_id and old.status in ('requested', 'accepted') and new.status = 'cancelled' then
      return new;
    else
      raise exception 'Invalid status change';
    end if;
  end if;
  return new;
end $$;

-- ---------- the steps ----------
-- 1) Customer inspects the finished job and confirms it.
create function public.customer_confirm_completion(bid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform set_config('app.system', '1', true);
  update public.bookings set customer_confirmed_at = now()
   where id = bid and customer_id = auth.uid() and status = 'completed' and customer_confirmed_at is null;
  get diagnostics n = row_count;
  perform set_config('app.system', '', true);
  if n = 0 then raise exception 'This job cannot be confirmed right now'; end if;
end $$;

-- 2) Customer says how much they paid and how (cash for now; online comes later).
create function public.customer_declare_payment(bid uuid, amount numeric, method text) returns void
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if method <> 'cash' then raise exception 'Only cash payment is available right now'; end if;
  if amount is null or amount <= 0 then raise exception 'Enter the amount you paid'; end if;
  perform set_config('app.system', '1', true);
  update public.bookings set payment_method = method, payment_amount = amount, customer_paid_at = now()
   where id = bid and customer_id = auth.uid() and customer_confirmed_at is not null and customer_paid_at is null;
  get diagnostics n = row_count;
  perform set_config('app.system', '', true);
  if n = 0 then raise exception 'Payment cannot be recorded right now'; end if;
end $$;

-- 3) Handyman confirms the cash they received. Boafoɔ's commission becomes due.
--    Commission is worked out on the HIGHER of the two amounts; a mismatch is flagged for admin.
create function public.provider_confirm_payment(bid uuid, amount numeric) returns void
language plpgsql security definer set search_path = public as $$
declare b public.bookings; pct numeric; days int; basis numeric;
begin
  if amount is null or amount <= 0 then raise exception 'Enter the amount you received'; end if;
  select * into b from public.bookings
   where id = bid and provider_id = auth.uid() and customer_paid_at is not null and provider_received_at is null for update;
  if not found then raise exception 'Payment cannot be confirmed right now'; end if;
  pct  := coalesce(nullif(public.setting('commission_percent', '10'), '')::numeric, 10);
  days := coalesce(nullif(public.setting('commission_grace_days', '7'), '')::int, 7);
  basis := greatest(b.payment_amount, amount);
  perform set_config('app.system', '1', true);
  update public.bookings
     set provider_amount = amount, provider_received_at = now(),
         payment_disputed = (amount is distinct from b.payment_amount),
         commission_amount = round(basis * pct / 100, 2), commission_status = 'due',
         commission_due_at = now() + make_interval(days => days)
   where id = bid;
  perform set_config('app.system', '', true);
end $$;

-- 4) Handyman reports they paid the commission (mobile money reference). Admin then confirms.
create function public.provider_submit_commission(bid uuid, ref text) returns void
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if length(trim(coalesce(ref, ''))) < 4 then raise exception 'Enter the mobile money reference'; end if;
  perform set_config('app.system', '1', true);
  update public.bookings set commission_status = 'submitted', commission_ref = trim(ref),
         commission_submitted_at = now(), commission_note = null
   where id = bid and provider_id = auth.uid() and commission_status = 'due';
  get diagnostics n = row_count;
  perform set_config('app.system', '', true);
  if n = 0 then raise exception 'No commission is due for this job'; end if;
end $$;

-- 5) Admin confirms, rejects (handyman must resubmit) or waives the commission.
create function public.admin_resolve_commission(bid uuid, action text, note text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if action not in ('paid', 'rejected', 'waived') then raise exception 'Invalid action'; end if;
  perform set_config('app.system', '1', true);
  update public.bookings
     set commission_status = case action when 'paid' then 'paid' when 'waived' then 'waived' else 'due' end,
         commission_paid_at = case when action = 'paid' then now() else commission_paid_at end,
         commission_note = case when action = 'rejected'
                  then coalesce(nullif(trim(note), ''), 'Payment not received. Please check the reference and resubmit.') else null end
   where id = bid and commission_status in ('submitted', 'due');
  perform set_config('app.system', '', true);
end $$;

grant execute on function public.customer_confirm_completion(uuid) to authenticated;
grant execute on function public.customer_declare_payment(uuid, numeric, text) to authenticated;
grant execute on function public.provider_confirm_payment(uuid, numeric) to authenticated;
grant execute on function public.provider_submit_commission(uuid, text) to authenticated;
grant execute on function public.admin_resolve_commission(uuid, text, text) to authenticated;

-- ---------- handymen with overdue commission are hidden and can't receive new bookings ----------
create function public.provider_in_good_standing(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.bookings
                      where provider_id = pid and commission_status = 'due' and commission_due_at < now());
$$;

drop policy "bookings create" on public.bookings;
create policy "bookings create" on public.bookings for insert to authenticated
  with check (customer_id = auth.uid() and public.is_active_user() and public.provider_in_good_standing(provider_id));

create or replace function public.featured_providers(
  lat double precision default null, lng double precision default null,
  radius_m int default 15000, lim int default 12
) returns table (
  id uuid, full_name text, avatar_url text, area text, rating_avg numeric, rating_count int,
  is_verified boolean, min_fee numeric, service_name text, distance_m double precision
)
language sql stable security definer set search_path = public, extensions as $$
  select p.id, p.full_name, p.avatar_url, p.area, p.rating_avg, p.rating_count, p.is_verified,
         (select s.fee from public.provider_services s where s.provider_id = p.id order by s.fee limit 1),
         (select c.name from public.provider_services s join public.categories c on c.id = s.category_id
            where s.provider_id = p.id order by s.fee limit 1),
         case when lat is null or lng is null or p.location is null then null
              else st_distance(p.location, st_setsrid(st_point(lng, lat), 4326)::geography) end
  from public.profiles p
  where p.role = 'handyman' and p.is_active and p.kyc_status = 'approved'
    and public.provider_in_good_standing(p.id)
    and exists (select 1 from public.provider_services s where s.provider_id = p.id)
    and (lat is null or lng is null or
         (p.location is not null and st_dwithin(p.location, st_setsrid(st_point(lng, lat), 4326)::geography, radius_m)))
  order by p.is_verified desc, p.rating_avg desc, p.rating_count desc, p.created_at
  limit lim;
$$;

create or replace function public.providers_by_service(
  cat_id int default null, lat double precision default null, lng double precision default null
) returns table (
  id uuid, full_name text, avatar_url text, area text, bio text, is_verified boolean,
  rating_avg numeric, rating_count int, distance_m double precision, services jsonb
)
language sql stable security definer set search_path = public, extensions as $$
  select t.* from (
    select p.id, p.full_name, p.avatar_url, p.area, p.bio, p.is_verified, p.rating_avg, p.rating_count,
           case when lat is null or lng is null or p.location is null then null
                else st_distance(p.location, st_setsrid(st_point(lng, lat), 4326)::geography) end as distance_m,
           (select coalesce(jsonb_agg(jsonb_build_object(
                     'category_id', s.category_id, 'fee', s.fee, 'unit', s.fee_unit)), '[]'::jsonb)
              from public.provider_services s where s.provider_id = p.id) as services
    from public.profiles p
    where p.role = 'handyman' and p.is_active and p.kyc_status = 'approved'
      and public.provider_in_good_standing(p.id)
      and exists (select 1 from public.provider_services s
                  where s.provider_id = p.id and (cat_id is null or s.category_id = cat_id))
  ) t
  order by t.is_verified desc, t.distance_m asc nulls last, t.rating_avg desc
  limit 100;
$$;

-- ---------- contact details stay private ----------
-- Other users can no longer read each other's profile rows (which include phone numbers).
drop policy "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());

-- Safe fields only (no phone): yourself, admins, and the other person on a shared booking.
create view public.public_profiles as
  select p.id, p.full_name, p.avatar_url, p.area, p.role, p.is_verified, p.rating_avg, p.rating_count
  from public.profiles p
  where p.id = auth.uid() or public.is_admin() or exists (
    select 1 from public.bookings b
    where (b.customer_id = auth.uid() and b.provider_id = p.id)
       or (b.provider_id = auth.uid() and b.customer_id = p.id));
grant select on public.public_profiles to authenticated;

-- Block phone numbers, emails and "WhatsApp" in chat, so jobs stay on Boafoɔ (admins are exempt).
create function public.block_contact_sharing() returns trigger
language plpgsql set search_path = public as $$
begin
  if public.is_admin() then return new; end if;
  if length(regexp_replace(new.body, '[^0-9]', '', 'g')) >= 9 or new.body ~* '(@|whats\s*app|telegram)' then
    raise exception 'For your safety, phone numbers and contact details can''t be shared here. Boafoɔ will share what is needed for the job.';
  end if;
  return new;
end $$;
create trigger messages_no_contacts before insert on public.messages
  for each row execute function public.block_contact_sharing();

-- Same rule for the job description and address on new requests.
create function public.block_contact_in_booking() returns trigger
language plpgsql set search_path = public as $$
begin
  if public.is_admin() then return new; end if;
  if length(regexp_replace(coalesce(new.description, '') || ' ' || coalesce(new.address, ''), '[^0-9]', '', 'g')) >= 9
     or (coalesce(new.description, '') || ' ' || coalesce(new.address, '')) ~* '(@|whats\s*app|telegram)' then
    raise exception 'Please don''t put phone numbers or contact details in the request. Boafoɔ will share what is needed.';
  end if;
  return new;
end $$;
create trigger bookings_no_contacts before insert on public.bookings
  for each row execute function public.block_contact_in_booking();
