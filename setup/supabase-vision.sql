-- Vision 2030: progress on each goal, milestones, and the nightly "I prayed" count.
-- Run AFTER supabase-admin-roles.sql (it uses has_access). Safe to run again.
-- Anyone can read these (they are shown on the public Vision 2030 page). Only owners and people with
-- the "Vision 2030" section can change them.

create table if not exists public.vision_goals (
  key        text primary key check (key in ('souls', 'churched', 'ministers', 'aged', 'students', 'branches', 'auditorium')),
  current    int not null default 0 check (current >= 0),
  note       text not null default '' check (char_length(note) <= 300),
  updated_at timestamptz not null default now(),
  updated_by text not null default ''
);
insert into public.vision_goals (key) values ('souls'), ('churched'), ('ministers'), ('aged'), ('students'), ('branches'), ('auditorium')
on conflict do nothing;

create table if not exists public.vision_milestones (
  id         bigint generated always as identity primary key,
  day        date not null default (now() at time zone 'Africa/Lagos')::date,
  goal       text check (goal is null or goal in ('souls', 'churched', 'ministers', 'aged', 'students', 'branches', 'auditorium')),
  title      text not null check (char_length(title) between 2 and 160),
  body       text not null default '' check (char_length(body) <= 1500),
  published  boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.vision_prayed (
  day   date primary key,
  count int not null default 0
);

alter table public.vision_goals      enable row level security;
alter table public.vision_milestones enable row level security;
alter table public.vision_prayed     enable row level security;

drop policy if exists "anyone reads goals" on public.vision_goals;
create policy "anyone reads goals" on public.vision_goals for select using (true);
drop policy if exists "vision team updates goals" on public.vision_goals;
create policy "vision team updates goals" on public.vision_goals for update using (public.has_access('vision')) with check (public.has_access('vision'));

drop policy if exists "anyone reads published milestones" on public.vision_milestones;
create policy "anyone reads published milestones" on public.vision_milestones for select using (published or public.has_access('vision'));
drop policy if exists "vision team manages milestones" on public.vision_milestones;
create policy "vision team manages milestones" on public.vision_milestones for all using (public.has_access('vision')) with check (public.has_access('vision'));

drop policy if exists "anyone reads prayer count" on public.vision_prayed;
create policy "anyone reads prayer count" on public.vision_prayed for select using (true);

grant select on public.vision_goals, public.vision_milestones, public.vision_prayed to anon, authenticated;
grant update on public.vision_goals to authenticated;
grant insert, update, delete on public.vision_milestones to authenticated;

-- Who last updated a goal.
create or replace function public.vision_stamp() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce((select coalesce(nullif(name, ''), email) from admin_staff where user_id = auth.uid()), '');
  return new;
end $$;
drop trigger if exists vision_stamp on public.vision_goals;
create trigger vision_stamp before update on public.vision_goals for each row execute function public.vision_stamp();

-- "I prayed tonight": adds one to today's count (Lagos date). The page lets each phone count once a day.
create or replace function public.vision_pray() returns int
language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Africa/Lagos')::date; n int;
begin
  insert into vision_prayed (day, count) values (d, 1)
  on conflict (day) do update set count = vision_prayed.count + 1
  returning count into n;
  return n;
end $$;
grant execute on function public.vision_pray() to anon, authenticated;
