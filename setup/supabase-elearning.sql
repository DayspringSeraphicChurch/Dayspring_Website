-- Run AFTER supabase-admin-roles.sql (it needs has_access()).
-- Dayspring e-learning portal (Foundational Class, Discipleship Class, School of Ministry).
-- Run once in Supabase → SQL Editor. Safe to run again.
-- Media-team accounts (chat_admins) are the teachers/admins.

-- ── Tables ────────────────────────────────────────────────────────────────────
create table if not exists public.lms_students (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  full_name  text not null check (char_length(full_name) between 2 and 80),
  phone      text check (char_length(phone) <= 40),
  created_at timestamptz not null default now()
);

create table if not exists public.lms_enrollments (
  id             bigint generated always as identity primary key,
  user_id        uuid not null references auth.users (id) on delete cascade,
  course         text not null check (course in ('foundational-class', 'discipleship-class', 'school-of-ministry')),
  status         text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'completed')),
  created_at     timestamptz not null default now(),
  decided_at     timestamptz,
  completed_at   timestamptz,
  certificate_no text unique,
  unique (user_id, course)
);

create table if not exists public.lms_lessons (
  id         bigint generated always as identity primary key,
  course     text not null,
  position   int not null default 1,
  title      text not null check (char_length(title) <= 160),
  summary    text,
  pdf_path   text,                 -- file in the private "lms-files" storage bucket
  assignment text,                 -- optional assignment question
  pass_mark  int not null default 60 check (pass_mark between 0 and 100),
  published  boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists lms_lessons_course on public.lms_lessons (course, position);

-- Quiz questions WITH the answers: only teachers can read this table.
-- Students get the questions through lms_quiz_questions() and are marked by lms_submit_quiz().
create table if not exists public.lms_quiz (
  lesson_id bigint primary key references public.lms_lessons (id) on delete cascade,
  questions jsonb not null default '[]'   -- [{ "q": "...", "options": ["..",".."], "answer": 0 }]
);

create table if not exists public.lms_progress (
  user_id      uuid not null references auth.users (id) on delete cascade,
  lesson_id    bigint not null references public.lms_lessons (id) on delete cascade,
  score        int,
  completed_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

create table if not exists public.lms_submissions (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lesson_id   bigint not null references public.lms_lessons (id) on delete cascade,
  body        text check (char_length(body) <= 8000),
  file_path   text,
  created_at  timestamptz not null default now(),
  feedback    text check (char_length(feedback) <= 4000),
  reviewed_at timestamptz
);

create table if not exists public.lms_announcements (
  id         bigint generated always as identity primary key,
  course     text,                 -- null = every student
  title      text not null check (char_length(title) <= 160),
  body       text check (char_length(body) <= 4000),
  created_at timestamptz not null default now()
);

-- ── Helpers ───────────────────────────────────────────────────────────────────
create or replace function public.lms_enrolled(p_course text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from lms_enrollments e where e.user_id = auth.uid() and e.course = p_course and e.status in ('approved', 'completed'));
$$;

-- Is this lesson open to the student? (published, enrolled, and every earlier lesson done)
create or replace function public.lms_unlocked(p_lesson bigint)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare l lms_lessons;
begin
  select * into l from lms_lessons where id = p_lesson;
  if l.id is null or not l.published or not lms_enrolled(l.course) then return false; end if;
  return not exists (
    select 1 from lms_lessons x
    where x.course = l.course and x.published and (x.position < l.position or (x.position = l.position and x.id < l.id))
      and not exists (select 1 from lms_progress p where p.user_id = auth.uid() and p.lesson_id = x.id)
  );
end $$;

-- Quiz questions without the answers.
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

-- Mark the quiz; record the lesson as done when the pass mark is reached.
create or replace function public.lms_submit_quiz(p_lesson bigint, p_answers int[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare qs jsonb; n int; correct int := 0; wrong int[] := '{}'; i int; pass int; score int;
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  if not (lms_unlocked(p_lesson) or exists (select 1 from lms_progress where user_id = auth.uid() and lesson_id = p_lesson)) then
    raise exception 'This lesson is not open yet.';
  end if;
  select questions into qs from lms_quiz where lesson_id = p_lesson;
  n := coalesce(jsonb_array_length(qs), 0);
  if n = 0 then raise exception 'This lesson has no quiz.'; end if;
  for i in 0 .. n - 1 loop
    if p_answers[i + 1] is not null and p_answers[i + 1] = (qs->i->>'answer')::int then correct := correct + 1;
    else wrong := wrong || (i + 1); end if;
  end loop;
  score := round(correct * 100.0 / n);
  select pass_mark into pass from lms_lessons where id = p_lesson;
  if score >= pass then
    insert into lms_progress (user_id, lesson_id, score) values (auth.uid(), p_lesson, score)
    on conflict (user_id, lesson_id) do update set score = greatest(coalesce(lms_progress.score, 0), excluded.score);
  end if;
  return jsonb_build_object('score', score, 'passed', score >= pass, 'pass_mark', pass, 'wrong', to_jsonb(wrong), 'total', n);
end $$;

-- Mark a lesson done (only for lessons without a quiz).
create or replace function public.lms_complete(p_lesson bigint)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not lms_unlocked(p_lesson) then raise exception 'This lesson is not open yet.'; end if;
  if exists (select 1 from lms_quiz where lesson_id = p_lesson and jsonb_array_length(questions) > 0) then
    raise exception 'Pass the quiz to complete this lesson.';
  end if;
  insert into lms_progress (user_id, lesson_id) values (auth.uid(), p_lesson) on conflict do nothing;
  return true;
end $$;

-- Finish a course: every published lesson done → certificate number.
create or replace function public.lms_finish(p_course text)
returns text language plpgsql security definer set search_path = public as $$
declare cert text;
begin
  if not lms_enrolled(p_course) then raise exception 'You are not enrolled in this class.'; end if;
  if exists (select 1 from lms_lessons l where l.course = p_course and l.published
             and not exists (select 1 from lms_progress p where p.user_id = auth.uid() and p.lesson_id = l.id)) then
    raise exception 'Finish every lesson first.';
  end if;
  if not exists (select 1 from lms_lessons where course = p_course and published) then raise exception 'No lessons yet.'; end if;
  update lms_enrollments set status = 'completed', completed_at = coalesce(completed_at, now()),
         certificate_no = coalesce(certificate_no, 'DSC-' || upper(substr(md5(id::text || user_id::text || now()::text), 1, 8)))
  where user_id = auth.uid() and course = p_course
  returning certificate_no into cert;
  return cert;
end $$;

-- Public certificate check (/learn/verify/?no=DSC-XXXX).
create or replace function public.lms_verify(p_no text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', s.full_name, 'course', e.course, 'completed_at', e.completed_at)
  from lms_enrollments e join lms_students s on s.user_id = e.user_id
  where e.certificate_no = upper(trim(p_no)) and e.status = 'completed';
$$;

-- ── Row-level security ───────────────────────────────────────────────────────
alter table public.lms_students      enable row level security;
alter table public.lms_enrollments   enable row level security;
alter table public.lms_lessons       enable row level security;
alter table public.lms_quiz          enable row level security;
alter table public.lms_progress      enable row level security;
alter table public.lms_submissions   enable row level security;
alter table public.lms_announcements enable row level security;

drop policy if exists "own profile" on public.lms_students;
create policy "own profile" on public.lms_students for all using (user_id = auth.uid() or public.has_access('learning')) with check (user_id = auth.uid() or public.has_access('learning'));

drop policy if exists "read own enrollments" on public.lms_enrollments;
create policy "read own enrollments" on public.lms_enrollments for select using (user_id = auth.uid() or public.has_access('learning'));
drop policy if exists "apply" on public.lms_enrollments;
create policy "apply" on public.lms_enrollments for insert with check (user_id = auth.uid() and status = 'pending' and certificate_no is null);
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
drop policy if exists "submit" on public.lms_submissions;
create policy "submit" on public.lms_submissions for insert with check (
  user_id = auth.uid() and feedback is null and reviewed_at is null
  and exists (select 1 from public.lms_lessons l where l.id = lesson_id and public.lms_enrolled(l.course)));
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

grant select, insert, update, delete on public.lms_students, public.lms_enrollments, public.lms_lessons, public.lms_quiz,
  public.lms_progress, public.lms_submissions, public.lms_announcements to authenticated;
grant all on public.lms_students, public.lms_enrollments, public.lms_lessons, public.lms_quiz,
  public.lms_progress, public.lms_submissions, public.lms_announcements to service_role;
grant execute on function public.lms_enrolled(text), public.lms_unlocked(bigint), public.lms_quiz_questions(bigint),
  public.lms_submit_quiz(bigint, int[]), public.lms_complete(bigint), public.lms_finish(text) to authenticated;
grant execute on function public.lms_verify(text) to anon, authenticated;

-- ── Private file storage ─────────────────────────────────────────────────────
-- lms-files:       lesson PDFs, in a folder per class, e.g. foundational-class/lesson-1.pdf
-- lms-submissions: assignment files, in a folder per student
insert into storage.buckets (id, name, public, file_size_limit) values
  ('lms-files', 'lms-files', false, 52428800),
  ('lms-submissions', 'lms-submissions', false, 20971520)
on conflict (id) do nothing;

drop policy if exists "lms files: enrolled read" on storage.objects;
create policy "lms files: enrolled read" on storage.objects for select to authenticated
  using (bucket_id = 'lms-files' and (public.has_access('learning') or public.lms_enrolled(split_part(name, '/', 1))));
drop policy if exists "lms files: admin write" on storage.objects;
create policy "lms files: admin write" on storage.objects for insert to authenticated with check (bucket_id = 'lms-files' and public.has_access('learning'));
drop policy if exists "lms files: admin update" on storage.objects;
create policy "lms files: admin update" on storage.objects for update to authenticated using (bucket_id = 'lms-files' and public.has_access('learning'));
drop policy if exists "lms files: admin delete" on storage.objects;
create policy "lms files: admin delete" on storage.objects for delete to authenticated using (bucket_id = 'lms-files' and public.has_access('learning'));

drop policy if exists "lms submissions: own upload" on storage.objects;
create policy "lms submissions: own upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'lms-submissions' and split_part(name, '/', 1) = auth.uid()::text);
drop policy if exists "lms submissions: own or admin read" on storage.objects;
create policy "lms submissions: own or admin read" on storage.objects for select to authenticated
  using (bucket_id = 'lms-submissions' and (split_part(name, '/', 1) = auth.uid()::text or public.has_access('learning')));
