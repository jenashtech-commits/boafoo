-- =====================================================================
-- Boafoɔ patch 09: phone codes no longer required; list ALL approved handymen for a service
-- Run once in Supabase SQL Editor, after patches 02 to 08.
-- (Handymen must still pass the Ghana Card check in patch 08 to be listed.)
-- =====================================================================

-- Customers can book without a verified phone number.
drop policy "bookings create" on public.bookings;
create policy "bookings create" on public.bookings for insert to authenticated
  with check (customer_id = auth.uid() and public.is_active_user());

-- Recommended handymen on the home screen: no phone-code requirement.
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
    and exists (select 1 from public.provider_services s where s.provider_id = p.id)
    and (lat is null or lng is null or
         (p.location is not null and st_dwithin(p.location, st_setsrid(st_point(lng, lat), 4326)::geography, radius_m)))
  order by p.is_verified desc, p.rating_avg desc, p.rating_count desc, p.created_at
  limit lim;
$$;

-- Tapping a service lists every approved handyman offering it (nearest first when a location is known).
create function public.providers_by_service(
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
      and exists (select 1 from public.provider_services s
                  where s.provider_id = p.id and (cat_id is null or s.category_id = cat_id))
  ) t
  order by t.is_verified desc, t.distance_m asc nulls last, t.rating_avg desc
  limit 100;
$$;
grant execute on function public.providers_by_service(int, double precision, double precision) to anon, authenticated;
