-- Boafoɔ patch 14: private provider payout destination records.
-- Run after patches 11, 12 and 13. This stores destination details only;
-- it does not initiate payments or connect a payment gateway.

create table if not exists public.provider_payout_methods (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.profiles(id) on delete cascade,
  method_type text not null check (method_type in ('mobile_money','bank')),
  provider text not null check (length(trim(provider)) between 2 and 80),
  account_name text not null check (length(trim(account_name)) between 2 and 120),
  account_number text not null check (length(trim(account_number)) between 5 and 40),
  bank_branch text,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payout_method_owner_is_handyman check (provider_id is not null)
);

create index if not exists provider_payout_methods_owner_idx
  on public.provider_payout_methods(provider_id, created_at);

alter table public.provider_payout_methods enable row level security;
revoke all on public.provider_payout_methods from anon;
grant select, insert, update, delete on public.provider_payout_methods to authenticated;

 drop policy if exists "provider payout owner or admin read" on public.provider_payout_methods;
create policy "provider payout owner or admin read"
  on public.provider_payout_methods for select to authenticated
  using (provider_id = auth.uid() or public.is_admin());

drop policy if exists "provider payout owner manage" on public.provider_payout_methods;
create policy "provider payout owner manage"
  on public.provider_payout_methods for all to authenticated
  using (provider_id = auth.uid() and exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'handyman'
  ))
  with check (provider_id = auth.uid() and exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'handyman'
  ));

create or replace function public.touch_provider_payout_method()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists provider_payout_methods_touch on public.provider_payout_methods;
create trigger provider_payout_methods_touch before update on public.provider_payout_methods
  for each row execute function public.touch_provider_payout_method();
