-- Daily Devotional gets its own access option ("devotionals"), separate from Pastor's Desk. Safe to run again.
-- 1) Anyone who has Pastor's Desk today also gets Daily Devotional, so nobody loses access.
--    (Untick it for anyone in Team & access afterwards.)
update public.admin_staff
   set sections = array_append(sections, 'devotionals')
 where 'pastors_desk' = any (sections) and not ('devotionals' = any (sections));

-- 2) The tables now check the new section.
drop policy if exists "read devotionals" on public.devotionals;
create policy "read devotionals" on public.devotionals for select
  using ((status = 'published' and day between public.lagos_today() - 2 and public.lagos_today()) or public.has_access('devotionals'));
drop policy if exists "team writes devotionals" on public.devotionals;
create policy "team writes devotionals" on public.devotionals for all
  using (public.has_access('devotionals')) with check (public.has_access('devotionals'));

drop policy if exists "read comments" on public.devotional_comments;
create policy "read comments" on public.devotional_comments for select
  using ((not hidden and exists (select 1 from public.devotionals d where d.id = devotional_id and d.status = 'published' and d.day between public.lagos_today() - 2 and public.lagos_today()))
         or public.has_access('devotionals'));
drop policy if exists "team moderates comments" on public.devotional_comments;
create policy "team moderates comments" on public.devotional_comments for update using (public.has_access('devotionals'));
drop policy if exists "team deletes comments" on public.devotional_comments;
create policy "team deletes comments" on public.devotional_comments for delete using (public.has_access('devotionals'));
