-- Daily devotionals (Learn → Daily Devotional) with comments and emoji reactions. Safe to run again.
-- Visitors see only published devotionals dated today and the 2 days before (Lagos time).
-- Media team / Pastor's Office (section 'pastors_desk') add, edit and moderate.

create table if not exists public.devotionals (
  id bigint generated always as identity primary key,
  day date not null unique,
  title text not null,
  scripture text,
  memory_verse text,
  body text not null,
  prayer text,
  action_point text,
  author text not null default 'Pastor Sam Makanju',
  status text not null default 'published' check (status in ('draft','published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.devotional_comments (
  id bigint generated always as identity primary key,
  devotional_id bigint not null references public.devotionals(id) on delete cascade,
  name text not null,
  body text not null,
  device text,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists devotional_comments_dev on public.devotional_comments(devotional_id, created_at);

create table if not exists public.devotional_reactions (
  comment_id bigint not null references public.devotional_comments(id) on delete cascade,
  device text not null,
  emoji text not null,
  created_at timestamptz not null default now(),
  primary key (comment_id, device, emoji)
);

create or replace function public.lagos_today() returns date language sql stable as $$ select (now() at time zone 'Africa/Lagos')::date $$;

alter table public.devotionals enable row level security;
alter table public.devotional_comments enable row level security;
alter table public.devotional_reactions enable row level security;

drop policy if exists "read devotionals" on public.devotionals;
create policy "read devotionals" on public.devotionals for select
  using ((status = 'published' and day between public.lagos_today() - 2 and public.lagos_today()) or public.has_access('pastors_desk'));
drop policy if exists "team writes devotionals" on public.devotionals;
create policy "team writes devotionals" on public.devotionals for all
  using (public.has_access('pastors_desk')) with check (public.has_access('pastors_desk'));

drop policy if exists "read comments" on public.devotional_comments;
create policy "read comments" on public.devotional_comments for select
  using ((not hidden and exists (select 1 from public.devotionals d where d.id = devotional_id and d.status = 'published' and d.day between public.lagos_today() - 2 and public.lagos_today()))
         or public.has_access('pastors_desk'));
drop policy if exists "team moderates comments" on public.devotional_comments;
create policy "team moderates comments" on public.devotional_comments for update using (public.has_access('pastors_desk'));
drop policy if exists "team deletes comments" on public.devotional_comments;
create policy "team deletes comments" on public.devotional_comments for delete using (public.has_access('pastors_desk'));

drop policy if exists "read reactions" on public.devotional_reactions;
create policy "read reactions" on public.devotional_reactions for select using (true);

-- Visitors post through this (no sign-in). Checks length, that the devotional is showing, and slows floods.
create or replace function public.devotional_comment(p_devotional bigint, p_name text, p_body text, p_device text)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  p_name := left(btrim(coalesce(p_name,'')), 60);
  p_body := left(btrim(coalesce(p_body,'')), 1500);
  if length(p_name) < 2 or length(p_body) < 2 then raise exception 'Please add your name and a response.'; end if;
  if not exists (select 1 from devotionals where id = p_devotional and status = 'published' and day between lagos_today() - 2 and lagos_today()) then
    raise exception 'This devotional is no longer open for responses.'; end if;
  if (select count(*) from devotional_comments where device = p_device and created_at > now() - interval '1 minute') >= 3 then
    raise exception 'Please wait a moment before posting again.'; end if;
  insert into devotional_comments (devotional_id, name, body, device) values (p_devotional, p_name, p_body, left(p_device, 64)) returning id into v_id;
  return v_id;
end $$;
grant execute on function public.devotional_comment(bigint, text, text, text) to anon, authenticated;

-- Tap an emoji on a comment: adds it, tap again removes it (one of each emoji per device).
create or replace function public.devotional_react(p_comment bigint, p_emoji text, p_device text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_emoji not in ('🙏🏾','❤️','🙌🏾','🔥','👏🏾','😂','👍🏾','😭','🎉','💯','🕊️','✨') or coalesce(length(p_device),0) < 8 then return; end if;
  if exists (select 1 from devotional_reactions where comment_id = p_comment and device = p_device and emoji = p_emoji) then
    delete from devotional_reactions where comment_id = p_comment and device = p_device and emoji = p_emoji;
  else
    insert into devotional_reactions (comment_id, device, emoji) values (p_comment, left(p_device,64), p_emoji) on conflict do nothing;
  end if;
end $$;
grant execute on function public.devotional_react(bigint, text, text) to anon, authenticated;

-- Placeholders so the page has something to show (marked SAMPLE; edit or delete them in the admin page).
insert into public.devotionals (day, title, scripture, memory_verse, body, prayer, action_point) values
 (public.lagos_today(), 'SAMPLE — Morning Mercies', 'Lamentations 3:22-23', 'His compassions fail not. They are new every morning.',
  E'This is a placeholder devotional so you can see the layout.\n\nEvery morning is a fresh invitation from God. Yesterday''s failures do not cancel today''s mercy.\n\n> Great is thy faithfulness.\n\nTake a moment today to thank God for one specific mercy you can see in your life.',
  'Lord, thank You for new mercies this morning. Help me walk in Your faithfulness today. Amen.', 'Write down three mercies you noticed today.'),
 (public.lagos_today() - 1, 'SAMPLE — Rooted and Built Up', 'Colossians 2:6-7', 'As ye have therefore received Christ Jesus the Lord, so walk ye in him.',
  E'Placeholder text. A tree with deep roots does not fear the wind.\n\nGrowth in Christ is daily: prayer, the Word, and fellowship.',
  'Father, root me deeply in Christ. Amen.', 'Spend 10 extra minutes in the Word today.'),
 (public.lagos_today() - 2, 'SAMPLE — Peace in the Storm', 'Mark 4:39', 'Peace, be still.',
  E'Placeholder text. Jesus was in the boat with His disciples, and He is in yours too.',
  'Lord Jesus, speak peace to every storm in my life. Amen.', 'Share this word with someone going through a hard time.')
on conflict (day) do nothing;
