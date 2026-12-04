-- E-learning: separate access for each class. Run AFTER the e-learning and sheets-sync setups. Safe to run again.
-- Sections: learn_fc = Foundational Class, learn_dc = Discipleship Class, learn_som = School of Ministry.
-- (Full-access accounts, and anyone still holding the old "learning" section, can manage every class.)

-- Anyone who had "E-learning" before keeps all three classes.
update public.admin_staff
   set sections = (select array_agg(distinct s) from unnest(array_remove(sections, 'learning') || array['learn_fc', 'learn_dc', 'learn_som']) s)
 where 'learning' = any (sections);

create or replace function public.lms_section(p_course text) returns text language sql immutable as $$
  select case p_course when 'foundational-class' then 'learn_fc' when 'discipleship-class' then 'learn_dc' when 'school-of-ministry' then 'learn_som' else 'learning' end;
$$;
-- Teaches this class?
create or replace function public.lms_teaches(p_course text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_access('learning') or public.has_access(public.lms_section(p_course));
$$;
-- Teaches any class?
create or replace function public.lms_teacher() returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_access('learning') or public.has_access('learn_fc') or public.has_access('learn_dc') or public.has_access('learn_som');
$$;
-- Teaches the class this lesson belongs to?
create or replace function public.lms_teaches_lesson(p_lesson bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select public.lms_teaches(course) from public.lms_lessons where id = p_lesson), false);
$$;
grant execute on function public.lms_section(text), public.lms_teaches(text), public.lms_teacher(), public.lms_teaches_lesson(bigint) to authenticated;

drop policy if exists "own profile" on public.lms_students;
create policy "own profile" on public.lms_students for all using (user_id = auth.uid() or public.lms_teacher()) with check (user_id = auth.uid() or public.lms_teacher());

drop policy if exists "read own enrollments" on public.lms_enrollments;
create policy "read own enrollments" on public.lms_enrollments for select using (user_id = auth.uid() or public.lms_teaches(course));
drop policy if exists "admin manages enrollments" on public.lms_enrollments;
create policy "admin manages enrollments" on public.lms_enrollments for update using (public.lms_teaches(course)) with check (public.lms_teaches(course));
drop policy if exists "admin removes enrollments" on public.lms_enrollments;
create policy "admin removes enrollments" on public.lms_enrollments for delete using (public.lms_teaches(course));

drop policy if exists "students read lessons" on public.lms_lessons;
create policy "students read lessons" on public.lms_lessons for select using (public.lms_teaches(course) or (published and public.lms_enrolled(course)));
drop policy if exists "admin writes lessons" on public.lms_lessons;
create policy "admin writes lessons" on public.lms_lessons for all using (public.lms_teaches(course)) with check (public.lms_teaches(course));

drop policy if exists "admin only quiz" on public.lms_quiz;
create policy "admin only quiz" on public.lms_quiz for all using (public.lms_teaches_lesson(lesson_id)) with check (public.lms_teaches_lesson(lesson_id));

drop policy if exists "read own progress" on public.lms_progress;
create policy "read own progress" on public.lms_progress for select using (user_id = auth.uid() or public.lms_teaches_lesson(lesson_id));
drop policy if exists "admin manages progress" on public.lms_progress;
create policy "admin manages progress" on public.lms_progress for all using (public.lms_teaches_lesson(lesson_id)) with check (public.lms_teaches_lesson(lesson_id));

drop policy if exists "read own submissions" on public.lms_submissions;
create policy "read own submissions" on public.lms_submissions for select using (user_id = auth.uid() or public.lms_teaches_lesson(lesson_id));
drop policy if exists "admin reviews" on public.lms_submissions;
create policy "admin reviews" on public.lms_submissions for update using (public.lms_teaches_lesson(lesson_id)) with check (public.lms_teaches_lesson(lesson_id));
drop policy if exists "admin deletes submissions" on public.lms_submissions;
create policy "admin deletes submissions" on public.lms_submissions for delete using (public.lms_teaches_lesson(lesson_id));

drop policy if exists "students read announcements" on public.lms_announcements;
create policy "students read announcements" on public.lms_announcements for select using (
  (course is null and public.lms_teacher()) or public.lms_teaches(course)
  or (course is null and exists (select 1 from public.lms_enrollments e where e.user_id = auth.uid() and e.status in ('approved', 'completed')))
  or public.lms_enrolled(course));
drop policy if exists "admin writes announcements" on public.lms_announcements;
create policy "admin writes announcements" on public.lms_announcements for all
  using (case when course is null then public.lms_teacher() else public.lms_teaches(course) end)
  with check (case when course is null then public.lms_teacher() else public.lms_teaches(course) end);

drop policy if exists "learning team manages applications" on public.lms_applications;
create policy "learning team manages applications" on public.lms_applications for all
  using (public.lms_teaches(course)) with check (public.lms_teaches(course));

drop policy if exists "lms files: enrolled read" on storage.objects;
create policy "lms files: enrolled read" on storage.objects for select to authenticated
  using (bucket_id = 'lms-files' and (public.lms_teaches(split_part(name, '/', 1)) or public.lms_enrolled(split_part(name, '/', 1))));
drop policy if exists "lms files: admin write" on storage.objects;
create policy "lms files: admin write" on storage.objects for insert to authenticated with check (bucket_id = 'lms-files' and public.lms_teaches(split_part(name, '/', 1)));
drop policy if exists "lms files: admin update" on storage.objects;
create policy "lms files: admin update" on storage.objects for update to authenticated using (bucket_id = 'lms-files' and public.lms_teaches(split_part(name, '/', 1)));
drop policy if exists "lms files: admin delete" on storage.objects;
create policy "lms files: admin delete" on storage.objects for delete to authenticated using (bucket_id = 'lms-files' and public.lms_teaches(split_part(name, '/', 1)));
drop policy if exists "lms submissions: own or admin read" on storage.objects;
create policy "lms submissions: own or admin read" on storage.objects for select to authenticated
  using (bucket_id = 'lms-submissions' and (split_part(name, '/', 1) = auth.uid()::text or public.lms_teacher()));

create or replace function public.lms_quiz_questions(p_lesson bigint)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare qs jsonb;
begin
  if not (public.lms_teaches_lesson(p_lesson) or lms_unlocked(p_lesson) or exists (select 1 from lms_progress where user_id = auth.uid() and lesson_id = p_lesson)) then
    return '[]'::jsonb;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('q', q.value->'q', 'options', q.value->'options') order by q.n), '[]'::jsonb) into qs
  from lms_quiz z, jsonb_array_elements(z.questions) with ordinality as q(value, n) where z.lesson_id = p_lesson;
  return coalesce(qs, '[]'::jsonb);
end $$;
