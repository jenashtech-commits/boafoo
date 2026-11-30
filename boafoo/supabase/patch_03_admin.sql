-- =====================================================================
-- Boafoɔ patch 03: suspended accounts can't book, chat, or make offers.
-- Run once in Supabase SQL Editor, AFTER schema.sql and patch_02.
-- =====================================================================
create function public.is_active_user() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_active from public.profiles where id = auth.uid()), false);
$$;

drop policy "bookings create" on public.bookings;
create policy "bookings create" on public.bookings for insert to authenticated
  with check (customer_id = auth.uid() and public.is_active_user());

drop policy "messages send" on public.messages;
create policy "messages send" on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_booking_participant(booking_id) and public.is_active_user());

drop policy "offers create" on public.price_offers;
create policy "offers create" on public.price_offers for insert to authenticated
  with check (offered_by = auth.uid() and public.is_booking_participant(booking_id)
              and public.booking_negotiable(booking_id) and public.is_active_user());
