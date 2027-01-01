-- Who spoke on the live (2027-01-01). Run BEFORE the site code that uses it goes live. Additive; safe to run again.
--
-- One row per person per time on stage. Seraphmedia shows the stage only while it happens, so the website
-- looks every few seconds (src/lib/stageLog.ts) and stage_seen() keeps what it saw.
create table if not exists public.stage_log (
  id bigint generated always as identity primary key,
  channel text not null,
  person text not null,              -- Seraphmedia's id for them, for this visit
  name text not null,
  role text not null default 'guest',
  came_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),  -- last time they were on stage: when they left
  muted boolean not null default true,         -- at the last look
  unmuted_at timestamptz,                      -- first time their microphone was on
  unmutes int not null default 0,
  mic_s real not null default 0                -- seconds with the microphone on
);
create index if not exists stage_log_came on public.stage_log (came_at desc);
create index if not exists stage_log_person on public.stage_log (channel, person, seen_at desc);
alter table public.stage_log enable row level security;
drop policy if exists "live team reads stage log" on public.stage_log;
create policy "live team reads stage log" on public.stage_log for select to authenticated using (public.has_access('live'));
revoke insert, update, delete, truncate on public.stage_log from anon, authenticated;

-- Several pages may report the same moment: the lock and now() - seen_at mean time is never counted twice.
-- Away for more than 3 minutes = a new time on stage.
create or replace function public.stage_seen(p_channel text, p_people jsonb) returns void
language plpgsql set search_path = public as $$
declare p jsonb; r public.stage_log; m boolean; who text; t timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext('stage_log'));
  t := clock_timestamp(); -- after the wait, unlike now()
  for p in select * from jsonb_array_elements(p_people) limit 50 loop
    who := left(coalesce(nullif(p->>'id', ''), p->>'name', ''), 80);
    continue when who = '';
    m := coalesce((p->>'muted')::boolean, true);
    select * into r from public.stage_log where channel = p_channel and person = who and seen_at > t - interval '3 minutes' order by seen_at desc limit 1;
    if r.id is null then
      insert into public.stage_log (channel, person, name, role, came_at, seen_at, muted, unmuted_at, unmutes)
      values (p_channel, who, left(coalesce(nullif(p->>'name', ''), 'Guest'), 80), left(coalesce(p->>'role', 'guest'), 20), t, t, m, case when not m then t end, case when m then 0 else 1 end);
    else
      update public.stage_log set seen_at = t, muted = m,
        name = left(coalesce(nullif(p->>'name', ''), r.name), 80),
        mic_s = r.mic_s + case when r.muted then 0 else extract(epoch from t - r.seen_at) end,
        unmuted_at = coalesce(r.unmuted_at, case when not m then t end),
        unmutes = r.unmutes + case when r.muted and not m then 1 else 0 end
      where id = r.id;
    end if;
  end loop;
end $$;
revoke execute on function public.stage_seen(text, jsonb) from public, anon, authenticated;
grant execute on function public.stage_seen(text, jsonb) to service_role;
