-- Boafoɔ patch 17: manual payout requests for funds actually held by Boafoɔ.
-- This does NOT convert handyman-received cash into a platform balance and does not send money.
create table if not exists public.provider_payout_requests (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.profiles(id) on delete cascade,
  payout_method_id uuid not null references public.provider_payout_methods(id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0 and amount <= 1000000),
  status text not null default 'pending' check (status in ('pending','processing','paid','rejected','cancelled')),
  provider_note text,
  admin_note text,
  payment_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  processed_at timestamptz,
  constraint payout_request_note_length check (provider_note is null or length(provider_note) <= 500),
  constraint payout_request_admin_note_length check (admin_note is null or length(admin_note) <= 500)
);
create index if not exists provider_payout_requests_provider_idx on public.provider_payout_requests(provider_id, created_at desc);
create index if not exists provider_payout_requests_status_idx on public.provider_payout_requests(status, created_at desc);
alter table public.provider_payout_requests enable row level security;
revoke all on public.provider_payout_requests from anon;
grant select, insert, update on public.provider_payout_requests to authenticated;
drop policy if exists "provider payout requests read own or admin" on public.provider_payout_requests;
create policy "provider payout requests read own or admin" on public.provider_payout_requests for select to authenticated
using (provider_id = auth.uid() or public.is_admin());
drop policy if exists "handyman creates own payout request" on public.provider_payout_requests;
create policy "handyman creates own payout request" on public.provider_payout_requests for insert to authenticated
with check (provider_id = auth.uid() and status = 'pending' and exists (
  select 1 from public.profiles p where p.id = auth.uid() and p.role = 'handyman'
) and exists (
  select 1 from public.provider_payout_methods m where m.id = payout_method_id and m.provider_id = auth.uid()
));
drop policy if exists "admin manages payout requests" on public.provider_payout_requests;
create policy "admin manages payout requests" on public.provider_payout_requests for update to authenticated
using (public.is_admin()) with check (public.is_admin());
create or replace function public.touch_provider_payout_request()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists provider_payout_requests_touch on public.provider_payout_requests;
create trigger provider_payout_requests_touch before update on public.provider_payout_requests
for each row execute function public.touch_provider_payout_request();
