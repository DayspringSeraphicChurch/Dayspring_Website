-- CMS stage 4 · special events. Admin → Events: add, edit, hide or remove events (flyers, dates, speakers,
-- programme…). A row whose slug matches an event built into the site replaces it; hidden = true takes it
-- off the website. Live within a minute. Run AFTER supabase-admin-roles.sql and supabase-cms-settings.sql.
-- Safe to run again.

create table if not exists public.church_events (
  slug        text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{1,70}$'),
  data        jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object'),
  hidden      boolean not null default false,
  updated_at  timestamptz not null default now(),
  updated_by  text not null default ''
);

alter table public.church_events enable row level security;

drop policy if exists "anyone reads events" on public.church_events;
create policy "anyone reads events" on public.church_events for select using (true);
drop policy if exists "events team edits events" on public.church_events;
create policy "events team edits events" on public.church_events for all using (public.has_access('events')) with check (public.has_access('events'));

grant select on public.church_events to anon, authenticated;
grant insert, update, delete on public.church_events to authenticated;
revoke insert, update, delete on public.church_events from anon;

drop trigger if exists cms_stamp on public.church_events;
create trigger cms_stamp before insert or update on public.church_events for each row execute function public.cms_stamp();

-- Flyers and speaker photos uploaded from Admin → Events go in the same public bucket as page photos.
drop policy if exists "events team uploads site media" on storage.objects;
create policy "events team uploads site media" on storage.objects for insert to authenticated
  with check (bucket_id = 'site-media' and public.has_access('events'));
