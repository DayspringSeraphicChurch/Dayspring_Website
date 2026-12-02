-- Dayspring — notifications, Telegram audio and sermon details/discussions.
-- Run once in Supabase → SQL Editor, AFTER supabase-chat.sql.
-- "chat_admins" holds the media team for every admin page, not only chat.

-- 1. Live notifications ------------------------------------------------------
-- Only the website's server (service key) reads or writes these.
create table if not exists public.push_subscriptions (
  endpoint   text primary key,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.notify_log (
  key     text primary key,           -- YouTube video ID (one notification per live stream)
  sent_at timestamptz not null default now(),
  pushed  int not null default 0
);
alter table public.push_subscriptions enable row level security;
alter table public.notify_log enable row level security;

-- 2. Audio from Telegram -----------------------------------------------------
create table if not exists public.audio_messages (
  id           bigint generated always as identity primary key,
  file_id      text not null,
  file_unique  text not null unique,
  title        text not null,
  performer    text,
  caption      text,
  duration     int,
  size         bigint,
  mime         text,
  posted_at    timestamptz not null,
  link         text,                  -- the post on Telegram, when the group/channel is public
  hidden       boolean not null default false,
  created_at   timestamptz not null default now()
);
create index if not exists audio_messages_posted on public.audio_messages (posted_at desc);
alter table public.audio_messages enable row level security;
drop policy if exists "read visible audio" on public.audio_messages;
create policy "read visible audio" on public.audio_messages for select using (hidden = false or public.is_chat_admin());
drop policy if exists "admin edits audio" on public.audio_messages;
create policy "admin edits audio" on public.audio_messages for update using (public.is_chat_admin()) with check (public.is_chat_admin());

-- 3. Sermon details + discussion guides -------------------------------------
create table if not exists public.sermon_meta (
  video_id     text primary key,        -- YouTube video ID
  speaker      text,
  summary      text,
  discussion   jsonb,                   -- same shape as src/data/discussions.ts
  status       text not null default 'draft' check (status in ('draft', 'published')),
  updated_at   timestamptz not null default now()
);
alter table public.sermon_meta enable row level security;
drop policy if exists "read published meta" on public.sermon_meta;
create policy "read published meta" on public.sermon_meta for select using (status = 'published' or public.is_chat_admin());
drop policy if exists "admin writes meta" on public.sermon_meta;
create policy "admin writes meta" on public.sermon_meta for all using (public.is_chat_admin()) with check (public.is_chat_admin());

-- Lets the website check "is this signed-in person on the media team?"
grant execute on function public.is_chat_admin() to anon, authenticated;

-- 4. Transcripts (added later; safe to run again) ----------------------------
alter table public.sermon_meta add column if not exists transcript text;
alter table public.sermon_meta add column if not exists show_transcript boolean not null default false;

-- 5. From the Pastor's Desk (short letters and writings) ---------------------
create table if not exists public.letters (
  id           bigint generated always as identity primary key,
  slug         text not null unique check (slug ~ '^[a-z0-9-]{3,90}$'),
  title        text not null,
  author       text not null default 'Pastor Sam Makanju',
  published_on date not null default current_date,
  scripture    text,
  excerpt      text,
  body         text not null,
  tags         text[] not null default '{}',
  facebook_url text,
  status       text not null default 'draft' check (status in ('draft', 'published')),
  updated_at   timestamptz not null default now()
);
alter table public.letters enable row level security;
drop policy if exists "read published letters" on public.letters;
create policy "read published letters" on public.letters for select using (status = 'published' or public.is_chat_admin());
drop policy if exists "admin writes letters" on public.letters;
create policy "admin writes letters" on public.letters for all using (public.is_chat_admin()) with check (public.is_chat_admin());

-- 6. Testimonies -------------------------------------------------------------
-- Anyone can submit; nothing is public until the media team approves it, and only if the person chose "public".
create table if not exists public.testimonies (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  category      text not null check (char_length(category) <= 60),
  name          text not null check (char_length(name) between 1 and 80),
  email         text check (char_length(email) <= 120),
  phone         text check (char_length(phone) <= 40),
  sex           text check (char_length(sex) <= 10),
  country       text check (char_length(country) <= 60),
  body          text not null check (char_length(body) between 10 and 4000),
  visibility    text not null default 'private' check (visibility in ('private', 'public')),
  display_name  text not null default 'first' check (display_name in ('full', 'first', 'anonymous')),
  status        text not null default 'pending' check (status in ('pending', 'approved', 'hidden')),
  featured      boolean not null default false,
  edited_body   text check (char_length(edited_body) <= 4000)
);
alter table public.testimonies enable row level security;
drop policy if exists "anyone submits testimony" on public.testimonies;
create policy "anyone submits testimony" on public.testimonies for insert
  with check (status = 'pending' and featured = false and edited_body is null);
drop policy if exists "admin manages testimonies" on public.testimonies;
create policy "admin manages testimonies" on public.testimonies for all using (public.is_chat_admin()) with check (public.is_chat_admin());

-- What the website may show: approved + public only, never email/phone, name as the person chose.
create or replace view public.public_testimonies as
  select id, created_at, category, country, featured,
         coalesce(edited_body, body) as body,
         case display_name when 'full' then name
                           when 'first' then split_part(trim(name), ' ', 1)
                           else 'A grateful member' end as shown_name
  from public.testimonies
  where status = 'approved' and visibility = 'public';
grant select on public.public_testimonies to anon, authenticated;

-- 7. Access for the website (row-level security above still decides who sees what) --
grant select, update on public.audio_messages to anon, authenticated;
grant select, insert, update, delete on public.sermon_meta, public.letters to anon, authenticated;
grant insert on public.testimonies to anon, authenticated;
grant select, update on public.testimonies to authenticated;
grant all on public.push_subscriptions, public.notify_log, public.audio_messages, public.sermon_meta,
             public.letters, public.testimonies to service_role;

-- 8. Big audio (over 20 MB) copied to Internet Archive by .github/workflows/archive-audio.yml (safe to run again)
alter table public.audio_messages add column if not exists audio_url text;
alter table public.audio_messages add column if not exists tg_chat bigint;   -- where the bot received it (to re-fetch big files)
alter table public.audio_messages add column if not exists tg_msg bigint;
