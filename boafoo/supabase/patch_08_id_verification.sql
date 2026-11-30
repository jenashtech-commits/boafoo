-- =====================================================================
-- Boafoɔ patch 08: Ghana Card identity verification for handymen
-- Run once in Supabase SQL Editor, after patches 02 to 07.
-- Handymen must be approved here before they are listed or recommended.
-- =====================================================================

alter table public.profiles add column kyc_status text not null default 'none'
  check (kyc_status in ('none', 'pending', 'approved', 'rejected'));
alter table public.profiles add column kyc_verified_at timestamptz;

-- Handymen you had already marked "verified" by hand keep working (delete this line to re-check them all).
update public.profiles set kyc_status = 'approved', kyc_verified_at = now() where role = 'handyman' and is_verified;

-- ---------- submissions ----------
create table public.kyc_submissions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles(id) on delete cascade,
  card_number      text not null check (card_number ~ '^GHA-[0-9]{9}-[0-9]$'),
  card_name        text not null,
  selfie_challenge text,
  front_path       text,
  back_path        text,
  selfie_path      text,
  selfie2_path     text,
  consent_at       timestamptz not null,
  status           text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reject_reason    text,
  reviewed_by      uuid references public.profiles(id),
  reviewed_at      timestamptz,
  files_deleted_at timestamptz,
  created_at       timestamptz not null default now()
);
create unique index kyc_one_pending on public.kyc_submissions (user_id) where status = 'pending';
-- one Ghana Card can only back one handyman account
create unique index kyc_card_unique on public.kyc_submissions (card_number) where status in ('pending', 'approved');

alter table public.kyc_submissions enable row level security;
grant select, insert, update on public.kyc_submissions to authenticated;
grant all on public.kyc_submissions to service_role;

create policy "kyc read" on public.kyc_submissions for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy "kyc insert" on public.kyc_submissions for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending' and exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'handyman' and p.kyc_status in ('none', 'rejected')));
create policy "kyc admin update" on public.kyc_submissions for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- When a handyman submits, mark their profile "pending".
create function public.kyc_submitted() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('app.system', '1', true);
  update public.profiles set kyc_status = 'pending' where id = new.user_id;
  perform set_config('app.system', '', true);
  return null;
end $$;
create trigger kyc_after_insert after insert on public.kyc_submissions
  for each row execute function public.kyc_submitted();

-- Admin decision: approves (grants the verified badge) or rejects with a reason.
create function public.kyc_review(sub_id uuid, approve boolean, reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare s public.kyc_submissions;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  select * into s from public.kyc_submissions where id = sub_id and status = 'pending' for update;
  if not found then raise exception 'This submission is not pending'; end if;
  perform set_config('app.system', '1', true);
  update public.kyc_submissions
     set status = case when approve then 'approved' else 'rejected' end,
         reject_reason = case when approve then null else coalesce(nullif(trim(reason), ''), 'Please resubmit') end,
         reviewed_by = auth.uid(), reviewed_at = now()
   where id = sub_id;
  update public.profiles
     set kyc_status = case when approve then 'approved' else 'rejected' end,
         is_verified = approve,
         kyc_verified_at = case when approve then now() else null end
   where id = s.user_id;
  perform set_config('app.system', '', true);
end $$;
grant execute on function public.kyc_review(uuid, boolean, text) to authenticated;

-- ---------- private storage for ID photos (never public) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kyc', 'kyc', false, 3145728, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg'];

create policy "kyc upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'kyc' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "kyc read own or admin" on storage.objects for select to authenticated
  using (bucket_id = 'kyc' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "kyc admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'kyc' and public.is_admin());

-- ---------- users cannot touch their own verification status ----------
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
    new.kyc_status  := old.kyc_status;
    new.kyc_verified_at := old.kyc_verified_at;
    new.phone_verified := case when new.phone is distinct from old.phone then false else old.phone_verified end;
  end if;
  return new;
end $$;

-- ---------- only ID-approved handymen are listed, recommended or viewable ----------
create or replace function public.nearby_providers(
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
  where p.role = 'handyman' and p.is_active and p.phone_verified and p.kyc_status = 'approved'
    and p.location is not null
    and st_dwithin(p.location, st_setsrid(st_point(lng, lat), 4326)::geography, radius_m)
    and (cat_id is null or exists (
          select 1 from public.provider_services s
          where s.provider_id = p.id and s.category_id = cat_id))
  order by p.is_verified desc, distance_m;
$$;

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
  where p.role = 'handyman' and p.is_active and p.phone_verified and p.kyc_status = 'approved'
    and exists (select 1 from public.provider_services s where s.provider_id = p.id)
    and (lat is null or lng is null or
         (p.location is not null and st_dwithin(p.location, st_setsrid(st_point(lng, lat), 4326)::geography, radius_m)))
  order by p.is_verified desc, p.rating_avg desc, p.rating_count desc, p.created_at
  limit lim;
$$;

create or replace function public.provider_public(pid uuid) returns table (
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
  where p.id = pid and p.role = 'handyman' and p.is_active and p.kyc_status = 'approved';
$$;
