-- One link for a whole group of speakers (2027-01-02). Whoever opens /live/#join=<key> types their name once
-- and becomes an approved speaker with a key of their own (stage_speakers), so each can still be switched off.
-- Run BEFORE the site code that uses it goes live. Additive; safe to run again.
create table if not exists public.stage_invite (
  id boolean primary key default true check (id), -- one row only
  key text not null default replace(gen_random_uuid()::text, '-', ''),
  active boolean not null default true
);
insert into public.stage_invite default values on conflict do nothing;
alter table public.stage_invite enable row level security;
drop policy if exists "live team manages the group link" on public.stage_invite;
create policy "live team manages the group link" on public.stage_invite for all to authenticated
  using (public.has_access('live')) with check (public.has_access('live'));
revoke all on public.stage_invite from anon;

alter table public.stage_speakers add column if not exists by_link boolean not null default false; -- added themselves
