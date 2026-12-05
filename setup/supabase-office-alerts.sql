-- Pastor's Office & Telegram alerts. Run AFTER supabase-admin-roles.sql. Safe to run again.

-- 1. Each team member can choose which Telegram alerts they get (first timers, prayer requests…).
alter table public.admin_staff add column if not exists alerts text[] not null default '{}';

-- 2. "Ask for money" is open to everyone on the team, whatever else they've been given.
create or replace function public.has_access(p_section text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_staff
                 where user_id = auth.uid() and active
                   and (role = 'owner' or p_section = 'requests' or p_section = any (sections)));
$$;
