-- CMS stage 2 · page text, lists, photos and sections.
-- Edited in Admin → Page content; shows on the website within about a minute.
-- One row per page. Anything not saved here falls back to the text built into the site.
-- Run AFTER supabase-admin-roles.sql and supabase-cms-settings.sql (uses has_access and cms_stamp). Safe to run again.

create table if not exists public.page_content (
  page       text primary key check (page ~ '^[a-z0-9_-]{2,40}$'),
  -- { "text": { "hero.line": "…", "explore.tiles": [ {…}, … ] }, "hidden": ["vision"], "order": ["hero", "watch", …] }
  value      jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text not null default ''
);

alter table public.page_content enable row level security;

drop policy if exists "anyone reads page content" on public.page_content;
create policy "anyone reads page content" on public.page_content for select using (true);
drop policy if exists "content team edits pages" on public.page_content;
create policy "content team edits pages" on public.page_content for all using (public.has_access('content')) with check (public.has_access('content'));

grant select on public.page_content to anon, authenticated;
grant insert, update, delete on public.page_content to authenticated;

drop trigger if exists cms_stamp on public.page_content;
create trigger cms_stamp before insert or update on public.page_content for each row execute function public.cms_stamp();

-- Photos uploaded from Admin → Page content (public bucket, images only, up to 8 MB).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-media', 'site-media', true, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "content team uploads site media" on storage.objects;
create policy "content team uploads site media" on storage.objects for insert to authenticated
  with check (bucket_id = 'site-media' and (public.has_access('content') or public.has_access('settings')));
drop policy if exists "content team changes site media" on storage.objects;
create policy "content team changes site media" on storage.objects for update to authenticated
  using (bucket_id = 'site-media' and (public.has_access('content') or public.has_access('settings')));
drop policy if exists "content team removes site media" on storage.objects;
create policy "content team removes site media" on storage.objects for delete to authenticated
  using (bucket_id = 'site-media' and (public.has_access('content') or public.has_access('settings')));
