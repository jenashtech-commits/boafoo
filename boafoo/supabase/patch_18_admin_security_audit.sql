-- Boafoɔ patch 18: admin audit trail and stricter sensitive-action controls.
-- Run after patches 02-17. Safe to re-run.

-- 1) Append-only audit records. Store changed column names, not sensitive old/new values.
create table if not exists public.admin_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_table text not null,
  entity_id text,
  changed_fields text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists admin_audit_log_created_idx on public.admin_audit_log(created_at desc);
create index if not exists admin_audit_log_actor_idx on public.admin_audit_log(actor_id, created_at desc);
alter table public.admin_audit_log enable row level security;
revoke all on public.admin_audit_log from anon, authenticated;
grant select on public.admin_audit_log to authenticated;
drop policy if exists "admins read audit log" on public.admin_audit_log;
create policy "admins read audit log" on public.admin_audit_log for select to authenticated using (public.is_admin());

create or replace function public.write_admin_audit_log()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  oldj jsonb;
  newj jsonb;
  entity text;
  changed text[];
begin
  if auth.uid() is null or not public.is_admin() then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;
  oldj := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) else '{}'::jsonb end;
  newj := case when tg_op in ('UPDATE','INSERT') then to_jsonb(new) else '{}'::jsonb end;
  entity := coalesce(newj->>'id', oldj->>'id', newj->>'user_id', oldj->>'user_id');
  if tg_op = 'INSERT' then changed := array['<insert>'];
  elsif tg_op = 'DELETE' then changed := array['<delete>'];
  else
    select coalesce(array_agg(k order by k), '{}') into changed
    from (select key as k from jsonb_each(newj) where oldj->key is distinct from newj->key) x;
  end if;
  if coalesce(array_length(changed, 1), 0) > 0 then
    insert into public.admin_audit_log(actor_id, action, entity_table, entity_id, changed_fields)
    values (auth.uid(), tg_op, tg_table_name, entity, changed);
  end if;
  if tg_op = 'DELETE' then return old; else return new; end if;
end $$;

-- Audit the operational records administrators commonly change.
do $$
declare t text;
begin
  foreach t in array array['profiles','bookings','complaints','provider_payout_requests','kyc_submissions','categories','app_settings'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists audit_admin_update on public.%I', t);
      execute format('drop trigger if exists audit_admin_changes on public.%I', t);
      execute format('create trigger audit_admin_changes after insert or update or delete on public.%I for each row execute function public.write_admin_audit_log()', t);
    end if;
  end loop;
end $$;

-- Prevent authenticated users (including admins in the web client) from changing role.
-- First-admin bootstrap / emergency role changes must be done from trusted SQL editor access.
create or replace function public.protect_profile_fields() returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null then
    new.role := old.role;
    if not public.is_admin() then
      new.is_verified := old.is_verified;
      new.is_active := old.is_active;
    end if;
  end if;
  return new;
end $$;

-- Payout requests: requester, destination and amount are immutable after submission.
-- Admins may only change workflow status, explanatory note, transaction reference and timestamps.
create or replace function public.guard_payout_request_update()
returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if not public.is_admin() then
    raise exception 'Only an administrator can process payout requests';
  end if;
  if new.provider_id is distinct from old.provider_id
     or new.payout_method_id is distinct from old.payout_method_id
     or new.amount is distinct from old.amount
     or new.provider_note is distinct from old.provider_note
     or new.created_at is distinct from old.created_at then
    raise exception 'Payout request details cannot be changed after submission';
  end if;
  if new.status is distinct from old.status and not (
    (old.status = 'pending' and new.status in ('processing','paid','rejected')) or
    (old.status = 'processing' and new.status in ('paid','rejected'))
  ) then
    raise exception 'Invalid payout status transition';
  end if;
  if new.status = 'paid' and nullif(trim(new.payment_reference), '') is null then
    raise exception 'A transaction reference is required before marking a payout paid';
  end if;
  if new.status in ('paid','rejected') and new.processed_at is null then
    new.processed_at := now();
  end if;
  return new;
end $$;
drop trigger if exists guard_payout_request_update on public.provider_payout_requests;
create trigger guard_payout_request_update before update on public.provider_payout_requests
for each row execute function public.guard_payout_request_update();

-- Audit log is append-only for client roles; only the SECURITY DEFINER trigger writes rows.
comment on table public.admin_audit_log is 'Append-only administrator action log. Changed field names only; no old/new values or secrets.';
