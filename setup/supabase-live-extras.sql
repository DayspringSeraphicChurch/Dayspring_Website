-- Live page extras: "I'm praying" count and daily prayer points. Safe to run again.

-- 1. "I'm praying" taps: one per device per live session.
create table if not exists public.live_prayers (
  session    text not null,              -- e.g. 2026-12-07-am
  device     text not null,
  created_at timestamptz not null default now(),
  primary key (session, device)
);
alter table public.live_prayers enable row level security;   -- no direct access; use the functions below

create or replace function public.pray(p_session text, p_device text)
returns integer language plpgsql security definer set search_path = public as $$
begin
  if length(p_session) between 8 and 40 and length(p_device) between 8 and 80 then
    insert into live_prayers (session, device) values (p_session, p_device) on conflict do nothing;
  end if;
  return (select count(*) from live_prayers where session = p_session);
end $$;

create or replace function public.prayer_count(p_session text)
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from live_prayers where session = p_session;
$$;

grant execute on function public.pray(text, text), public.prayer_count(text) to anon, authenticated;
grant all on public.live_prayers to service_role;

-- 2. Prayer points for Travailing Prayer (one row per day).
create table if not exists public.prayer_points (
  day        date primary key,
  theme      text,
  scripture  text,
  points     text[] not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.prayer_points enable row level security;
drop policy if exists "read prayer points" on public.prayer_points;
create policy "read prayer points" on public.prayer_points for select using (true);
drop policy if exists "admin writes prayer points" on public.prayer_points;
create policy "admin writes prayer points" on public.prayer_points for all using (public.is_chat_admin()) with check (public.is_chat_admin());
grant select on public.prayer_points to anon, authenticated;
grant insert, update, delete on public.prayer_points to authenticated;
grant all on public.prayer_points to service_role;
