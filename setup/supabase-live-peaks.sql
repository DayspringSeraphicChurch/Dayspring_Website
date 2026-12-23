-- Online attendance, recorded automatically: during each live stream the website notes how many
-- people are listening on Seraphmedia and watching on the website's live page, and keeps the peak.
-- Attendance → Record a service fills "Online" from it. Additive; safe to run again.

-- Live-page visitors say "I'm here" once a minute (a random device id only, nothing personal).
create table if not exists public.live_pings (
  device  text primary key check (char_length(device) between 8 and 64),
  seen_at timestamptz not null default now()
);
alter table public.live_pings enable row level security;
revoke all on public.live_pings from anon, authenticated;

create or replace function public.live_ping(p_device text) returns void
language sql security definer set search_path = public as $$
  insert into public.live_pings (device, seen_at) values (left(p_device, 64), now())
  on conflict (device) do update set seen_at = now();
  delete from public.live_pings where seen_at < now() - interval '1 day';
$$;
revoke all on function public.live_ping(text) from public;
grant execute on function public.live_ping(text) to anon, authenticated;

-- One row per stream: the highest numbers seen while it was live.
create table if not exists public.live_peaks (
  started_at  timestamptz primary key,
  day         date not null,
  last_seen   timestamptz not null default now(),
  seraph_peak int not null default 0,
  web_peak    int not null default 0,
  total_peak  int not null default 0,
  peak_at     timestamptz
);
create index if not exists live_peaks_day on public.live_peaks (day desc);
alter table public.live_peaks enable row level security;
drop policy if exists "attendance reads peaks" on public.live_peaks;
create policy "attendance reads peaks" on public.live_peaks for select using (public.has_access('attendance') or public.has_access('live'));
grant select on public.live_peaks to authenticated;

-- The title given to the broadcast on Seraphmedia, so its replay keeps the same title.
alter table public.live_peaks add column if not exists title text;

-- Each stream's peak is filed into Attendance once (fileOnlineAttendance in src/lib/livepeak.ts).
alter table public.live_peaks add column if not exists filed boolean not null default false;
alter table public.live_peaks add column if not exists attendance_id bigint;
