-- Testimonies can be linked to a special programme (chosen from the church calendar on /testimonies/).
-- Applied 2026-12-24. Safe to run again.
alter table public.testimonies add column if not exists programme text check (programme is null or length(programme) <= 120);
