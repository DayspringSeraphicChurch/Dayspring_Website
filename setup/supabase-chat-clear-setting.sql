-- Live chat: how long after the stream ends the chat clears comes from Admin → Site settings →
-- Live chat ("live_chat" → clear_after, minutes; 30 if not set, kept between 5 and 720). Safe to run again.
create or replace function public.chat_cutoff() returns timestamptz
language sql stable security definer set search_path = public as $$
  with s as (
    select make_interval(mins => least(720, greatest(5, coalesce(
      (select (value->>'clear_after')::int from public.site_settings where key = 'live_chat' and (value->>'clear_after') ~ '^\d+$'), 30)))) as gap
  )
  select coalesce(
    (select case when l.seen_at < now() - s.gap then l.seen_at + s.gap
                 else coalesce(l.started_at, l.seen_at) - interval '60 minutes' end
       from public.live_seen l, s where l.id = 'stream'),
    now() - interval '6 hours')
$$;
grant execute on function public.chat_cutoff() to anon, authenticated;
