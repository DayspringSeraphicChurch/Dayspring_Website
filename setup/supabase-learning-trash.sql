-- E-learning: remove a student from a class into a Trash you can restore from, let the
-- coordinator add an existing student to another class, and stop self-applying from the dashboard.
-- Run AFTER supabase-elearning.sql and supabase-elearning-classes.sql. Safe to run again.

-- 1. "removed" = in the Trash. Their lessons close (only approved/completed can open lessons),
--    and we remember what they were so Restore puts them back exactly.
alter table public.lms_enrollments drop constraint if exists lms_enrollments_status_check;
alter table public.lms_enrollments add constraint lms_enrollments_status_check
  check (status in ('pending', 'approved', 'rejected', 'completed', 'removed'));
alter table public.lms_enrollments add column if not exists removed_at   timestamptz;
alter table public.lms_enrollments add column if not exists removed_by   text not null default '';
alter table public.lms_enrollments add column if not exists removed_from text not null default '';

-- 2. Coordinators can put an existing student straight into their class.
drop policy if exists "admin adds enrollments" on public.lms_enrollments;
create policy "admin adds enrollments" on public.lms_enrollments for insert
  with check (public.lms_teaches(course));

-- 3. Students no longer apply from inside their dashboard (new classes go through the coordinator).
drop policy if exists "apply" on public.lms_enrollments;
