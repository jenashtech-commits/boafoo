-- Boafoɔ patch 12: provider-level individual service listings and price ranges.
-- Run after patch 11.
create table if not exists public.provider_service_items (
 id uuid primary key default gen_random_uuid(),
 provider_id uuid not null references public.profiles(id) on delete cascade,
 category_id int not null references public.categories(id),
 service_name text not null check(length(trim(service_name)) between 2 and 100),
 price_min numeric(10,2) not null check(price_min >= 0),
 price_max numeric(10,2) not null check(price_max >= price_min),
 price_unit text not null default 'per job' check(price_unit in ('per job','per hour','per visit')),
 created_at timestamptz not null default now(),
 unique(provider_id,category_id,service_name)
);
create index if not exists provider_service_items_provider_idx on public.provider_service_items(provider_id);
alter table public.provider_service_items enable row level security;
grant select on public.provider_service_items to anon,authenticated;
grant insert,update,delete on public.provider_service_items to authenticated;
drop policy if exists "provider service items read" on public.provider_service_items;
create policy "provider service items read" on public.provider_service_items for select to anon,authenticated using(true);
drop policy if exists "provider service items manage" on public.provider_service_items;
create policy "provider service items manage" on public.provider_service_items for all to authenticated
 using(provider_id=auth.uid() or public.is_admin()) with check(provider_id=auth.uid() or public.is_admin());

-- A controlled starter catalogue; admins can extend it later.
create table if not exists public.service_catalog (
 id serial primary key,
 category_id int not null references public.categories(id) on delete cascade,
 name text not null,
 active boolean not null default true,
 unique(category_id,name)
);
insert into public.service_catalog(category_id,name)
select c.id,v.name from public.categories c join (values
 ('Plumbing','Sink fixing'),('Plumbing','Toilet fixing'),('Plumbing','Pipe repairs'),('Plumbing','Tap installation'),('Plumbing','Water heater installation'),
 ('Electrical','Wiring'),('Electrical','Socket and switch repairs'),('Electrical','Light installation'),('Electrical','Fault diagnosis'),
 ('Carpentry','Door repairs'),('Carpentry','Cabinet making'),('Carpentry','Furniture repairs'),('Carpentry','Roof carpentry'),
 ('AC & Appliances','Air-conditioner installation'),('AC & Appliances','AC servicing'),('AC & Appliances','Refrigerator repairs'),
 ('Repairs','General home repairs'),('Painting','Interior painting'),('Painting','Exterior painting')
) as v(category,name) on c.name=v.category
on conflict(category_id,name) do nothing;
alter table public.service_catalog enable row level security;
grant select on public.service_catalog to anon,authenticated;
grant insert,update,delete on public.service_catalog to authenticated;
drop policy if exists "service catalogue read" on public.service_catalog;
create policy "service catalogue read" on public.service_catalog for select using(active=true or public.is_admin());


drop policy if exists "service catalogue admin" on public.service_catalog;
create policy "service catalogue admin" on public.service_catalog for all to authenticated
 using(public.is_admin()) with check(public.is_admin());
