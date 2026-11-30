-- =====================================================================
-- Boafoɔ patch 06: public home page, social/email-link sign-in, first-login role choice
-- Run once in Supabase SQL Editor, after the earlier patches.
-- =====================================================================

-- Visitors who are not logged in can see the service categories on the home page.
grant select on public.categories to anon;

-- Has the user chosen Customer/Handyman yet? (Google / email-link users choose after first login.)
alter table public.profiles add column role_set boolean not null default false;
update public.profiles set role_set = true;   -- everyone who already exists keeps their role

-- New accounts: use name from signup or from Google; role is "set" only if the signup form chose one.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, role, role_set, full_name, phone)
  values (
    new.id,
    case when new.raw_user_meta_data->>'role' = 'handyman' then 'handyman'::user_role else 'customer'::user_role end,
    (new.raw_user_meta_data->>'role') in ('customer', 'handyman'),
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''),
    nullif(new.raw_user_meta_data->>'phone', '')
  );
  return new;
end $$;

-- Allow the one-time role choice (and nothing else) to bypass the "can't change your role" guard.
create or replace function public.protect_profile_fields() returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if coalesce(current_setting('app.onboarding', true), '') <> '1' then
      new.role := old.role;
      new.role_set := old.role_set;
    end if;
    new.is_verified := old.is_verified;
    new.is_active   := old.is_active;
    new.phone_verified := case when new.phone is distinct from old.phone then false else old.phone_verified end;
  end if;
  return new;
end $$;

-- The one-time "How will you use Boafoɔ?" step. Works only while role_set is still false.
create function public.complete_onboarding(p_role text, p_name text, p_phone text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_role not in ('customer', 'handyman') then raise exception 'Invalid role'; end if;
  perform set_config('app.onboarding', '1', true);
  update public.profiles
     set role = p_role::user_role,
         role_set = true,
         full_name = coalesce(nullif(trim(p_name), ''), full_name),
         phone = nullif(regexp_replace(p_phone, '[\s-]', '', 'g'), '')
   where id = auth.uid() and role_set = false;
end $$;
grant execute on function public.complete_onboarding(text, text, text) to authenticated;
