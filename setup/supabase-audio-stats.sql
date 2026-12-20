-- Audio: listen/download counts + "announce when ready". Safe to run again.
alter table public.audio_messages add column if not exists plays int not null default 0;
alter table public.audio_messages add column if not exists downloads int not null default 0;
alter table public.audio_messages add column if not exists announce_pending boolean not null default false;
alter table public.audio_messages add column if not exists announce_chat text;

-- Visitors call this once per message per visit (play) or per download; it only ever adds 1.
create or replace function public.audio_count(p_id bigint, p_kind text) returns void
language sql security definer set search_path = public as $$
  update public.audio_messages
     set plays = plays + case when p_kind = 'play' then 1 else 0 end,
         downloads = downloads + case when p_kind = 'download' then 1 else 0 end
   where id = p_id and p_kind in ('play','download');
$$;
grant execute on function public.audio_count(bigint, text) to anon, authenticated;

-- Show counts to the public? Off by default (Admin → Site settings → Audio library).
insert into public.site_settings (key, value) values ('audio_stats', '{"show_public": false}')
on conflict (key) do nothing;
