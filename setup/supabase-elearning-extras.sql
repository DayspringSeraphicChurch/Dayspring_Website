-- E-learning extras: notes that follow the student to any device, and questions under each lesson.
-- Run AFTER the e-learning setups (elearning-setup.sql and the class-separation SQL). Safe to run again.

-- ── Private notes (one per student per lesson) ──────────────────────────────
create table if not exists public.lms_notes (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lesson_id  bigint not null references public.lms_lessons (id) on delete cascade,
  body       text not null default '' check (char_length(body) <= 20000),
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);
alter table public.lms_notes enable row level security;
drop policy if exists "own notes" on public.lms_notes;
create policy "own notes" on public.lms_notes for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.lms_notes to authenticated;

-- ── Questions & discussion under each lesson ────────────────────────────────
create table if not exists public.lms_comments (
  id          bigint generated always as identity primary key,
  lesson_id   bigint not null references public.lms_lessons (id) on delete cascade,
  parent_id   bigint references public.lms_comments (id) on delete cascade,
  user_id     uuid not null default auth.uid(),
  author      text not null default '',
  is_teacher  boolean not null default false,
  body        text not null check (char_length(body) between 1 and 3000),
  hidden      boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists lms_comments_lesson on public.lms_comments (lesson_id, created_at);
alter table public.lms_comments enable row level security;

-- Who wrote it is filled in by the database (name from their profile; teacher badge if they teach the class).
create or replace function public.lms_comment_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.user_id := auth.uid();
  new.is_teacher := public.lms_teaches_lesson(new.lesson_id);
  new.author := coalesce(
    (select nullif(name, '') from public.admin_staff where user_id = auth.uid() and new.is_teacher),
    (select full_name from public.lms_students where user_id = auth.uid()),
    'Student');
  return new;
end $$;
drop trigger if exists lms_comment_stamp on public.lms_comments;
create trigger lms_comment_stamp before insert on public.lms_comments for each row execute function public.lms_comment_stamp();

-- Students in the class (and its teachers) can read and post; teachers can hide anything; people can delete their own.
drop policy if exists "class reads comments" on public.lms_comments;
create policy "class reads comments" on public.lms_comments for select using (
  public.lms_teaches_lesson(lesson_id)
  or (hidden = false and exists (select 1 from public.lms_lessons l where l.id = lesson_id and l.published and public.lms_enrolled(l.course))));
drop policy if exists "class posts comments" on public.lms_comments;
create policy "class posts comments" on public.lms_comments for insert with check (
  public.lms_teaches_lesson(lesson_id)
  or exists (select 1 from public.lms_lessons l where l.id = lesson_id and l.published and public.lms_enrolled(l.course)));
drop policy if exists "teachers moderate comments" on public.lms_comments;
create policy "teachers moderate comments" on public.lms_comments for update using (public.lms_teaches_lesson(lesson_id)) with check (public.lms_teaches_lesson(lesson_id));
drop policy if exists "delete own or teach" on public.lms_comments;
create policy "delete own or teach" on public.lms_comments for delete using (user_id = auth.uid() or public.lms_teaches_lesson(lesson_id));
grant select, insert, update, delete on public.lms_comments to authenticated;
