-- Travailing Prayer excerpts: one per day, kept for 7 days.
-- Safe to run more than once.

-- 1. Where a day has more than one excerpt, keep the first one posted and remove the rest.
delete from public.prayer_excerpts e
using public.prayer_excerpts k
where e.day = k.day
  and (e.posted_at, e.id) > (k.posted_at, k.id);

-- 2. Remove excerpts older than 7 days (today in Lagos and the 6 days before stay).
delete from public.prayer_excerpts
where day < ((now() at time zone 'Africa/Lagos')::date - 6);

-- 3. From now on the database itself refuses a second excerpt for the same day.
create unique index if not exists prayer_excerpts_one_per_day on public.prayer_excerpts (day);
