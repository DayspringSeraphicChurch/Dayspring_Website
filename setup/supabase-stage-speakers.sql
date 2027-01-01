-- Approved speakers (2027-01-01): people who come on stage without waiting to be let in, each with their own
-- link (/speak/#k=<key>). Run BEFORE the site code that uses it goes live. Additive; safe to run again.
create table if not exists public.stage_speakers (
  id bigint generated always as identity primary key,
  name text not null check (char_length(btrim(name)) between 2 and 40), -- Seraphmedia's own limit
  key text not null unique default replace(gen_random_uuid()::text, '-', ''),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  last_at timestamptz                                                   -- last let in
);
alter table public.stage_speakers enable row level security;
drop policy if exists "live team manages speakers" on public.stage_speakers;
create policy "live team manages speakers" on public.stage_speakers for all to authenticated
  using (public.has_access('live')) with check (public.has_access('live'));
revoke all on public.stage_speakers from anon;
