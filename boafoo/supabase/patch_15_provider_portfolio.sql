-- Boafoɔ patch 15: public work portfolio photos for approved handyman profiles.
-- Run after patch 14. Photos are public; users can upload/delete only their own.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio', 'portfolio', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

create table if not exists public.provider_portfolio_photos (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.profiles(id) on delete cascade,
  storage_path text not null unique,
  caption text check (caption is null or length(caption) <= 180),
  created_at timestamptz not null default now()
);
create index if not exists provider_portfolio_owner_idx on public.provider_portfolio_photos(provider_id, created_at desc);
alter table public.provider_portfolio_photos enable row level security;
grant select on public.provider_portfolio_photos to anon, authenticated;
grant insert, delete on public.provider_portfolio_photos to authenticated;

drop policy if exists "portfolio photos public read" on public.provider_portfolio_photos;
create policy "portfolio photos public read" on public.provider_portfolio_photos for select to anon, authenticated using (true);
drop policy if exists "portfolio photos owner insert" on public.provider_portfolio_photos;
create policy "portfolio photos owner insert" on public.provider_portfolio_photos for insert to authenticated
  with check (provider_id = auth.uid() and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'handyman'));
drop policy if exists "portfolio photos owner delete" on public.provider_portfolio_photos;
create policy "portfolio photos owner delete" on public.provider_portfolio_photos for delete to authenticated using (provider_id = auth.uid());

 drop policy if exists "portfolio storage public read" on storage.objects;
create policy "portfolio storage public read" on storage.objects for select using (bucket_id = 'portfolio');
drop policy if exists "portfolio storage owner upload" on storage.objects;
create policy "portfolio storage owner upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'portfolio' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "portfolio storage owner delete" on storage.objects;
create policy "portfolio storage owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'portfolio' and (storage.foldername(name))[1] = auth.uid()::text);
