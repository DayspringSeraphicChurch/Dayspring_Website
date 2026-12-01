-- Dayspring live chat — run once in Supabase → SQL Editor (free plan).
-- Members post without an account; the admin signs in to moderate.

create table if not exists public.chat_messages (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  room       text not null default 'live' check (char_length(room) <= 40),
  name       text not null check (char_length(name) between 1 and 40),
  body       text not null check (char_length(body) between 1 and 500),
  device     text check (char_length(device) <= 64),  -- random ID kept in the browser, for moderation
  hidden     boolean not null default false,
  from_admin boolean not null default false
);
create index if not exists chat_messages_room_time on public.chat_messages (room, created_at desc);

-- Who counts as an admin: add the user ID(s) from Authentication → Users.
create table if not exists public.chat_admins (user_id uuid primary key references auth.users (id) on delete cascade);

create or replace function public.is_chat_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.chat_admins where user_id = auth.uid());
$$;

alter table public.chat_messages enable row level security;
alter table public.chat_admins enable row level security;

-- Everyone sees visible messages; admins see everything.
drop policy if exists "read visible" on public.chat_messages;
create policy "read visible" on public.chat_messages for select
  using (hidden = false or public.is_chat_admin());

-- Anyone may post, but only as a normal (visible, non-admin) message.
drop policy if exists "anyone posts" on public.chat_messages;
create policy "anyone posts" on public.chat_messages for insert
  with check ((hidden = false and from_admin = false) or public.is_chat_admin());

-- Only admins can hide / unhide.
drop policy if exists "admin moderates" on public.chat_messages;
create policy "admin moderates" on public.chat_messages for update
  using (public.is_chat_admin()) with check (public.is_chat_admin());

drop policy if exists "admin reads admins" on public.chat_admins;
create policy "admin reads admins" on public.chat_admins for select using (user_id = auth.uid());

-- Slow-down: at most 1 message every 3 seconds from the same browser.
create or replace function public.chat_rate_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.device is not null and exists (
    select 1 from public.chat_messages
    where device = new.device and created_at > now() - interval '3 seconds'
  ) then
    raise exception 'Please wait a moment before sending again';
  end if;
  return new;
end $$;
drop trigger if exists chat_rate_limit on public.chat_messages;
create trigger chat_rate_limit before insert on public.chat_messages
  for each row execute function public.chat_rate_limit();

-- Send new / changed messages to open pages in real time.
alter publication supabase_realtime add table public.chat_messages;

-- Let the website reach these tables (row-level security above still decides who sees what).
grant select, insert, update on public.chat_messages to anon, authenticated;
grant select on public.chat_admins to authenticated;
grant all on public.chat_messages, public.chat_admins to service_role;
grant execute on function public.is_chat_admin() to anon, authenticated;
