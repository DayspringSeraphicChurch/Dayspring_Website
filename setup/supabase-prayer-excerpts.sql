-- Travailing Prayer excerpts posted in the Telegram group, picked up by the bot. Safe to run again.
create table if not exists public.prayer_excerpts (
  id            bigint generated always as identity primary key,
  day           date not null,
  body          text not null,
  photo_file_id text,
  tg_chat       bigint not null,
  tg_msg        bigint not null,
  posted_at     timestamptz not null default now(),
  hidden        boolean not null default false,
  unique (tg_chat, tg_msg)
);
create index if not exists prayer_excerpts_day on public.prayer_excerpts (day desc);
alter table public.prayer_excerpts enable row level security;
drop policy if exists "read prayer excerpts" on public.prayer_excerpts;
create policy "read prayer excerpts" on public.prayer_excerpts for select using (hidden = false or public.is_chat_admin());
drop policy if exists "admin edits prayer excerpts" on public.prayer_excerpts;
create policy "admin edits prayer excerpts" on public.prayer_excerpts for update using (public.is_chat_admin()) with check (public.is_chat_admin());
drop policy if exists "admin deletes prayer excerpts" on public.prayer_excerpts;
create policy "admin deletes prayer excerpts" on public.prayer_excerpts for delete using (public.is_chat_admin());
grant select on public.prayer_excerpts to anon, authenticated;
grant update, delete on public.prayer_excerpts to authenticated;
grant all on public.prayer_excerpts to service_role;
