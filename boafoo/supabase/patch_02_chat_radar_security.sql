-- =====================================================================
-- Boafoɔ patch 02: tighter booking/offer rules (chat + price radar support)
-- Run once in Supabase SQL Editor, AFTER schema.sql.
-- =====================================================================

-- Is this booking still open for price negotiation?
create function public.booking_negotiable(bid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.bookings where id = bid and status in ('requested','accepted'));
$$;

-- ---------- Bookings: only allowed status changes, no tampering with key fields ----------
create function public.enforce_booking_update() returns trigger
language plpgsql set search_path = public as $$
begin
  -- nested trigger (offer accepted -> agreed_price), SQL editor, and admins are allowed
  if pg_trigger_depth() > 1 or auth.uid() is null or public.is_admin() then return new; end if;

  if new.customer_id <> old.customer_id or new.provider_id <> old.provider_id
     or new.category_id is distinct from old.category_id
     or new.agreed_price is distinct from old.agreed_price
     or new.description <> old.description then
    raise exception 'Those booking fields cannot be changed';
  end if;

  if new.status is distinct from old.status then
    if auth.uid() = old.provider_id and (
         (old.status = 'requested'   and new.status in ('accepted','declined')) or
         (old.status = 'accepted'    and new.status = 'in_progress') or
         (old.status = 'in_progress' and new.status = 'completed')) then
      return new;
    elsif auth.uid() = old.customer_id and old.status in ('requested','accepted') and new.status = 'cancelled' then
      return new;
    else
      raise exception 'Invalid status change';
    end if;
  end if;
  return new;
end $$;
create trigger bookings_enforce before update on public.bookings
  for each row execute function public.enforce_booking_update();

-- ---------- Price offers: only while negotiable; only the other party can accept/reject ----------
drop policy "offers create" on public.price_offers;
create policy "offers create" on public.price_offers for insert to authenticated
  with check (offered_by = auth.uid()
              and public.is_booking_participant(booking_id)
              and public.booking_negotiable(booking_id));

create function public.enforce_offer_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is null or public.is_admin() then return new; end if;
  if new.booking_id <> old.booking_id or new.offered_by <> old.offered_by or new.amount <> old.amount then
    raise exception 'Offers cannot be edited';
  end if;
  if old.status <> 'pending' then raise exception 'This offer is already closed'; end if;
  if new.status in ('accepted','rejected') and auth.uid() = old.offered_by then
    raise exception 'You cannot respond to your own offer';
  end if;
  if new.status = 'accepted' and not public.booking_negotiable(new.booking_id) then
    raise exception 'This booking is no longer open for negotiation';
  end if;
  return new;
end $$;
create trigger offers_enforce before update on public.price_offers
  for each row execute function public.enforce_offer_update();
