-- =====================================================================
-- Boafoɔ patch 07: profile photos, reviews & ratings, recommended handymen, richer search
-- Run once in Supabase SQL Editor, after patches 02 to 06.
-- =====================================================================

-- ---------- new profile columns ----------
alter table public.profiles add column avatar_url text;
alter table public.profiles add column rating_avg numeric(3,2) not null default 0;
alter table public.profiles add column rating_count int not null default 0;

-- ---------- photo storage (public bucket, each user can only write to their own folder) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 2097152,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

create policy "avatars read" on storage.objects for select using (bucket_id = 'avatars');
create policy "avatars insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars update own" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- reviews: one per completed booking, written by the customer ----------
create table public.reviews (
  id          uuid primary key default gen_random_uuid(),
  booking_id  uuid not null unique references public.bookings(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(id),
  provider_id uuid not null references public.profiles(id),
  rating      int not null check (rating between 1 and 5),
  comment     text check (length(comment) <= 500),
  created_at  timestamptz not null default now()
);
create index reviews_provider_idx on public.reviews (provider_id);
alter table public.reviews enable row level security;
grant select, insert, delete on public.reviews to authenticated;
grant all on public.reviews to service_role;

create policy "reviews read" on public.reviews for select to authenticated
  using (reviewer_id = auth.uid() or provider_id = auth.uid() or public.is_admin());
create policy "reviews create" on public.reviews for insert to authenticated
  with check (reviewer_id = auth.uid() and exists (
    select 1 from public.bookings b
    where b.id = booking_id and b.customer_id = auth.uid()
      and b.provider_id = reviews.provider_id and b.status = 'completed'));
create policy "reviews admin delete" on public.reviews for delete to authenticated using (public.is_admin());

-- Keep each handyman's average rating up to date.
create function public.recompute_rating() returns trigger
language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  if tg_op = 'DELETE' then pid := old.provider_id; else pid := new.provider_id; end if;
  perform set_config('app.system', '1', true);
  update public.profiles
     set rating_avg   = (select coalesce(round(avg(rating)::numeric, 2), 0) from public.reviews where provider_id = pid),
         rating_count = (select count(*) from public.reviews where provider_id = pid)
   where id = pid;
  perform set_config('app.system', '', true);
  return null;
end $$;
create trigger reviews_rating after insert or update or delete on public.reviews
  for each row execute function public.recompute_rating();

-- Users can't edit their own rating, badge, role etc. (server functions are allowed to).
create or replace function public.protect_profile_fields() returns trigger
language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('app.system', true), '') = '1' then return new; end if;
  if auth.uid() is not null and not public.is_admin() then
    if coalesce(current_setting('app.onboarding', true), '') <> '1' then
      new.role := old.role;
      new.role_set := old.role_set;
    end if;
    new.is_verified := old.is_verified;
    new.is_active   := old.is_active;
    new.rating_avg  := old.rating_avg;
    new.rating_count := old.rating_count;
    new.phone_verified := case when new.phone is distinct from old.phone then false else old.phone_verified end;
  end if;
  return new;
end $$;

-- ---------- public discovery functions (safe fields only; callable without logging in) ----------
create function public.featured_providers(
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
  where p.role = 'handyman' and p.is_active and p.phone_verified
    and exists (select 1 from public.provider_services s where s.provider_id = p.id)
    and (lat is null or lng is null or
         (p.location is not null and st_dwithin(p.location, st_setsrid(st_point(lng, lat), 4326)::geography, radius_m)))
  order by p.is_verified desc, p.rating_avg desc, p.rating_count desc, p.created_at
  limit lim;
$$;

create function public.provider_public(pid uuid) returns table (
  id uuid, full_name text, avatar_url text, area text, bio text, rating_avg numeric, rating_count int,
  is_verified boolean, phone_verified boolean, member_since timestamptz, services jsonb
)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.avatar_url, p.area, p.bio, p.rating_avg, p.rating_count,
         p.is_verified, p.phone_verified, p.created_at,
         (select coalesce(jsonb_agg(jsonb_build_object('category_id', s.category_id, 'name', c.name,
                    'fee', s.fee, 'unit', s.fee_unit) order by c.id), '[]'::jsonb)
            from public.provider_services s join public.categories c on c.id = s.category_id
           where s.provider_id = p.id)
  from public.profiles p
  where p.id = pid and p.role = 'handyman' and p.is_active;
$$;

create function public.provider_reviews(pid uuid, lim int default 20) returns table (
  rating int, comment text, reviewer text, created_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select r.rating, r.comment,
         split_part(coalesce(nullif(pr.full_name, ''), 'Customer'), ' ', 1), r.created_at
  from public.reviews r join public.profiles pr on pr.id = r.reviewer_id
  where r.provider_id = pid order by r.created_at desc limit lim;
$$;

grant execute on function public.featured_providers(double precision, double precision, int, int) to anon, authenticated;
grant execute on function public.provider_public(uuid) to anon, authenticated;
grant execute on function public.provider_reviews(uuid, int) to anon, authenticated;

-- ---------- 5km search now returns photo + rating, and shows verified handymen first ----------
drop function public.nearby_providers(double precision, double precision, int, int);
create function public.nearby_providers(
  lat double precision, lng double precision,
  cat_id int default null, radius_m int default 5000
) returns table (
  id uuid, full_name text, avatar_url text, area text, bio text, is_verified boolean,
  rating_avg numeric, rating_count int, distance_m double precision, services jsonb
)
language sql stable security definer set search_path = public, extensions as $$
  select p.id, p.full_name, p.avatar_url, p.area, p.bio, p.is_verified, p.rating_avg, p.rating_count,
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
  order by p.is_verified desc, distance_m;
$$;
