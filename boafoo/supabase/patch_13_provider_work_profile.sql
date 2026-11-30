-- Boafoɔ patch 13: provider experience, service radius and working availability.
-- Run after patch 12.
alter table public.profiles add column if not exists experience_years int not null default 0 check(experience_years between 0 and 60);
alter table public.profiles add column if not exists service_radius_km int not null default 5 check(service_radius_km between 1 and 100);
alter table public.profiles add column if not exists availability jsonb not null default '{}'::jsonb;
alter table public.profiles add column if not exists emergency_jobs boolean not null default false;
alter table public.profiles add column if not exists community text;
alter table public.profiles add column if not exists town text;
