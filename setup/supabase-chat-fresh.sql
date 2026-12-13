-- Live chat starts fresh each stream (2026-12-13). Viewers see messages from 1 hour before the
-- current stream began; 30 minutes after a stream ends the room is clear. Admins see everything.
create table if not exists public.live_seen (id text primary key, seen_at timestamptz not null default now());
alter table public.live_seen enable row level security;
revoke all on public.live_seen from anon, authenticated;
alter table public.live_seen add column if not exists started_at timestamptz;

create or replace function public.chat_cutoff() returns timestamptz
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select case when seen_at < now() - interval '30 minutes' then seen_at + interval '30 minutes'
                 else coalesce(started_at, seen_at) - interval '60 minutes' end
       from public.live_seen where id = 'stream'),
    now() - interval '6 hours')
$$;
grant execute on function public.chat_cutoff() to anon, authenticated;

drop policy if exists "read visible" on public.chat_messages;
create policy "read visible" on public.chat_messages for select
  using (has_access('live') or (hidden = false and created_at >= public.chat_cutoff()));
