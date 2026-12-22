-- Live chat: two clear times (Admin → Site settings → Live chat). Safe to run again.
--   clear_after       = minutes after the stream ends that the chat clears for visitors (built-in 30)
--   team_clear_after  = minutes after the stream ends that it clears for signed-in media team on the
--                       public live page (built-in 30). The chat admin page always shows everything.
create or replace function public.chat_cutoff_after(p_key text) returns timestamptz
language sql stable security definer set search_path = public as $$
  with s as (
    select make_interval(mins => least(10080, greatest(5, coalesce(
      (select (value->>p_key)::int from public.site_settings where key = 'live_chat' and (value->>p_key) ~ '^\d+$'), 30)))) as gap
  )
  select coalesce(
    (select case when l.seen_at < now() - s.gap then l.seen_at + s.gap
                 else coalesce(l.started_at, l.seen_at) - interval '60 minutes' end
       from public.live_seen l, s where l.id = 'stream'),
    now() - interval '6 hours')
$$;

-- Visitors' cut-off (used by the database rule that hides old messages).
create or replace function public.chat_cutoff() returns timestamptz
language sql stable security definer set search_path = public as $$ select public.chat_cutoff_after('clear_after') $$;

-- What the public live page should show the person asking: media team get their own clear time.
create or replace function public.chat_view_cutoff() returns timestamptz
language sql stable security definer set search_path = public as $$
  select case when public.has_access('live') then public.chat_cutoff_after('team_clear_after') else public.chat_cutoff_after('clear_after') end
$$;
grant execute on function public.chat_cutoff_after(text), public.chat_cutoff(), public.chat_view_cutoff() to anon, authenticated;
