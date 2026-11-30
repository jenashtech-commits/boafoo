-- Boafoɔ patch 11: provider availability and protected completed-job complaints.
-- Run after patches 02 through 10.
alter table public.profiles add column if not exists is_available boolean not null default false;

create table if not exists public.complaints (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete restrict,
  customer_id uuid not null references public.profiles(id),
  provider_id uuid not null references public.profiles(id),
  complaint text not null check (length(trim(complaint)) between 10 and 3000),
  provider_response text check (provider_response is null or length(provider_response) <= 3000),
  status text not null default 'open' check (status in ('open','under_review','resolved','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint complaint_booking_parties check (customer_id <> provider_id)
);
create index if not exists complaints_provider_idx on public.complaints(provider_id,created_at desc);
create index if not exists complaints_customer_idx on public.complaints(customer_id,created_at desc);
alter table public.complaints enable row level security;
grant select,insert,update on public.complaints to authenticated;

drop policy if exists "complaints read participants" on public.complaints;
create policy "complaints read participants" on public.complaints for select to authenticated
 using (customer_id=auth.uid() or provider_id=auth.uid() or public.is_admin());
drop policy if exists "complaints create customer" on public.complaints;
create policy "complaints create customer" on public.complaints for insert to authenticated
 with check (customer_id=auth.uid() and status='open' and provider_response is null and exists (
   select 1 from public.bookings b where b.id=booking_id and b.customer_id=auth.uid()
     and b.provider_id=complaints.provider_id and b.status='completed'));
drop policy if exists "complaints provider response" on public.complaints;
create policy "complaints provider response" on public.complaints for update to authenticated
 using (provider_id=auth.uid()) with check (provider_id=auth.uid());
drop policy if exists "complaints admin manage" on public.complaints;
create policy "complaints admin manage" on public.complaints for all to authenticated
 using (public.is_admin()) with check (public.is_admin());

create or replace function public.protect_complaint_fields() returns trigger
language plpgsql set search_path=public as $$
begin
 if public.is_admin() then new.updated_at:=now(); return new; end if;
 if auth.uid()=old.provider_id then
   if new.id is distinct from old.id or new.booking_id is distinct from old.booking_id
     or new.customer_id is distinct from old.customer_id or new.provider_id is distinct from old.provider_id
     or new.complaint is distinct from old.complaint or new.status is distinct from old.status
     or new.created_at is distinct from old.created_at then
     raise exception 'Providers may only submit a response to a complaint';
   end if;
   if old.provider_response is not null then raise exception 'A provider response has already been submitted'; end if;
   new.updated_at:=now(); return new;
 end if;
 raise exception 'Not permitted';
end $$;
drop trigger if exists complaints_protect on public.complaints;
create trigger complaints_protect before update on public.complaints
 for each row execute function public.protect_complaint_fields();

-- A provider can change availability but cannot grant themselves verification or admin privileges.
create or replace function public.protect_profile_fields() returns trigger
language plpgsql set search_path=public as $$
begin
 if coalesce(current_setting('app.system',true),'')='1' then return new; end if;
 if auth.uid() is not null and not public.is_admin() then
   if coalesce(current_setting('app.onboarding',true),'') <> '1' then
     new.role:=old.role; new.role_set:=old.role_set;
   end if;
   new.is_verified:=old.is_verified; new.is_active:=old.is_active;
   new.rating_avg:=old.rating_avg; new.rating_count:=old.rating_count;
   new.kyc_status:=old.kyc_status; new.kyc_verified_at:=old.kyc_verified_at;
   new.phone_verified:=case when new.phone is distinct from old.phone then false else old.phone_verified end;
 end if;
 return new;
end $$;
