-- Weekly announcements: the media team pastes the text, the AI sorts it into sections, and the
-- published bulletin shows on the Announcements page until its "show until" date.
-- Run AFTER supabase-admin-roles.sql (it uses has_access). Safe to run again.

create table if not exists public.church_announcements (
  id          bigint generated always as identity primary key,
  title       text not null check (char_length(title) between 2 and 160),
  for_date    date not null default (now() at time zone 'Africa/Lagos')::date,
  show_until  date not null default ((now() at time zone 'Africa/Lagos')::date + 7),
  raw         text not null default '' check (char_length(raw) <= 60000),
  sections    jsonb not null default '[]'::jsonb,
  published   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  updated_by  text not null default ''
);
create index if not exists church_announcements_live on public.church_announcements (published, show_until desc);

alter table public.church_announcements enable row level security;

drop policy if exists "anyone reads published announcements" on public.church_announcements;
create policy "anyone reads published announcements" on public.church_announcements
  for select using (published or public.has_access('announcements'));
drop policy if exists "media manages announcements" on public.church_announcements;
create policy "media manages announcements" on public.church_announcements
  for all using (public.has_access('announcements')) with check (public.has_access('announcements'));

grant select on public.church_announcements to anon, authenticated;
grant insert, update, delete on public.church_announcements to authenticated;

create or replace function public.announcements_stamp() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce((select coalesce(nullif(name, ''), email) from admin_staff where user_id = auth.uid()), '');
  return new;
end $$;
drop trigger if exists announcements_stamp on public.church_announcements;
create trigger announcements_stamp before insert or update on public.church_announcements
  for each row execute function public.announcements_stamp();
