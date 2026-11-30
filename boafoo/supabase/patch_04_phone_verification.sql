-- =====================================================================
-- Boafoɔ patch 04: phone number verification (SMS code)
-- Run once in Supabase SQL Editor, AFTER schema.sql, patch_02 and patch_03.
-- Existing test accounts will show as "not verified" until they verify.
-- =====================================================================
alter table public.profiles add column phone_verified boolean not null default false;

-- One-time codes. RLS on with NO policies = only the server (service role) can touch it.
create table public.phone_otps (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  phone      text not null,
  code_hash  text not null,
  expires_at timestamptz not null,
  attempts   int not null default 0,
  used       boolean not null default false,
  created_at timestamptz not null default now()
);
create index phone_otps_user_idx on public.phone_otps (user_id, created_at desc);
alter table public.phone_otps enable row level security;

-- Users can't mark themselves verified; changing the phone number resets verification.
create or replace function public.protect_profile_fields() returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.role        := old.role;
    new.is_verified := old.is_verified;
    new.is_active   := old.is_active;
    new.phone_verified := case when new.phone is distinct from old.phone then false else old.phone_verified end;
  end if;
  return new;
end $$;

create function public.is_phone_verified() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select phone_verified from public.profiles where id = auth.uid()), false);
$$;

-- Customers need a verified phone to book.
drop policy "bookings create" on public.bookings;
create policy "bookings create" on public.bookings for insert to authenticated
  with check (customer_id = auth.uid() and public.is_active_user() and public.is_phone_verified());

-- Only handymen with a verified phone appear in search.
create or replace function public.nearby_providers(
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
  where p.role = 'handyman' and p.is_active and p.phone_verified and p.location is not null
    and st_dwithin(p.location, st_setsrid(st_point(lng, lat), 4326)::geography, radius_m)
    and (cat_id is null or exists (
          select 1 from public.provider_services s
          where s.provider_id = p.id and s.category_id = cat_id))
  order by distance_m;
$$;
