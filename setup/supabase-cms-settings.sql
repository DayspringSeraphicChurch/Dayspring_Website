-- CMS stage 1 · site settings & SEO.
-- Everything here is edited in Admin → Site settings and shows on the website within about a minute.
-- Anything not set here falls back to the defaults in src/data/site.ts.
-- Run AFTER supabase-admin-roles.sql (it uses has_access). Safe to run again.

-- One row per group: general, contact, socials, services, branches, announcement, giving, seo, geo.
create table if not exists public.site_settings (
  key        text primary key check (key ~ '^[a-z_]{2,40}$'),
  value      jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text not null default ''
);

-- Optional per-page title / description / share image / hide-from-Google.
create table if not exists public.page_seo (
  path        text primary key check (path ~ '^/[A-Za-z0-9_./-]*$' and char_length(path) <= 200),
  title       text not null default '' check (char_length(title) <= 120),
  description text not null default '' check (char_length(description) <= 320),
  og_image    text not null default '' check (char_length(og_image) <= 500),
  noindex     boolean not null default false,
  updated_at  timestamptz not null default now(),
  updated_by  text not null default ''
);

alter table public.site_settings enable row level security;
alter table public.page_seo      enable row level security;

drop policy if exists "anyone reads settings" on public.site_settings;
create policy "anyone reads settings" on public.site_settings for select using (true);
drop policy if exists "settings team edits settings" on public.site_settings;
create policy "settings team edits settings" on public.site_settings for all using (public.has_access('settings')) with check (public.has_access('settings'));

drop policy if exists "anyone reads page seo" on public.page_seo;
create policy "anyone reads page seo" on public.page_seo for select using (true);
drop policy if exists "settings team edits page seo" on public.page_seo;
create policy "settings team edits page seo" on public.page_seo for all using (public.has_access('settings')) with check (public.has_access('settings'));

grant select on public.site_settings, public.page_seo to anon, authenticated;
grant insert, update, delete on public.site_settings, public.page_seo to authenticated;

-- Who changed it, and when.
create or replace function public.cms_stamp() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce((select coalesce(nullif(name, ''), email) from admin_staff where user_id = auth.uid()), '');
  return new;
end $$;
drop trigger if exists cms_stamp on public.site_settings;
create trigger cms_stamp before insert or update on public.site_settings for each row execute function public.cms_stamp();
drop trigger if exists cms_stamp on public.page_seo;
create trigger cms_stamp before insert or update on public.page_seo for each row execute function public.cms_stamp();
