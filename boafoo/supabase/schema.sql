-- =====================================================================
-- Boafoɔ database schema (Supabase / Postgres)
-- Run once in: Supabase dashboard > SQL Editor > New query > Run
-- =====================================================================

create extension if not exists postgis with schema extensions;

-- ---------- Types ----------
create type user_role      as enum ('customer', 'handyman', 'admin');
create type booking_status as enum ('requested', 'accepted', 'declined', 'in_progress', 'completed', 'cancelled');
create type offer_status   as enum ('pending', 'accepted', 'rejected', 'countered');

-- ---------- Profiles (one row per auth user) ----------
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  role        user_role not null default 'customer',
  full_name   text not null default '',
  phone       text unique,
  area        text,
  bio         text,
  location    extensions.geography(point, 4326),
  is_verified boolean not null default false,   -- set by admin
  is_active   boolean not null default true,    -- admin can suspend
  created_at  timestamptz not null default now()
);
create index profiles_location_idx on public.profiles using gist (location);

-- ---------- Service categories (managed by admin) ----------
create table public.categories (
  id     serial primary key,
  name   text not null unique,
  active boolean not null default true
);
insert into public.categories (name) values
  ('Plumbing'), ('Electrical'), ('Carpentry'), ('Repairs'),
  ('Painting'), ('AC & Appliances'), ('Other');

-- ---------- Services a handyman offers, with fees ----------
create table public.provider_services (
  id          uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.profiles(id) on delete cascade,
  category_id int  not null references public.categories(id),
  fee         numeric(10,2) not null check (fee >= 0),      -- GH₵
  fee_unit    text not null default 'per job' check (fee_unit in ('per job','per hour','per visit')),
  notes       text,
  unique (provider_id, category_id)
);

-- ---------- Bookings (customer requests a handyman) ----------
create table public.bookings (
  id           uuid primary key default gen_random_uuid(),
  customer_id  uuid not null references public.profiles(id),
  provider_id  uuid not null references public.profiles(id),
  category_id  int references public.categories(id),
  description  text not null,
  address      text,
  location     extensions.geography(point, 4326),
  status       booking_status not null default 'requested',
  agreed_price numeric(10,2),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index bookings_customer_idx on public.bookings (customer_id);
create index bookings_provider_idx on public.bookings (provider_id);

-- ---------- Chat messages (per booking) ----------
create table public.messages (
  id         uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  sender_id  uuid not null references public.profiles(id),
  body       text not null check (length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index messages_booking_idx on public.messages (booking_id, created_at);

-- ---------- Price radar offers (per booking) ----------
create table public.price_offers (
  id         uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  offered_by uuid not null references public.profiles(id),
  amount     numeric(10,2) not null check (amount > 0),
  status     offer_status not null default 'pending',
  created_at timestamptz not null default now()
);
create index offers_booking_idx on public.price_offers (booking_id, created_at);

-- =====================================================================
-- Helper functions
-- =====================================================================
create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create function public.is_booking_participant(bid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.bookings
    where id = bid and (customer_id = auth.uid() or provider_id = auth.uid())
  );
$$;

-- Create a profile automatically when someone signs up.
-- Signup metadata: { role: 'customer' | 'handyman', full_name, phone }
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, role, full_name, phone)
  values (
    new.id,
    case when new.raw_user_meta_data->>'role' = 'handyman'
         then 'handyman'::user_role else 'customer'::user_role end,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    nullif(new.raw_user_meta_data->>'phone', '')
  );
  return new;
end $$;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Stop users from promoting themselves or verifying themselves.
-- (Changes made from the SQL editor are allowed, e.g. creating the first admin.)
create function public.protect_profile_fields() returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.role        := old.role;
    new.is_verified := old.is_verified;
    new.is_active   := old.is_active;
  end if;
  return new;
end $$;
create trigger protect_profile
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

-- Keep bookings.updated_at fresh.
create function public.touch_booking() returns trigger
language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger bookings_touch before update on public.bookings
  for each row execute function public.touch_booking();

-- When a price offer is accepted, record it as the booking's agreed price.
create function public.apply_accepted_offer() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'accepted' and old.status is distinct from 'accepted' then
    update public.bookings set agreed_price = new.amount where id = new.booking_id;
  end if;
  return new;
end $$;
create trigger offer_accepted after update on public.price_offers
  for each row execute function public.apply_accepted_offer();

-- =====================================================================
-- 5km search: handymen near a customer (optionally for one category).
-- Returns only safe fields (no phone numbers).
-- =====================================================================
create function public.nearby_providers(
  lat double precision, lng double precision,
  cat_id int default null, radius_m int default 5000
) returns table (
  id uuid, full_name text, area text, bio text,
  is_verified boolean, distance_m double precision, services jsonb
)
language sql stable security definer set search_path = public, extensions as $$
  select p.id, p.full_name, p.area, p.bio, p.is_verified,
         st_distance(p.location, st_setsrid(st_point(lng, lat), 4326)::geography) as distance_m,
         (select coalesce(jsonb_agg(jsonb_build_object(
                   'category_id', s.category_id, 'fee', s.fee, 'unit', s.fee_unit)), '[]'::jsonb)
            from public.provider_services s where s.provider_id = p.id) as services
  from public.profiles p
  where p.role = 'handyman' and p.is_active and p.location is not null
    and st_dwithin(p.location, st_setsrid(st_point(lng, lat), 4326)::geography, radius_m)
    and (cat_id is null or exists (
          select 1 from public.provider_services s
          where s.provider_id = p.id and s.category_id = cat_id))
  order by distance_m;
$$;

-- =====================================================================
-- Row Level Security: who can see and change what
-- =====================================================================
alter table public.profiles          enable row level security;
alter table public.categories        enable row level security;
alter table public.provider_services enable row level security;
alter table public.bookings          enable row level security;
alter table public.messages          enable row level security;
alter table public.price_offers      enable row level security;

-- profiles: your own, admins see all, and the other person on a shared booking
create policy "profiles read" on public.profiles for select to authenticated using (
  id = auth.uid() or public.is_admin() or exists (
    select 1 from public.bookings b
    where (b.customer_id = auth.uid() and b.provider_id = profiles.id)
       or (b.provider_id = auth.uid() and b.customer_id = profiles.id))
);
create policy "profiles update own" on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

-- categories: everyone reads, admins manage
create policy "categories read"  on public.categories for select using (true);
create policy "categories admin" on public.categories for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- provider_services: fees are public to signed-in users, owner manages
create policy "services read" on public.provider_services for select to authenticated using (true);
create policy "services own"  on public.provider_services for all to authenticated
  using (provider_id = auth.uid() or public.is_admin())
  with check (provider_id = auth.uid() or public.is_admin());

-- bookings: only the two people involved (and admins)
create policy "bookings read" on public.bookings for select to authenticated
  using (customer_id = auth.uid() or provider_id = auth.uid() or public.is_admin());
create policy "bookings create" on public.bookings for insert to authenticated
  with check (customer_id = auth.uid());
create policy "bookings update" on public.bookings for update to authenticated
  using (customer_id = auth.uid() or provider_id = auth.uid() or public.is_admin());

-- messages: only participants, and you can only send as yourself
create policy "messages read" on public.messages for select to authenticated
  using (public.is_booking_participant(booking_id) or public.is_admin());
create policy "messages send" on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_booking_participant(booking_id));

-- price offers: only participants
create policy "offers read" on public.price_offers for select to authenticated
  using (public.is_booking_participant(booking_id) or public.is_admin());
create policy "offers create" on public.price_offers for insert to authenticated
  with check (offered_by = auth.uid() and public.is_booking_participant(booking_id));
create policy "offers update" on public.price_offers for update to authenticated
  using (public.is_booking_participant(booking_id));

-- ---------- Realtime (live chat, live price offers, live booking status) ----------
alter publication supabase_realtime add table public.messages, public.price_offers, public.bookings;

-- =====================================================================
-- AFTER you sign up in the app, make yourself the first admin:
--   update public.profiles set role = 'admin' where phone = '0241234567';
-- =====================================================================
