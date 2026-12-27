-- Vision 2030 · souls won: the partner's name, or the team's name and members, on each report.
-- Run AFTER supabase-vision-souls.sql. Safe to run again.
alter table public.vision_souls add column if not exists team_name text not null default '' check (char_length(team_name) <= 80);
-- The partner's name, or the team members' names separated by commas.
alter table public.vision_souls add column if not exists companions text not null default '' check (char_length(companions) <= 2500);
notify pgrst, 'reload schema';
