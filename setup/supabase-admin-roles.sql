-- ════════════════════════════════════════════════════════════════════════════
-- Dayspring admin: team accounts, access by section, Treasury, Attendance and
-- Follow-up. Run once in Supabase → SQL Editor. Safe to run again.
-- ════════════════════════════════════════════════════════════════════════════

-- ── 1. The team ─────────────────────────────────────────────────────────────
-- role 'owner' = full access to everything, and can add/remove team members.
-- role 'staff' = only the sections ticked for them (and only the branches ticked;
--               no branches ticked = all branches).
create table if not exists public.admin_staff (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  email      text not null,
  name       text not null default '',
  role       text not null default 'staff' check (role in ('owner', 'staff')),
  sections   text[] not null default '{}',
  branches   text[] not null default '{}',
  unit       text not null default '',          -- e.g. "Treasury", "Protocol", "Media"
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid,
  last_seen  timestamptz
);
alter table public.admin_staff enable row level security;

-- Everyone who was already an admin becomes an owner (full access), as before.
insert into public.admin_staff (user_id, email, name, role)
select c.user_id, u.email, coalesce(u.raw_user_meta_data->>'name', ''), 'owner'
from public.chat_admins c join auth.users u on u.id = c.user_id
on conflict (user_id) do nothing;

-- The church account becomes an owner too, if it already exists.
-- (If it doesn't exist yet, add it from Admin → Team & access, choosing "Full access".)
insert into public.admin_staff (user_id, email, name, role, unit)
select id, email, 'Dayspring Seraphic Church', 'owner', 'Church office'
from auth.users where lower(email) = 'dayspringingseraphs@gmail.com'
on conflict (user_id) do update set role = 'owner', active = true;

-- Full access?
create or replace function public.is_chat_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_staff where user_id = auth.uid() and active and role = 'owner');
$$;

-- Access to one section (owners always yes).
create or replace function public.has_access(p_section text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_staff
                 where user_id = auth.uid() and active and (role = 'owner' or p_section = any (sections)));
$$;

-- May this person record data for this branch?
create or replace function public.can_branch(p_branch text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_staff
                 where user_id = auth.uid() and active
                   and (role = 'owner' or cardinality(branches) = 0 or p_branch = any (branches)));
$$;

-- What can I see? Used by the admin pages to show only the right tools.
create or replace function public.my_access() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.admin_staff;
begin
  select * into r from public.admin_staff where user_id = auth.uid() and active;
  if not found then return null; end if;
  update public.admin_staff set last_seen = now() where user_id = auth.uid();
  return jsonb_build_object('name', r.name, 'email', r.email, 'role', r.role, 'owner', r.role = 'owner',
                            'sections', to_jsonb(r.sections), 'branches', to_jsonb(r.branches), 'unit', r.unit);
end $$;

drop policy if exists "team reads team" on public.admin_staff;
create policy "team reads team" on public.admin_staff for select using (user_id = auth.uid() or public.is_chat_admin());
drop policy if exists "owners manage team" on public.admin_staff;
create policy "owners manage team" on public.admin_staff for update using (public.is_chat_admin()) with check (public.is_chat_admin());
-- New members are added by the website's server (it creates their sign-in too), not directly.

grant select, update on public.admin_staff to authenticated;
grant all on public.admin_staff to service_role;
grant execute on function public.is_chat_admin(), public.has_access(text), public.can_branch(text) to anon, authenticated;
grant execute on function public.my_access() to authenticated;

-- Never leave the church without an owner.
create or replace function public.keep_an_owner() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.admin_staff where active and role = 'owner') then
    raise exception 'At least one person must keep full access.';
  end if;
  return null;
end $$;
drop trigger if exists keep_an_owner on public.admin_staff;
create constraint trigger keep_an_owner after update or delete on public.admin_staff
  deferrable initially deferred for each row execute function public.keep_an_owner();

-- ── 2. Treasury ─────────────────────────────────────────────────────────────
create table if not exists public.fin_entries (
  id           bigint generated always as identity primary key,
  day          date not null,
  branch       text not null check (branch in ('laibuga', 'oke-aro')),
  service      text not null,                     -- sunday | tuesday | thursday | special | other
  service_name text not null default '',          -- name of a special service / programme
  category     text not null,                     -- tithe | offering | thanksgiving | seed | building | pledge | welfare | special | other
  amount       numeric(14, 2) not null check (amount >= 0 and amount < 1000000000),
  method       text not null default 'cash' check (method in ('cash', 'transfer', 'pos', 'other')),
  note         text not null default '' check (char_length(note) <= 500),
  entered_by   uuid default auth.uid(),
  entered_name text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists fin_entries_day on public.fin_entries (day desc);
alter table public.fin_entries enable row level security;

-- Who changed what — kept forever, readable by owners only.
create table if not exists public.fin_audit (
  id        bigint generated always as identity primary key,
  at        timestamptz not null default now(),
  by_user   uuid,
  by_email  text,
  action    text not null,
  entry_id  bigint,
  before    jsonb,
  after     jsonb
);
alter table public.fin_audit enable row level security;

create or replace function public.fin_log() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then new.updated_at := now(); end if;
  insert into public.fin_audit (by_user, by_email, action, entry_id, before, after)
  values (auth.uid(), (select email from auth.users where id = auth.uid()), lower(tg_op),
          coalesce(new.id, old.id),
          case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;
drop trigger if exists fin_log on public.fin_entries;
create trigger fin_log before insert or update or delete on public.fin_entries for each row execute function public.fin_log();

-- Treasury team: see and add entries for their branch(es); fix or remove their entries
-- within 7 days. Owners can change anything, any time.
drop policy if exists "treasury reads" on public.fin_entries;
create policy "treasury reads" on public.fin_entries for select using (public.has_access('treasury') and public.can_branch(branch));
drop policy if exists "treasury adds" on public.fin_entries;
create policy "treasury adds" on public.fin_entries for insert with check (public.has_access('treasury') and public.can_branch(branch));
drop policy if exists "treasury fixes" on public.fin_entries;
create policy "treasury fixes" on public.fin_entries for update
  using (public.has_access('treasury') and public.can_branch(branch) and (public.is_chat_admin() or created_at > now() - interval '7 days'))
  with check (public.has_access('treasury') and public.can_branch(branch));
drop policy if exists "treasury removes" on public.fin_entries;
create policy "treasury removes" on public.fin_entries for delete
  using (public.has_access('treasury') and public.can_branch(branch) and (public.is_chat_admin() or created_at > now() - interval '7 days'));
drop policy if exists "owners read audit" on public.fin_audit;
create policy "owners read audit" on public.fin_audit for select using (public.is_chat_admin());

grant select, insert, update, delete on public.fin_entries to authenticated;
grant select on public.fin_audit to authenticated;
grant all on public.fin_entries, public.fin_audit to service_role;

-- ── 3. Attendance (Protocol) ────────────────────────────────────────────────
create table if not exists public.attendance (
  id           bigint generated always as identity primary key,
  day          date not null,
  branch       text not null check (branch in ('laibuga', 'oke-aro')),
  service      text not null,
  service_name text not null default '',
  congregants  int not null default 0 check (congregants between 0 and 100000),   -- regular worshippers (adults)
  first_timers int not null default 0 check (first_timers between 0 and 100000),
  children     int not null default 0 check (children between 0 and 100000),
  online       int not null default 0 check (online between 0 and 1000000),       -- watching / listening online (optional)
  note         text not null default '' check (char_length(note) <= 500),
  entered_by   uuid default auth.uid(),
  entered_name text not null default '',
  created_at   timestamptz not null default now(),
  unique (day, branch, service, service_name)
);
create index if not exists attendance_day on public.attendance (day desc);
alter table public.attendance enable row level security;
drop policy if exists "protocol reads" on public.attendance;
create policy "protocol reads" on public.attendance for select using (public.has_access('attendance') and public.can_branch(branch));
drop policy if exists "protocol writes" on public.attendance;
create policy "protocol writes" on public.attendance for all
  using (public.has_access('attendance') and public.can_branch(branch))
  with check (public.has_access('attendance') and public.can_branch(branch));
grant select, insert, update, delete on public.attendance to authenticated;
grant all on public.attendance to service_role;

-- ── 4. Follow-up (first timers & new converts) ──────────────────────────────
create table if not exists public.followup_people (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),
  first_visit  date not null default current_date,
  branch       text not null check (branch in ('laibuga', 'oke-aro')),
  service      text not null default 'sunday',
  name         text not null check (char_length(name) between 1 and 120),
  phone        text not null default '',
  email        text not null default '',
  area         text not null default '',            -- where they live
  gender       text not null default '',
  age_group    text not null default '',
  invited_by   text not null default '',
  kind         text not null default 'first_timer' check (kind in ('first_timer', 'new_convert', 'returning', 'other')),
  wants        text[] not null default '{}',          -- e.g. {'membership','foundational','counselling','prayer'}
  note         text not null default '' check (char_length(note) <= 2000),
  status       text not null default 'new' check (status in ('new', 'contacted', 'visited', 'returned', 'member', 'unreachable', 'not_interested')),
  assigned_to  text not null default '',
  next_contact date,
  entered_by   uuid default auth.uid(),
  entered_name text not null default ''
);
create index if not exists followup_people_visit on public.followup_people (first_visit desc);
alter table public.followup_people enable row level security;

create table if not exists public.followup_notes (
  id        bigint generated always as identity primary key,
  person_id bigint not null references public.followup_people (id) on delete cascade,
  at        timestamptz not null default now(),
  kind      text not null default 'call' check (kind in ('call', 'whatsapp', 'sms', 'visit', 'note')),
  body      text not null default '' check (char_length(body) <= 2000),
  by_name   text not null default '',
  by_user   uuid default auth.uid()
);
alter table public.followup_notes enable row level security;

drop policy if exists "followup team" on public.followup_people;
create policy "followup team" on public.followup_people for all
  using (public.has_access('followup') and public.can_branch(branch))
  with check (public.has_access('followup') and public.can_branch(branch));
drop policy if exists "followup notes" on public.followup_notes;
create policy "followup notes" on public.followup_notes for all
  using (public.has_access('followup') and exists (select 1 from public.followup_people p where p.id = person_id and public.can_branch(p.branch)))
  with check (public.has_access('followup') and exists (select 1 from public.followup_people p where p.id = person_id and public.can_branch(p.branch)));
grant select, insert, update, delete on public.followup_people, public.followup_notes to authenticated;
grant all on public.followup_people, public.followup_notes to service_role;

-- ── 5. Existing tools now follow the same sections ──────────────────────────
-- live: chat, prayer points, excerpts · sermons: audio + discussion guides ·
-- pastors_desk: letters · testimonies · learning: e-learning

drop policy if exists "read visible" on public.chat_messages;
create policy "read visible" on public.chat_messages for select
  using (hidden = false or public.has_access('live'));

drop policy if exists "anyone posts" on public.chat_messages;
create policy "anyone posts" on public.chat_messages for insert
  with check ((hidden = false and from_admin = false) or public.has_access('live'));

drop policy if exists "admin moderates" on public.chat_messages;
create policy "admin moderates" on public.chat_messages for update
  using (public.has_access('live')) with check (public.has_access('live'));

drop policy if exists "read visible audio" on public.audio_messages;
create policy "read visible audio" on public.audio_messages for select using (hidden = false or public.has_access('sermons'));

drop policy if exists "admin edits audio" on public.audio_messages;
create policy "admin edits audio" on public.audio_messages for update using (public.has_access('sermons')) with check (public.has_access('sermons'));

drop policy if exists "read published meta" on public.sermon_meta;
create policy "read published meta" on public.sermon_meta for select using (status = 'published' or public.has_access('sermons'));

drop policy if exists "admin writes meta" on public.sermon_meta;
create policy "admin writes meta" on public.sermon_meta for all using (public.has_access('sermons')) with check (public.has_access('sermons'));

drop policy if exists "read published letters" on public.letters;
create policy "read published letters" on public.letters for select using (status = 'published' or public.has_access('pastors_desk'));

drop policy if exists "admin writes letters" on public.letters;
create policy "admin writes letters" on public.letters for all using (public.has_access('pastors_desk')) with check (public.has_access('pastors_desk'));

drop policy if exists "admin manages testimonies" on public.testimonies;
create policy "admin manages testimonies" on public.testimonies for all using (public.has_access('testimonies')) with check (public.has_access('testimonies'));

drop policy if exists "admin writes prayer points" on public.prayer_points;
create policy "admin writes prayer points" on public.prayer_points for all using (public.has_access('live')) with check (public.has_access('live'));

drop policy if exists "read prayer excerpts" on public.prayer_excerpts;
create policy "read prayer excerpts" on public.prayer_excerpts for select using (hidden = false or public.has_access('live'));

drop policy if exists "admin edits prayer excerpts" on public.prayer_excerpts;
create policy "admin edits prayer excerpts" on public.prayer_excerpts for update using (public.has_access('live')) with check (public.has_access('live'));

drop policy if exists "admin deletes prayer excerpts" on public.prayer_excerpts;
create policy "admin deletes prayer excerpts" on public.prayer_excerpts for delete using (public.has_access('live'));

drop policy if exists "own profile" on public.lms_students;
create policy "own profile" on public.lms_students for all using (user_id = auth.uid() or public.has_access('learning')) with check (user_id = auth.uid() or public.has_access('learning'));

drop policy if exists "read own enrollments" on public.lms_enrollments;
create policy "read own enrollments" on public.lms_enrollments for select using (user_id = auth.uid() or public.has_access('learning'));

drop policy if exists "admin manages enrollments" on public.lms_enrollments;
create policy "admin manages enrollments" on public.lms_enrollments for update using (public.has_access('learning')) with check (public.has_access('learning'));

drop policy if exists "admin removes enrollments" on public.lms_enrollments;
create policy "admin removes enrollments" on public.lms_enrollments for delete using (public.has_access('learning'));

drop policy if exists "students read lessons" on public.lms_lessons;
create policy "students read lessons" on public.lms_lessons for select using (public.has_access('learning') or (published and public.lms_enrolled(course)));

drop policy if exists "admin writes lessons" on public.lms_lessons;
create policy "admin writes lessons" on public.lms_lessons for all using (public.has_access('learning')) with check (public.has_access('learning'));

drop policy if exists "admin only quiz" on public.lms_quiz;
create policy "admin only quiz" on public.lms_quiz for all using (public.has_access('learning')) with check (public.has_access('learning'));

drop policy if exists "read own progress" on public.lms_progress;
create policy "read own progress" on public.lms_progress for select using (user_id = auth.uid() or public.has_access('learning'));

drop policy if exists "admin manages progress" on public.lms_progress;
create policy "admin manages progress" on public.lms_progress for all using (public.has_access('learning')) with check (public.has_access('learning'));

drop policy if exists "read own submissions" on public.lms_submissions;
create policy "read own submissions" on public.lms_submissions for select using (user_id = auth.uid() or public.has_access('learning'));

drop policy if exists "admin reviews" on public.lms_submissions;
create policy "admin reviews" on public.lms_submissions for update using (public.has_access('learning')) with check (public.has_access('learning'));

drop policy if exists "admin deletes submissions" on public.lms_submissions;
create policy "admin deletes submissions" on public.lms_submissions for delete using (public.has_access('learning'));

drop policy if exists "students read announcements" on public.lms_announcements;
create policy "students read announcements" on public.lms_announcements for select using (
  public.has_access('learning')
  or (course is null and exists (select 1 from public.lms_enrollments e where e.user_id = auth.uid() and e.status in ('approved', 'completed')))
  or public.lms_enrolled(course));

drop policy if exists "admin writes announcements" on public.lms_announcements;
create policy "admin writes announcements" on public.lms_announcements for all using (public.has_access('learning')) with check (public.has_access('learning'));

drop policy if exists "lms files: enrolled read" on storage.objects;
create policy "lms files: enrolled read" on storage.objects for select to authenticated
  using (bucket_id = 'lms-files' and (public.has_access('learning') or public.lms_enrolled(split_part(name, '/', 1))));

drop policy if exists "lms files: admin write" on storage.objects;
create policy "lms files: admin write" on storage.objects for insert to authenticated with check (bucket_id = 'lms-files' and public.has_access('learning'));

drop policy if exists "lms files: admin update" on storage.objects;
create policy "lms files: admin update" on storage.objects for update to authenticated using (bucket_id = 'lms-files' and public.has_access('learning'));

drop policy if exists "lms files: admin delete" on storage.objects;
create policy "lms files: admin delete" on storage.objects for delete to authenticated using (bucket_id = 'lms-files' and public.has_access('learning'));

drop policy if exists "lms submissions: own or admin read" on storage.objects;
create policy "lms submissions: own or admin read" on storage.objects for select to authenticated
  using (bucket_id = 'lms-submissions' and (split_part(name, '/', 1) = auth.uid()::text or public.has_access('learning')));

create or replace function public.lms_quiz_questions(p_lesson bigint)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare qs jsonb;
begin
  if not (public.has_access('learning') or lms_unlocked(p_lesson) or exists (select 1 from lms_progress where user_id = auth.uid() and lesson_id = p_lesson)) then
    return '[]'::jsonb;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('q', q.value->'q', 'options', q.value->'options') order by q.n), '[]'::jsonb) into qs
  from lms_quiz z, jsonb_array_elements(z.questions) with ordinality as q(value, n) where z.lesson_id = p_lesson;
  return coalesce(qs, '[]'::jsonb);
end $$;

-- ── 6. Stamp who entered each record (can't be faked from the browser) ──────
create or replace function public.stamp_who() returns trigger
language plpgsql security definer set search_path = public as $$
declare n text;
begin
  select coalesce(nullif(name, ''), email) into n from public.admin_staff where user_id = auth.uid();
  if tg_table_name = 'followup_notes' then
    new.by_user := auth.uid(); new.by_name := coalesce(n, '');
  else
    new.entered_by := auth.uid(); new.entered_name := coalesce(n, '');
  end if;
  return new;
end $$;
drop trigger if exists stamp_who on public.fin_entries;
create trigger stamp_who before insert on public.fin_entries for each row execute function public.stamp_who();
drop trigger if exists stamp_who on public.attendance;
create trigger stamp_who before insert on public.attendance for each row execute function public.stamp_who();
drop trigger if exists stamp_who on public.followup_people;
create trigger stamp_who before insert on public.followup_people for each row execute function public.stamp_who();
drop trigger if exists stamp_who on public.followup_notes;
create trigger stamp_who before insert on public.followup_notes for each row execute function public.stamp_who();
