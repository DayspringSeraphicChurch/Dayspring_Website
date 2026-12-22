-- Past devotionals archive (/learn/devotional/archive/): visitors may read every published devotional
-- up to today, and the responses on them. Posting stays limited to the newest 3 days. Safe to run again.
drop policy if exists "read devotionals" on public.devotionals;
create policy "read devotionals" on public.devotionals for select
  using ((status = 'published' and day <= public.lagos_today()) or public.has_access('devotionals'));

drop policy if exists "read comments" on public.devotional_comments;
create policy "read comments" on public.devotional_comments for select
  using ((not hidden and exists (select 1 from public.devotionals d where d.id = devotional_id and d.status = 'published' and d.day <= public.lagos_today()))
         or public.has_access('devotionals'));
