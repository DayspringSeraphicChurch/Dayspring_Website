-- Follow-up journeys (Phase 1): who looks after each person, the planned steps (tasks), helpers
-- without an admin login (Telegram only), and the follow-up settings. Additive; safe to run again.
-- Run after supabase-admin-roles.sql and supabase-sheets-sync.sql.

-- 1. People: consent, journey, and who looks after them.
alter table public.followup_people add column if not exists consent_wa boolean not null default false;  -- "May we contact you on WhatsApp?"
alter table public.followup_people add column if not exists journey    text not null default '';          -- first_timer | visitor | new_convert | outreach
alter table public.followup_people add column if not exists staff_ids  uuid[] not null default '{}';     -- team members (admin logins) looking after them
alter table public.followup_people add column if not exists helper_ids bigint[] not null default '{}';   -- helpers (Telegram only)
alter table public.followup_people add column if not exists last_contact timestamptz;
alter table public.followup_people add column if not exists visits    int not null default 1;            -- times they've come (the "I've been here before" check-in adds one)
alter table public.followup_people drop constraint if exists followup_people_kind_check;
alter table public.followup_people add constraint followup_people_kind_check check (kind in ('first_timer', 'new_convert', 'returning', 'outreach', 'visitor', 'other'));

-- 2. Helpers: people who follow up but have no admin login. They get their tasks on Telegram.
create table if not exists public.followup_helpers (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  name        text not null check (char_length(name) between 1 and 120),
  phone       text not null default '' check (char_length(phone) <= 30),
  telegram_id text not null default '' check (char_length(telegram_id) <= 20),
  active      boolean not null default true
);
alter table public.followup_helpers enable row level security;

-- 3. Tasks: each planned step of a person's journey (a call or a message), with who did it and the outcome.
create table if not exists public.followup_tasks (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  person_id   bigint not null references public.followup_people (id) on delete cascade,
  step        text not null check (char_length(step) <= 40),     -- e.g. "d1-call", "d1-call-retry1"
  kind        text not null default 'call' check (kind in ('call', 'message')),
  title       text not null default '' check (char_length(title) <= 200),
  template    text not null default '' check (char_length(template) <= 40),
  due         date not null,
  status      text not null default 'open' check (status in ('open', 'done', 'skipped')),
  outcome     text not null default '' check (char_length(outcome) <= 40),
  done_at     timestamptz,
  done_by     text not null default '' check (char_length(done_by) <= 120),
  nudged      date,                                               -- last day it was sent in a digest
  unique (person_id, step)
);
create index if not exists followup_tasks_open on public.followup_tasks (status, due);
alter table public.followup_tasks enable row level security;

-- 4. Settings: the follow-up heads, who new converts go to, message wording, and the daily-run marker.
create table if not exists public.followup_config (
  id         int primary key default 1 check (id = 1),
  heads      uuid[] not null default '{}',
  converts   uuid[] not null default '{}',
  templates  jsonb not null default '{}',
  last_run   date,
  last_report date
);
insert into public.followup_config (id) values (1) on conflict do nothing;
alter table public.followup_config enable row level security;

-- 5. Access: the Follow-up section (same as the people list). The website's server uses the service key.
drop policy if exists "followup helpers" on public.followup_helpers;
create policy "followup helpers" on public.followup_helpers for all using (public.has_access('followup')) with check (public.has_access('followup'));
drop policy if exists "followup tasks" on public.followup_tasks;
create policy "followup tasks" on public.followup_tasks for all
  using (public.has_access('followup') and exists (select 1 from public.followup_people p where p.id = person_id and public.can_branch(p.branch)))
  with check (public.has_access('followup') and exists (select 1 from public.followup_people p where p.id = person_id and public.can_branch(p.branch)));
drop policy if exists "followup config read" on public.followup_config;
create policy "followup config read" on public.followup_config for select using (public.has_access('followup'));
drop policy if exists "followup config write" on public.followup_config;
create policy "followup config write" on public.followup_config for update using (public.has_access('followup')) with check (public.has_access('followup'));
grant select, insert, update, delete on public.followup_helpers, public.followup_tasks to authenticated;
grant select, update on public.followup_config to authenticated;
grant all on public.followup_helpers, public.followup_tasks, public.followup_config to service_role;
revoke all on public.followup_helpers, public.followup_tasks, public.followup_config from anon;
