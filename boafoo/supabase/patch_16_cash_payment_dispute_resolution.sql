-- Boafoɔ patch 16: auditable admin resolution for mismatched cash payments.
-- Run after patches 10 and 11. Safe to run more than once.

alter table public.bookings
  add column if not exists cash_resolution text,
  add column if not exists cash_resolution_note text,
  add column if not exists cash_resolved_at timestamptz,
  add column if not exists cash_resolved_by uuid references public.profiles(id);

alter table public.bookings drop constraint if exists bookings_cash_resolution_check;
alter table public.bookings add constraint bookings_cash_resolution_check
  check (cash_resolution is null or cash_resolution in ('accept_customer','accept_provider'));

create index if not exists bookings_cash_dispute_idx
  on public.bookings(payment_disputed, cash_resolved_at);

create or replace function public.admin_resolve_cash_payment(
  bid uuid,
  resolution text,
  note text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  b public.bookings;
  pct numeric;
  basis numeric;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if resolution not in ('accept_customer','accept_provider') then
    raise exception 'Invalid cash payment resolution';
  end if;

  select * into b from public.bookings
   where id = bid and payment_method = 'cash' and payment_disputed = true
   for update;
  if not found then raise exception 'No disputed cash payment was found'; end if;
  if b.customer_paid_at is null or b.provider_received_at is null then
    raise exception 'Both parties must submit their payment confirmation first';
  end if;

  basis := case when resolution = 'accept_customer' then b.payment_amount else b.provider_amount end;
  if basis is null or basis <= 0 then raise exception 'The selected payment amount is invalid'; end if;
  pct := coalesce(nullif(public.setting('commission_percent', '10'), '')::numeric, 10);

  perform set_config('app.system', '1', true);
  update public.bookings
     set payment_disputed = false,
         cash_resolution = resolution,
         cash_resolution_note = nullif(trim(coalesce(note, '')), ''),
         cash_resolved_at = now(),
         cash_resolved_by = auth.uid(),
         commission_amount = round(basis * pct / 100, 2),
         commission_status = case when commission_status in ('paid','waived') then commission_status else 'due' end,
         commission_due_at = case when commission_status in ('paid','waived') then commission_due_at else coalesce(commission_due_at, now() + make_interval(days => coalesce(nullif(public.setting('commission_grace_days','7'),'')::int,7))) end
   where id = bid;
  perform set_config('app.system', '', true);
end $$;

grant execute on function public.admin_resolve_cash_payment(uuid, text, text) to authenticated;
