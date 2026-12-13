-- Vision 2030 · souls won (replaces the "GOING (Evangelism) Report" Google Form).
-- Members report each evangelism outing on /vision-2030/report/; every convert becomes a row here
-- and, if they agreed to follow-up, a "new convert" in Admin → Follow-up. A convert counts as
-- CHURCHED once the follow-up team marks them "Came back" or "Member".
-- Run AFTER supabase-admin-roles.sql and supabase-vision.sql. Safe to run again.

-- 1. Monthly targets, e.g. December — "Month of Remembrance" — 210 souls, 21 churched.
create table if not exists public.vision_months (
  month           date primary key check (extract(day from month) = 1),  -- first day of the month
  title           text not null default '' check (char_length(title) <= 80),
  souls_target    int  not null default 0 check (souls_target >= 0),
  churched_target int  not null default 0 check (churched_target >= 0),
  message         text not null default '' check (char_length(message) <= 600),
  updated_at      timestamptz not null default now()
);
alter table public.vision_months enable row level security;
drop policy if exists "anyone reads month targets" on public.vision_months;
create policy "anyone reads month targets" on public.vision_months for select using (true);
drop policy if exists "vision team sets month targets" on public.vision_months;
create policy "vision team sets month targets" on public.vision_months for all using (public.has_access('vision')) with check (public.has_access('vision'));
grant select on public.vision_months to anon, authenticated;
grant insert, update, delete on public.vision_months to authenticated;

-- 2. One row per soul won. Saved by the website (server) — never readable by the public.
create table if not exists public.vision_souls (
  id             bigint generated always as identity primary key,
  created_at     timestamptz not null default now(),
  report_id      uuid not null,                                   -- souls reported together share it
  outing_date    date not null,
  reporter_name  text not null check (char_length(reporter_name) between 2 and 80),
  reporter_phone text not null default '',
  branch         text not null default 'laibuga' check (branch in ('laibuga', 'oke-aro')),
  location       text not null default '' check (char_length(location) <= 120),
  mode           text not null default 'alone' check (mode in ('alone', 'partner', 'team')),
  convert_name   text not null default '' check (char_length(convert_name) <= 80),
  convert_phone  text not null default '',
  gender         text not null default '' check (gender in ('', 'male', 'female')),
  age_group      text not null default '' check (age_group in ('', 'teenager', 'young_adult', 'adult')),
  follow_up      boolean not null default false,
  will_attend    boolean not null default false,
  service        text not null default '' check (char_length(service) <= 60),
  followup_id    bigint references public.followup_people (id) on delete set null
);
create index if not exists vision_souls_date on public.vision_souls (outing_date desc);
alter table public.vision_souls enable row level security;
drop policy if exists "vision and follow-up teams read souls" on public.vision_souls;
create policy "vision and follow-up teams read souls" on public.vision_souls for select
  using (public.has_access('vision') or public.has_access('followup'));
drop policy if exists "vision team corrects souls" on public.vision_souls;
create policy "vision team corrects souls" on public.vision_souls for update using (public.has_access('vision')) with check (public.has_access('vision'));
drop policy if exists "vision team deletes souls" on public.vision_souls;
create policy "vision team deletes souls" on public.vision_souls for delete using (public.has_access('vision'));
grant select, update, delete on public.vision_souls to authenticated;
grant all on public.vision_souls to service_role;

-- 3. Numbers only, for the public page: this month and all-time.
create or replace function public.vision_soul_stats(p_month date default null)
returns json language sql stable security definer set search_path = public as $$
  with m as (select date_trunc('month', coalesce(p_month, (now() at time zone 'Africa/Lagos')::date))::date as d),
  s as (
    select v.outing_date, coalesce(f.status in ('returned', 'member'), false) as churched
    from vision_souls v left join followup_people f on f.id = v.followup_id
  )
  select json_build_object(
    'month',          (select d from m),
    'month_souls',    (select count(*) from s, m where s.outing_date >= m.d and s.outing_date < (m.d + interval '1 month')),
    'month_churched', (select count(*) from s, m where s.churched and s.outing_date >= m.d and s.outing_date < (m.d + interval '1 month')),
    'total_souls',    (select count(*) from s),
    'total_churched', (select count(*) from s where s.churched)
  );
$$;
grant execute on function public.vision_soul_stats(date) to anon, authenticated;

-- 4. Convert details are never readable by the public (row rules already block it; this removes the permission too).
revoke all on public.vision_souls from anon;
